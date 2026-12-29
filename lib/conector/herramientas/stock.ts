import "server-only";
import { z } from "zod";
import { buscarGlobalAction } from "@/app/(app)/actions";
import {
  createVarianteAction,
  deleteCelularAction,
  deleteNotebookAction,
  deleteOtroAction,
  deleteRepuestoAction,
  deleteVarianteAction,
  getMovimientosAction,
  setCondicionOtroAction,
  setEstadoUnidadOtroAction,
  setVarianteActivaAction,
  updateCelularAction,
  updateNotebookAction,
  updateOtroAction,
  updateRepuestoAction,
  updateVarianteAction,
} from "@/app/(app)/inventario/actions";
import { listCelulares, listOtros, listRepuestos } from "@/lib/db/inventario";
import { listNotebooks } from "@/lib/db/notebooks";
import { listVariantes } from "@/lib/db/variantes";
import { listCategorias } from "@/lib/db/categorias";
import type { CelularStatus, OtroItem } from "@/lib/types";
import { coincide, herramienta, id, limite, oError, pagina, texto } from "./comun";

const ESTADOS = ["en_revision", "disponible", "deposito", "reservado", "vendido", "extraviado", "fallado"] as const;
// «vendido» lo pone una venta, nunca se carga a mano.
const estadoEditable = z.enum(["en_revision", "disponible", "deposito", "reservado", "extraviado", "fallado"]);
const tipoStock = z.enum(["celular", "notebook", "otro", "repuesto"]);

/** Aplica solo los cambios pedidos. */
function con<T extends object>(actual: T, cambios: object): T {
  return { ...actual, ...Object.fromEntries(Object.entries(cambios).filter(([, v]) => v !== undefined)) };
}

async function buscarEnStock(tipo: z.infer<typeof tipoStock>, refId: string) {
  const lista: { id: string }[] =
    tipo === "celular"
      ? await listCelulares()
      : tipo === "notebook"
        ? await listNotebooks()
        : tipo === "otro"
          ? await listOtros()
          : await listRepuestos();
  const fila = lista.find((x) => x.id === refId);
  if (!fila) throw new Error("Ese producto no existe.");
  return fila;
}

const precios = {
  precioUsd: z.number().min(0).optional(),
  precioMayoristaUsd: z.number().min(0).nullable().optional(),
};
const costoUsd = z.number().min(0).optional().describe("Solo admin o técnico");

const datosVariante = {
  grupo: texto(80).min(1),
  sku: texto(80).min(1),
  modelo: texto(120).min(1),
  almacenamiento: texto(40),
  condicion: texto(20).min(1).describe("Celulares: NUEVO, A+, A, B+, B, C. Notebooks: nuevo, usado"),
  color: texto(40).default(""),
  memoria: texto(40).optional().describe("Solo notebooks"),
  pantalla: texto(40).optional().describe("Solo notebooks"),
  precioUsd: z.number().min(0),
  precioMayoristaUsd: z.number().min(0).nullable().optional(),
  stockMinimo: z.number().int().min(0).default(0),
};

