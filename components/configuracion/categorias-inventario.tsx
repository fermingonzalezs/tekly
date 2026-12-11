"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, GrillaCampos, Input, Select } from "@/components/ui/field";
import { useCategorias } from "@/components/categorias-provider";
import { chartColor } from "@/lib/chart";
import {
  NOMBRE_CATEGORIA_MAX,
  categoriasOtros,
  errorCategoria,
  esSerializada,
  indiceColorCategoria,
  ordenarCategorias,
} from "@/lib/categorias";
import { thDivider } from "@/lib/ui-styles";
import { cn } from "@/lib/utils";
import type { CategoriaInventario } from "@/lib/types";
import {
  borrarCategoriaAction,
  guardarCategoriaAction,
  moverCategoriaAction,
} from "@/app/(app)/configuracion/actions";

const chip = "inline-flex items-center gap-1.5 rounded-md bg-neutral-100 px-2 py-0.5 text-xs text-neutral-700";

/** Configuración → Categorías (plan 030): nombres de Celulares/Notebooks y
 * las categorías de Otros de la tienda. Solo admin. */
export function CategoriasInventario() {
  const categorias = useCategorias();
  const router = useRouter();
  const [editando, setEditando] = useState<CategoriaInventario | "nueva" | null>(null);
  const [moviendo, startMover] = useTransition();
  const fijas = ordenarCategorias(categorias).filter((c) => c.tipo !== "otro");
  const otras = categoriasOtros(categorias);

  function mover(id: string, dir: -1 | 1) {
    startMover(async () => {
      await moverCategoriaAction(id, dir);
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <p className="text-start text-[13px] text-neutral-600">
          Cambiá cómo se llaman Celulares y Notebooks en tu tienda, y armá las categorías de
          «Otros». Cada una puede tener su propia pestaña en Inventario o ir dentro de «Otros», y
          ser serializada (cada unidad con su número de serie, que se puede buscar) o por cantidad.
        </p>
        <Button icon={Plus} variant="tonal" className="sm:ml-auto" onClick={() => setEditando("nueva")}>
          Nueva categoría
        </Button>
      </div>

      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs">
              <th className={cn("px-4 py-3", thDivider)}>Categoría</th>
              <th className={cn("px-4 py-3", thDivider)}>En Inventario</th>
              <th className={cn("px-4 py-3", thDivider)}>Serializada</th>
              <th className={cn("px-4 py-3", thDivider)}>Batería</th>
              <th className={cn("px-4 py-3", thDivider)}>Precios</th>
              <th className={cn("px-4 py-3", thDivider)}>Estado</th>
              <th className="w-px px-3 py-3">
                <span className="sr-only">Orden</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {fijas.map((c) => (
              <tr
                key={c.id}
                onClick={() => setEditando(c)}
                className="cursor-pointer border-t border-neutral-100 first:border-t-0 hover:bg-neutral-50"
              >
                <td className="px-4 py-2.5 font-semibold text-neutral-900">{c.nombre}</td>
                <td className="px-4 py-2.5">Pestaña propia</td>
                <td className="px-4 py-2.5 text-neutral-500">
                  Sí ({c.tipo === "celular" ? "IMEI" : "N.º de serie"})
                </td>
                <td className="px-4 py-2.5 text-neutral-500">
                  {c.tipo === "celular" ? "Sí" : "En usadas"}
                </td>
                <td className="px-4 py-2.5 text-neutral-500">U$</td>
                <td className="px-4 py-2.5">
                  <span className={chip}>Fija</span>
                </td>
                <td className="w-px px-3 py-2.5" />
              </tr>
            ))}
            {otras.map((c, i) => (
              <tr
                key={c.id}
                onClick={() => setEditando(c)}
                className={cn(
                  "cursor-pointer border-t border-neutral-100 hover:bg-neutral-50",
                  !c.activa && "text-neutral-500",
                )}
              >
                <td className="px-4 py-2.5">
                  <span className="inline-flex items-center gap-2 font-medium">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ background: chartColor(indiceColorCategoria(categorias, c.id)) }}
                    />
                    {c.nombre}
                  </span>
                </td>
                <td className="px-4 py-2.5">{c.enPestana ? "Pestaña propia" : "Dentro de «Otros»"}</td>
                <td className="px-4 py-2.5">{esSerializada(c) ? "Sí (N.º de serie)" : "No (por cantidad)"}</td>
                <td className="px-4 py-2.5">{c.pideBateria ? "En usadas" : "—"}</td>
                <td className="px-4 py-2.5">{c.monedaPrecio === "ars" ? "$ (pesos)" : "U$"}</td>
                <td className="px-4 py-2.5">
                  <span className={chip}>{c.activa ? "Activa" : "Desactivada"}</span>
                </td>
                <td className="w-px px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                  <span className="inline-flex gap-1">
                    <IconButton
                      aria-label={`Subir ${c.nombre}`}
                      icon={ArrowUp}
                      variant="ghost"
                      size="sm"
                      disabled={i === 0 || moviendo}
                      onClick={() => mover(c.id, -1)}
                    />
                    <IconButton
                      aria-label={`Bajar ${c.nombre}`}
                      icon={ArrowDown}
                      variant="ghost"
                      size="sm"
                      disabled={i === otras.length - 1 || moviendo}
                      onClick={() => mover(c.id, 1)}
                    />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <CategoriaDialog
        key={editando === null ? "categoria-none" : editando === "nueva" ? "categoria-nueva" : editando.id}
        categoria={editando}
        categorias={categorias}
        onClose={() => setEditando(null)}
        onGuardada={() => {
          setEditando(null);
          router.refresh();
        }}
      />
    </div>
  );
}

/** Propiedades de una categoría (alta o edición). Lo usan Configuración →
 * Categorías y el lápiz «Editar categoría» de Inventario: mismas validaciones
 * y la misma `guardarCategoriaAction` (admin-only). Celulares/Notebooks: solo
 * el nombre. */
export function CategoriaDialog({
  categoria,
  categorias,
  onClose,
  onGuardada,
}: {
  categoria: CategoriaInventario | "nueva" | null;
  categorias: CategoriaInventario[];
  onClose: () => void;
  onGuardada: () => void;
}) {
  const editando = categoria && categoria !== "nueva" ? categoria : null;
  const fija = !!editando && editando.tipo !== "otro";
  const [nombre, setNombre] = useState(editando?.nombre ?? "");
  const [enPestana, setEnPestana] = useState(editando?.enPestana ?? false);
  const [vendePor, setVendePor] = useState<"unidad" | "cantidad">(editando?.vendePor ?? "unidad");
  const [pideBateria, setPideBateria] = useState(editando?.pideBateria ?? false);
  const [monedaPrecio, setMonedaPrecio] = useState<"usd" | "ars">(editando?.monedaPrecio ?? "usd");
  // La garantía ya no se edita acá (se elige por producto): se conserva la
  // que tuviera la categoría para no borrarla al guardar.
  const garantia = editando?.garantia ?? "";
  const [activa, setActiva] = useState(editando?.activa ?? true);
  const [error, setError] = useState<string | null>(null);
  const [guardando, startGuardar] = useTransition();
  const [borrando, startBorrar] = useTransition();

  const errorLocal = errorCategoria({ nombre, garantia }, categorias, editando?.id);

  function guardar() {
    if (errorLocal) return setError(errorLocal);
    startGuardar(async () => {
      const r = await guardarCategoriaAction(editando?.id ?? null, {
        nombre,
        enPestana,
        activa,
        vendePor,
        pideBateria,
        garantia,
        monedaPrecio,
      });
      if (r.error) setError(r.error);
      else onGuardada();
    });
  }

  function borrar() {
    if (!editando) return;
    startBorrar(async () => {
      const r = await borrarCategoriaAction(editando.id);
      if (r.error) setError(r.error);
      else onGuardada();
    });
  }

  return (
    <Dialog
      open={categoria !== null}
      onClose={onClose}
      formulario
      title={editando ? `Editar ${editando.nombre}` : "Nueva categoría"}
      description={
        fija
          ? `Es una categoría fija: podés cambiarle el nombre (por ejemplo, «${editando?.tipo === "celular" ? "iPhones" : "MacBooks"}»).`
          : "Categoría de «Otros»: iPad, AirPods, Watch, accesorios…"
      }
      footer={
        <>
          {error && (
            <p aria-live="polite" className="mr-auto text-sm text-red-600">
              {error}
            </p>
          )}
          {editando && !fija && (
            <Button variant="danger-outline" loading={borrando} onClick={borrar} fullOnMobile>
              Borrar
            </Button>
          )}
          <Button variant="outline" onClick={onClose} fullOnMobile>
            Cancelar
          </Button>
          <Button variant="primary" loading={guardando} onClick={guardar} fullOnMobile>
            {guardando ? "Guardando…" : "Guardar"}
          </Button>
        </>
      }
    >
      <GrillaCampos>
        <Field label="Nombre" className="sm:col-span-3">
          <Input
            value={nombre}
            maxLength={NOMBRE_CATEGORIA_MAX}
            onChange={(e) => {
              setNombre(e.target.value);
              setError(null);
            }}
            placeholder={fija ? undefined : "Ej. Watch"}
            autoFocus
          />
        </Field>
        {!fija && (
          <>
            <Field label="En Inventario">
              <Select value={enPestana ? "si" : "no"} onChange={(e) => setEnPestana(e.target.value === "si")}>
                <option value="si">Pestaña propia</option>
                <option value="no">Dentro de «Otros»</option>
              </Select>
            </Field>
            <Field label="Serializada">
              <Select
                value={vendePor}
                onChange={(e) => {
                  setVendePor(e.target.value as "unidad" | "cantidad");
                  setError(null);
                }}
              >
                <option value="unidad">Sí</option>
                <option value="cantidad">No</option>
              </Select>
            </Field>
            <Field label="Precios en">
              <Select
                value={monedaPrecio}
                onChange={(e) => setMonedaPrecio(e.target.value as "usd" | "ars")}
              >
                <option value="usd">Dólares (U$)</option>
                <option value="ars">Pesos ($)</option>
              </Select>
            </Field>
            {monedaPrecio === "ars" && (
              <p className="text-[13px] text-neutral-500 sm:col-span-3">
                El precio de venta de cada producto se carga en pesos y queda fijo (ej. una funda a
                $ 5.000): en cada venta se pasa a dólares con la cotización del momento.
                {editando && editando.monedaPrecio !== "ars" &&
                  " Los productos que ya tiene esta categoría pasan a pesos con la cotización de hoy."}
              </p>
            )}
            {editando && editando.monedaPrecio === "ars" && monedaPrecio === "usd" && (
              <p className="text-[13px] text-neutral-500 sm:col-span-3">
                Los productos de esta categoría quedan con su precio en dólares de hoy.
              </p>
            )}
            <p className="text-[13px] text-neutral-500 sm:col-span-3">
              {vendePor === "unidad"
                ? "Cada unidad se carga con su número de serie / IMEI y se puede buscar por él en Inventario, Nueva venta y Ventas."
                : "Se cuenta solo la cantidad en stock, sin número de serie."}
              {editando && editando.vendePor !== vendePor && (
                <>
                  {" "}
                  Si algún producto de esta categoría todavía tiene stock{" "}
                  {vendePor === "unidad" ? "por cantidad" : "con número de serie"}, no se va a poder
                  cambiar; los que no tienen stock se pasan solos.
                </>
              )}
            </p>
            <div className="space-y-1.5 text-start sm:col-span-3">
              <label className="flex items-center gap-2 text-sm text-neutral-600">
                <input
                  type="checkbox"
                  checked={pideBateria}
                  onChange={(e) => setPideBateria(e.target.checked)}
                  className="h-4 w-4 shrink-0 rounded border-neutral-300 text-accent"
                />
                Pedir batería % en las unidades usadas
              </label>
              <label className="flex items-center gap-2 text-sm text-neutral-600">
                <input
                  type="checkbox"
                  checked={activa}
                  onChange={(e) => setActiva(e.target.checked)}
                  className="h-4 w-4 shrink-0 rounded border-neutral-300 text-accent"
                />
                Categoría activa (se ofrece al cargar productos)
              </label>
            </div>
          </>
        )}
      </GrillaCampos>
    </Dialog>
  );
}
