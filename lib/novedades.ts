import type { Rol } from "@/lib/auth/types";
import { fechaISOAR } from "@/lib/format";
import { tieneRol } from "@/lib/roles";

/** Novedades de Tekly: el texto vive acá, versionado con el cambio que cuenta.
 * El server filtra por rol y manda al cliente solo lo que le toca a cada uno:
 * no importar `NOVEDADES` desde un client component. */

export type PuntoNovedad = {
  titulo: string;
  texto: string;
  /** Letra chica debajo del texto, con su propio filtro de rol. */
  aclaracion?: { texto: string; roles?: Rol[] };
  /** Quién lo ve (con tener uno alcanza; admin ve todo). Sin `roles` = todos. */
  roles?: Rol[];
};

export type Novedad = {
  /** Correlativo, nunca se reusa: `profiles.novedades_vistas` guarda hasta cuál
   * leyó cada usuario. */
  numero: number;
  /** Día de publicación (`YYYY-MM-DD`). */
  fecha: string;
  titulo: string;
  /** `true` = además abre el cartel al entrar. Solo cambios importantes. */
  cartel: boolean;
  puntos: PuntoNovedad[];
};

export type NovedadVista = Novedad & { nueva: boolean };

/** Lo que se guarda por usuario (`profiles`). */
export type LecturaNovedades = {
  vistas: number;
  cartelAt: string | null;
  /** Alta del usuario: lo publicado hasta ese día no es novedad para él. */
  usuarioDesde: string;
};

/** Más nueva primero. */
export const NOVEDADES: Novedad[] = [
  {
    numero: 6,
    fecha: "2026-12-31",
    titulo: "Secciones a un clic y nombres en mayúscula",
    cartel: false,
    puntos: [
      {
        titulo: "Cambiá de sección con un solo clic",
        texto:
          "Cuando entrás a una categoría con varias secciones, como Ventas o Stock, las ves todas en una barra debajo del menú. Ya no hace falta abrir el desplegable cada vez.",
      },
      {
        titulo: "Los clientes se ven en mayúscula",
        texto:
          "En Reparaciones, el nombre del cliente ahora aparece en mayúscula en la lista y en el detalle, igual que en Ventas.",
      },
    ],
  },
  {
    numero: 5,
    fecha: "2026-12-31",
    titulo: "Analíticas renovadas",
    cartel: false,
    puntos: [
      {
        titulo: "Un aviso cuando faltan datos",
        texto:
          "Si un gráfico todavía tiene pocos datos aparece borroso, con un cartel que te dice cuántos faltan. Podés verlo igual con un botón.",
        roles: ["admin"],
      },
      {
        titulo: "Gráficos más claros",
        texto:
          "Cada gráfico te dice arriba su dato principal: tu mejor día, qué producto se vende más o cuánto te queda de cada U$ 100. También hay nuevos, como los productos más vendidos y el tiempo de entrega.",
        roles: ["admin"],
      },
      {
        titulo: "Más meses para comparar",
        texto:
          "Sumamos los últimos 3 y 12 meses, y la facturación se compara con el período anterior.",
        roles: ["admin"],
      },
      {
        titulo: "Las notebooks cuentan en el stock",
        texto: "La pestaña Inventario ahora las suma en el valor, las unidades y la antigüedad.",
        roles: ["admin"],
      },
    ],
  },
  {
    numero: 4,
    fecha: "2026-12-30",
    titulo: "Inventario más claro y conexión con Claude",
    cartel: false,
    puntos: [
      {
        titulo: "Inventario abre por unidades",
        texto:
          "Ves cada equipo en su fila apenas entrás. En Acciones podés copiar el texto para publicar o sumarlo a una venta, ahora también en iPad, AirPods y el resto de los productos.",
      },
      {
        titulo: "Los vendidos ya no se mezclan con el stock",
        texto: "Quedan ocultos al entrar a Inventario y los ves con un botón, al lado de los filtros.",
      },
      {
        titulo: "Barras más limpias",
        texto:
          "En la computadora, las acciones de cada sección ahora son íconos. Pasá el mouse por encima y te dice qué hace cada uno.",
      },
      {
        titulo: "Conectá Tekly con Claude",
        texto:
          "Consultá y cargá datos hablando con Claude, con tus mismos permisos. Antes de guardar te muestra qué va a cargar y espera tu OK. Para empezar, tocá tu usuario, arriba a la derecha, y elegí «Conectar con Claude».",
      },
    ],
  },
  {
    numero: 3,
    fecha: "2026-12-30",
    titulo: "Varios medios de pago en cada producto",
    cartel: true,
    puntos: [
      {
        titulo: "Sumá todos los pagos que hagan falta",
        texto:
          "En el cobro de una venta, cada producto acepta varios pagos: parte en efectivo, parte por transferencia, lo que sea. Tekly los junta y eso es lo que valió el producto.",
      },
      {
        titulo: "Cobrá por separado o todo junto",
        texto:
          "Si vendés más de un producto, elegís: cargar los pagos de cada uno, o cargar el total una sola vez y que se reparta según el precio de lista.",
      },
      {
        titulo: "Ya no se carga el precio final ni el descuento",
        texto:
          "Escribís lo que cobraste y Tekly te muestra cuánto quedó por encima o por debajo de la lista. Antes de guardar te avisa qué productos quedaron distintos.",
      },
    ],
  },
  {
    numero: 2,
    fecha: "2026-12-29",
    titulo: "Recibos más claros, clientes mayoristas y todo más rápido",
    cartel: true,
    puntos: [
      {
        titulo: "Recibos con precio de lista y monto abonado",
        texto:
          "El recibo muestra cada producto a su precio de lista y, aparte, lo que abonó el cliente en cada medio de pago. El recargo ya no aparece en el recibo.",
        aclaracion: {
          texto: "La diferencia entre el precio de lista y lo que cobraste queda en el detalle de la venta y suma a tu ganancia.",
          roles: ["admin", "tecnico"],
        },
      },
      {
        titulo: "Clientes minoristas y mayoristas",
        texto:
          "Marcá el tipo en la ficha del cliente y filtrá la lista. La venta arranca sola con esa modalidad, y la podés cambiar.",
      },
      {
        titulo: "Páginas y vendedores en Configuración",
        texto:
          "Los creás y editás en Configuración → Usuarios y roles, solo como admin. Al vender, cada uno se elige de una lista.",
        roles: ["admin"],
      },
      {
        titulo: "El equipo del plan canje, sin salir de la venta",
        texto: "Tocá «Ver equipo recibido» en el detalle de la venta y se abre ahí mismo, sin pasar a Compras.",
      },
      {
        titulo: "Todo carga más rápido",
        texto: "Mudamos el sistema a San Pablo, al lado de donde se guardan los datos.",
      },
    ],
  },
  {
    numero: 1,
    fecha: "2026-12-29",
    titulo: "Mejoras en inventario y reparaciones",
    cartel: false,
    puntos: [
      {
        titulo: "iPad, AirPods y otros productos por unidad",
        texto: "Se ven por grupo o por unidad, igual que los celulares, y la condición se cambia desde la tabla.",
      },
      {
        titulo: "Los equipos entran como «Disponible»",
        texto: "Lo que ingresás al stock queda listo para vender, sin pasar por «En revisión».",
        roles: ["admin", "tecnico"],
      },
      {
        titulo: "El cliente de la reparación, en su tarjeta",
        texto: "El detalle del ticket muestra los datos del cliente en una tarjeta, igual que en las ventas.",
      },
    ],
  },
];