export const herramientasStock = [
  herramienta({
    nombre: "buscar",
    titulo: "Buscar en todo el sistema",
    descripcion: "Busca en clientes, ventas, reparaciones y stock por nombre, número, IMEI o serie. Primeros resultados de cada tipo.",
    esquema: z.object({ texto: texto(80).min(2) }),
    ejecutar: async (a, user) => {
      const r = await buscarGlobalAction(a.texto);
      // Las cajas no las ve un vendedor.
      const cajas = user.roles.some((x) => x !== "vendedor");
      return r.filter((x) => cajas || x.tipo !== "movimiento_caja").map(({ href: _h, ...x }) => x);
    },
  }),
  herramienta({
    nombre: "listar_stock",
    titulo: "Stock",
    descripcion:
      "Celulares, notebooks, otros productos (iPad, AirPods, accesorios…) o repuestos, con precio, estado e id.",
    esquema: z.object({
      tipo: tipoStock,
      busqueda: texto(80).optional().describe("Modelo, color, capacidad, IMEI, serie o SKU"),
      estados: z
        .array(z.enum(ESTADOS))
        .optional()
        .describe("Omitido = lo que se puede vender (disponible, depósito y reservado)"),
      limite,
    }),
    ejecutar: async (a) => {
      const estados: readonly CelularStatus[] = a.estados ?? ["disponible", "deposito", "reservado"];
      if (a.tipo === "celular") {
        const filas = (await listCelulares()).filter(
          (c) => estados.includes(c.estado) && coincide(a.busqueda, c.modelo, c.almacenamiento, c.color, c.imei, c.condicion),
        );
        return pagina(filas, a.limite);
      }
      if (a.tipo === "notebook") {
        const filas = (await listNotebooks()).filter(
          (n) =>
            estados.includes(n.estado) &&
            coincide(a.busqueda, n.modelo, n.cpu, n.memoria, n.almacenamiento, n.color, n.numeroSerie, n.condicion),
        );
        return pagina(filas, a.limite);
      }
      if (a.tipo === "repuesto") {
        const filas = (await listRepuestos()).filter((r) => coincide(a.busqueda, r.nombre, r.modelo, r.sku, r.proveedor));
        return pagina(filas, a.limite);
      }
      const categorias = new Map((await listCategorias()).map((c) => [c.id, c.nombre]));
      const filas = (await listOtros()).flatMap((o): (OtroItem & { categoria?: string })[] => {
        const categoria = categorias.get(o.categoriaId);
        if (!o.serializado) {
          if (!coincide(a.busqueda, o.nombre, o.descripcion, categoria)) return [];
          return !a.estados && o.cantidad <= 0 ? [] : [{ ...o, categoria }];
        }
        const unidades = o.unidades.filter(
          (u) =>
            estados.includes(u.estado ?? "disponible") &&
            coincide(a.busqueda, o.nombre, o.descripcion, categoria, u.serial, u.color, u.condicion),
        );
        return unidades.length ? [{ ...o, categoria, unidades }] : [];
      });
      return pagina(filas, a.limite);
    },
  }),
  herramienta({
    nombre: "historial_de_stock",
    titulo: "Historial de un producto",
    descripcion: "Movimientos de un producto: ingresos, ediciones, ventas y bajas.",
    esquema: z.object({ tipo: tipoStock, id }),
    ejecutar: (a) => getMovimientosAction(a.tipo, a.id),
  }),
  herramienta({
    nombre: "listar_variantes",
    titulo: "Variantes (SKU)",
    descripcion: "Variantes de celulares y notebooks con su precio y stock mínimo. Hacen falta para ingresar equipos.",
    esquema: z.object({
      categoria: z.enum(["celular", "notebook", "todas"]).default("todas"),
      busqueda: texto(80).optional(),
      incluirInactivas: z.boolean().default(false),
      limite,
    }),
    ejecutar: async (a) =>
      pagina(
        (await listVariantes({ categoria: a.categoria, incluirInactivas: a.incluirInactivas })).filter((v) =>
          coincide(a.busqueda, v.grupo, v.modelo, v.almacenamiento, v.memoria, v.color, v.condicion, v.sku),
        ),
        a.limite,
      ),
  }),
  herramienta({
    nombre: "editar_celular",
    titulo: "Editar un celular",
    descripcion: "Cambia datos de un celular del stock. Solo se toca lo que se manda.",
    escribe: true,
    esquema: z.object({
      id,
      varianteId: id.optional(),
      color: texto(40).optional(),
      imei: texto(40).min(1).optional(),
      bateria: z.number().int().min(0).max(100).optional(),
      estado: estadoEditable.optional(),
      costoUsd,
      ...precios,
    }),
    ejecutar: async ({ id: refId, ...cambios }) => {
      const actual = (await listCelulares()).find((c) => c.id === refId);
      if (!actual) throw new Error("Ese celular no existe.");
      if (actual.estado === "vendido") throw new Error("Ese celular está vendido.");
      return updateCelularAction(refId, {
        ...con(actual, cambios),
        precioPropio: cambios.precioUsd !== undefined ? true : actual.precioPropio,
      });
    },
  }),
  herramienta({
    nombre: "editar_notebook",
    titulo: "Editar una notebook",
    descripcion: "Cambia datos de una notebook del stock. Solo se toca lo que se manda.",
    escribe: true,
    esquema: z.object({
      id,
      varianteId: id.optional(),
      cpu: texto(80).optional(),
      gpu: texto(80).optional(),
      color: texto(40).optional(),
      idioma: texto(40).optional(),
      numeroSerie: texto(80).min(1).optional(),
      garantia: texto(200).optional(),
      notas: texto(1000).optional(),
      bateria: z.number().int().min(0).max(100).optional(),
      ciclosBateria: z.number().int().min(0).optional(),
      estado: estadoEditable.optional(),
      costoUsd,
      ...precios,
    }),
    ejecutar: async ({ id: refId, ...cambios }) => {
      const actual = (await listNotebooks()).find((n) => n.id === refId);
      if (!actual) throw new Error("Esa notebook no existe.");
      if (actual.estado === "vendido") throw new Error("Esa notebook está vendida.");
      return oError(
        await updateNotebookAction(refId, {
          ...con(actual, cambios),
          precioPropio: cambios.precioUsd !== undefined ? true : actual.precioPropio,
        }),
      ).notebook;
    },
  }),
  herramienta({
    nombre: "editar_otro_producto",
    titulo: "Editar otro producto",
    descripcion:
      "Cambia nombre, precio, garantía, etc. de un producto que no es celular ni notebook. El stock entra por compras y sale por ventas.",
    escribe: true,
    esquema: z.object({
      id,
      nombre: texto(120).min(1).optional(),
      descripcion: texto(500).optional(),
      garantia: texto(200).optional(),
      condicion: texto(20).optional().describe("Solo productos por cantidad"),
      precioUsd: z.number().min(0).optional(),
      precioArs: z.number().min(0).optional().describe("Solo si su categoría tiene los precios en pesos"),
      costoUsd,
    }),
    ejecutar: async ({ id: refId, ...cambios }) => {
      const actual = (await listOtros()).find((o) => o.id === refId);
      if (!actual) throw new Error("Ese producto no existe.");
      if (actual.serializado && cambios.costoUsd !== undefined) {
        throw new Error("En un producto con series, el costo es de cada unidad.");
      }
      return updateOtroAction(refId, con<OtroItem>(actual, cambios));
    },
  }),
  herramienta({
    nombre: "editar_unidad_de_otro",
    titulo: "Estado o condición de una unidad",
    descripcion: "Cambia el estado o la condición de una unidad con serie de otro producto (iPad, AirPods…).",
    escribe: true,
    esquema: z.object({
      id,
      serie: texto(80).min(1),
      estado: estadoEditable.optional(),
      condicion: texto(20).optional(),
    }),
    ejecutar: async (a) => {
      if (!a.estado && a.condicion === undefined) throw new Error("Indicá el estado o la condición.");
      let otro;
      if (a.estado) otro = oError(await setEstadoUnidadOtroAction(a.id, a.serie, a.estado)).otro;
      if (a.condicion !== undefined) otro = oError(await setCondicionOtroAction(a.id, a.condicion, a.serie)).otro;
      return otro;
    },
  }),
  herramienta({
    nombre: "editar_repuesto",
    titulo: "Editar un repuesto",
    descripcion: "Cambia datos de un repuesto. El stock entra por compras y sale por reparaciones.",
    escribe: true,
    esquema: z.object({
      id,
      sku: texto(80).optional(),
      nombre: texto(120).min(1).optional(),
      modelo: texto(120).optional(),
      stockMin: z.number().int().min(0).optional(),
      proveedor: texto(120).optional(),
      costoUsd,
    }),
    ejecutar: async ({ id: refId, ...cambios }) => {
      const actual = (await listRepuestos()).find((r) => r.id === refId);
      if (!actual) throw new Error("Ese repuesto no existe.");
      return updateRepuestoAction(refId, con(actual, cambios));
    },
  }),
  herramienta({
    nombre: "dar_de_baja_producto",
    titulo: "Dar de baja un producto",
    descripcion: "Saca un producto del inventario (queda en el historial).",
    roles: ["admin"],
    escribe: true,
    destructiva: true,
    esquema: z.object({ tipo: tipoStock, id }),
    previa: async (a) => ({ seDaDeBaja: await buscarEnStock(a.tipo, a.id) }),
    ejecutar: async (a) => {
      await buscarEnStock(a.tipo, a.id);
      const borrar = {
        celular: deleteCelularAction,
        notebook: deleteNotebookAction,
        otro: deleteOtroAction,
        repuesto: deleteRepuestoAction,
      }[a.tipo];
      await borrar(a.id);
    },
  }),
  herramienta({
    nombre: "crear_variante",
    titulo: "Crear una variante",
    descripcion: "Variante (SKU) de celular o notebook. Buscá antes con listar_variantes para no duplicarla.",
    escribe: true,
    esquema: z.object({ categoria: z.enum(["celular", "notebook"]), ...datosVariante }),
    ejecutar: async (a) => oError(await createVarianteAction(a)).variante,
  }),
  herramienta({
    nombre: "editar_variante",
    titulo: "Editar una variante",
    descripcion:
      "Cambia una variante; el precio nuevo vale para sus unidades sin precio propio. Desactivarla es solo de admin.",
    escribe: true,
    esquema: z.object({
      id,
      ...z.object(datosVariante).partial().shape,
      // Sin defaults: lo que no se manda no se toca.
      color: texto(40).optional(),
      stockMinimo: z.number().int().min(0).optional(),
      activa: z.boolean().optional(),
    }),
    ejecutar: async ({ id: refId, activa, ...cambios }) => {
      const actual = (await listVariantes({ categoria: "todas", incluirInactivas: true })).find((v) => v.id === refId);
      if (!actual) throw new Error("Esa variante no existe.");
      let variante = actual;
      if (Object.values(cambios).some((v) => v !== undefined)) {
        variante = oError(await updateVarianteAction(refId, con(actual, cambios))).variante;
      }
      if (activa !== undefined) {
        const r = await setVarianteActivaAction(refId, activa);
        if (!r.ok) throw new Error(r.error ?? "No se pudo cambiar la variante.");
        variante = { ...variante, activa };
      }
      return variante;
    },
  }),
  herramienta({
    nombre: "eliminar_variante",
    titulo: "Eliminar una variante",
    descripcion: "Borra una variante sin unidades. No se puede deshacer.",
    roles: ["admin"],
    escribe: true,
    destructiva: true,
    esquema: z.object({ id }),
    ejecutar: async (a) => {
      const r = await deleteVarianteAction(a.id);
      if (!r.ok) throw new Error(r.error ?? "No se pudo eliminar la variante.");
    },
  }),
];