/** Días mínimos entre un cartel y el siguiente. */
export const DIAS_ENTRE_CARTELES = 7;
/** Cuánto queda una novedad leída en la campanita. */
const DIAS_EN_CAMPANITA = 30;
const DIA_MS = 24 * 60 * 60 * 1000;

/** Novedades con los puntos que le tocan a ese usuario; una sin puntos para él
 * no aparece. `nueva` = publicada después de su alta y sin leer. */
export function novedadesPara(
  user: { roles: readonly Rol[] },
  lectura: LecturaNovedades | undefined,
  novedades: Novedad[] = NOVEDADES,
): NovedadVista[] {
  const alta = lectura ? fechaISOAR(lectura.usuarioDesde) : "";
  return novedades.flatMap((n) => {
    const leToca = (roles?: Rol[]) => !roles || roles.some((r) => tieneRol(user, r));
    const puntos = n.puntos
      .filter((p) => leToca(p.roles))
      .map((p) => (leToca(p.aclaracion?.roles) ? p : { ...p, aclaracion: undefined }));
    if (puntos.length === 0) return [];
    return [{ ...n, puntos, nueva: !!lectura && n.numero > lectura.vistas && n.fecha > alta }];
  });
}

/** Las que se juntan en el cartel de entrada: nuevas e importantes, y nunca
 * dos carteles en la misma semana. Vacío = no se muestra. */
export function novedadesDelCartel(
  lista: NovedadVista[],
  cartelAt: string | null,
  ahora = new Date(),
): NovedadVista[] {
  if (cartelAt && ahora.getTime() - Date.parse(cartelAt) < DIAS_ENTRE_CARTELES * DIA_MS) return [];
  return lista.filter((n) => n.nueva && n.cartel);
}

/** Las de la campanita: las nuevas y las del último mes. */
export function novedadesDeCampanita(lista: NovedadVista[], ahora = new Date()): NovedadVista[] {
  const desde = fechaISOAR(new Date(ahora.getTime() - DIAS_EN_CAMPANITA * DIA_MS).toISOString());
  return lista.filter((n) => n.nueva || n.fecha >= desde);
}

export const ULTIMA_NOVEDAD = Math.max(0, ...NOVEDADES.map((n) => n.numero));
