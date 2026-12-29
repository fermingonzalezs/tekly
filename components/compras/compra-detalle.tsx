"use client";

import { Card } from "@/components/ui/card";
import {
  ReciboCampos,
  ReciboChecklist,
  ReciboImprimir,
  ReciboNota,
} from "@/components/recibos/recibo";
import { agruparLineas } from "@/lib/compras";
import type { Negocio } from "@/lib/db/configuracion";
import { fmtArs, fmtDateSlash, fmtUsd } from "@/lib/format";
import { compraEstado, medioPago as medioPagoCfg } from "@/lib/status";
import type { Compra, IngresoStock } from "@/lib/types";

export function hrefDeIngreso(i: IngresoStock): string | null {
  if (i.celularId) return `/inventario?tab=celulares&celular=${i.celularId}`;
  if (i.notebookId) return `/inventario?tab=notebooks&notebook=${i.notebookId}`;
  if (i.repuestoId) return `/inventario?tab=repuestos&q=${encodeURIComponent(i.detalle)}`;
  if (i.otroId) return `/inventario?tab=otros&q=${encodeURIComponent(i.detalle)}`;
  return null;
}

/** Nombre de la contraparte -- proveedor de siempre, o el cliente cuando
 * es un canje recibido en una venta (`origen === "canje"`, ver "Ventas" en
 * CLAUDE.md). */
export function contraparteDe(c: Compra) {
  return c.proveedor || (c.origen === "canje" ? c.cliente ?? "" : "") || "Sin proveedor";
}

/** Datos del equipo de un canje. Los canjes anteriores a las columnas
 * `canje_*` (plan 020) toman el modelo del ítem y el color del checklist. */
export function equipoDeCanje(c: Compra) {
  return {
    modelo: c.canjeModelo || c.items[0]?.detalle || "—",
    /** Canjes anteriores al 10/12 no lo tienen (puede estar en el modelo). */
    almacenamiento: c.canjeAlmacenamiento || "",
    color: c.canjeColor || c.checklist?.color || "",
    condicion: c.canjeCondicion || "",
    bateria: c.canjeBateria,
  };
}

/** Recibo imprimible de un equipo recibido en canje (Compras y Ventas). */
export function ReciboCanje({
  compra,
  negocio,
  open,
  onClose,
}: {
  compra: Compra;
  negocio: Negocio;
  open: boolean;
  onClose: () => void;
}) {
  return (
    <ReciboImprimir
      open={open}
      onClose={onClose}
      titulo="Recibo de canje"
      nro={compra.id}
      fecha={fmtDateSlash(compra.fechaISO)}
      cliente={compra.cliente ?? ""}
      negocio={negocio}
      compacto
      sello="canje"
    >
      {(() => {
        const eq = equipoDeCanje(compra);
        return (
          <ReciboCampos
            filas={[
              ["Modelo", eq.modelo],
              ...(eq.almacenamiento ? [["Almacenamiento", eq.almacenamiento] as [string, string]] : []),
              ["Serial / IMEI", compra.imei || "—"],
              ["Color", eq.color || "—"],
              ["Estado", eq.condicion || "—"],
              [
                "Batería",
                eq.condicion === "NUEVO" ? "No aplica" : eq.bateria !== undefined ? `${eq.bateria}%` : "—",
              ],
            ]}
          />
        );
      })()}
      {compra.checklist && (
        <ReciboChecklist titulo="Checklist de ingreso" checklist={compra.checklist} ocultarColor />
      )}
      <ReciboCampos
        className="mt-5"
        filas={[
          ["Aplicado a", compra.ventaId ? `Venta ${compra.ventaId}` : "—"],
          ["Valor reconocido", fmtUsd(compra.totalUsd)],
        ]}
      />
      <ReciboNota titulo="Detalles del equipo" texto={compra.aclaraciones ?? ""} />
    </ReciboImprimir>
  );
}

export function CompraDetalle({ compra, ingresos }: { compra: Compra; ingresos: IngresoStock[] }) {
  const metaFields = [
    {
      label: compra.origen === "canje" ? "Proveedor (cliente del canje)" : "Proveedor",
      value: contraparteDe(compra),
    },
    { label: "Fecha", value: compra.fecha },
    { label: "Medio de pago", value: medioPagoCfg[compra.medioPago].label },
    { label: "Estado", value: compraEstado[compra.estado].label },
    ...(compra.origen === "proveedor"
      ? [{ label: "Stock", value: compra.subeStock ? "Ingresó al stock" : "No sube al stock" }]
      : [{ label: "Stock", value: compra.celularId ? "En el stock" : "Sin ingresar" }]),
    ...(compra.costosAdicionalesUsd
      ? [{ label: "Costos adicionales", value: fmtUsd(compra.costosAdicionalesUsd) }]
      : []),
    ...(compra.montoArs != null
      ? [
          { label: "Monto pagado", value: fmtArs(compra.montoArs) },
          { label: "Cotización", value: fmtArs(compra.cotizacion ?? 0) },
        ]
      : []),
  ];
  return (
    <div className="space-y-4">
      <div>
        <p className="mb-1.5 border-b border-neutral-200 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
          Información general
        </p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {metaFields.map((f) => (
            <Card key={f.label} className="p-2 text-center">
              <p className="font-grotesk truncate border-b border-neutral-300 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                {f.label}
              </p>
              <p className="mt-1.5 break-words text-sm font-normal text-neutral-600">{f.value}</p>
            </Card>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-1.5 border-b border-neutral-200 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
          Ítems
        </p>
        <Card className="divide-y divide-neutral-100 overflow-hidden md:hidden">
          {agruparLineas(compra.items).map((i, idx) => (
            <div key={idx} className="flex items-center justify-between gap-2 px-3 py-2">
              <span className="min-w-0 flex-1 truncate text-sm text-neutral-900">
                {i.detalle}
              </span>
              <span className="shrink-0 text-xs tabular-nums text-neutral-500">×{i.cantidad}</span>
              <span className="shrink-0 text-sm font-semibold tabular-nums">
                {fmtUsd(i.cantidad * i.costoUsd)}
              </span>
            </div>
          ))}
          <div
            className="flex items-center justify-between gap-2 px-3 py-2"
            style={{ backgroundColor: "var(--accent-soft)" }}
          >
            <span className="text-sm font-semibold uppercase tracking-wide text-neutral-900">
              Total
            </span>
            <span className="text-sm font-semibold tabular-nums">{fmtUsd(compra.totalUsd)}</span>
          </div>
        </Card>
        <div className="hidden overflow-hidden rounded-xl border border-neutral-200 md:block">
          <table className="w-full text-sm [&_td]:text-center [&_th]:text-center">
            <thead>
              <tr className="border-b border-neutral-100 text-xs text-neutral-500">
                <th className="px-4 py-2 text-center">Detalle</th>
                <th className="px-4 py-2">Cant</th>
                <th className="px-4 py-2">Costo unit.</th>
                <th className="px-4 py-2">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {agruparLineas(compra.items).map((i, idx) => (
                <tr key={idx} className="border-t border-neutral-100 first:border-t-0">
                  <td className="px-4 py-2.5">{i.detalle}</td>
                  <td className="px-4 py-2.5 tabular-nums">{i.cantidad}</td>
                  <td className="px-4 py-2.5 tabular-nums text-neutral-500">{fmtUsd(i.costoUsd)}</td>
                  <td className="px-4 py-2.5 font-semibold tabular-nums">
                    {fmtUsd(i.cantidad * i.costoUsd)}
                  </td>
                </tr>
              ))}
              <tr
                className="border-t border-neutral-100 font-semibold text-neutral-900"
                style={{ backgroundColor: "var(--accent-soft)", backgroundImage: "none" }}
              >
                <td className="px-4 py-2.5 uppercase tracking-wide" colSpan={3}>
                  Total
                </td>
                <td className="px-4 py-2.5 tabular-nums">{fmtUsd(compra.totalUsd)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {compra.notas && (
        <p className="text-sm text-neutral-600">
          <span className="font-semibold text-neutral-900">Notas: </span>
          {compra.notas}
        </p>
      )}

      {ingresos.length > 0 && (
        <div>
          <p className="mb-1.5 border-b border-neutral-200 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
            Ingresó al stock
          </p>
          <ul className="divide-y divide-neutral-100 rounded-xl border border-neutral-200">
            {ingresos.map((i) => {
              const href = hrefDeIngreso(i);
              return (
                <li key={i.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 truncate">
                    {i.detalle}
                    {i.serie && (
                      <span className="ml-2 font-mono text-xs text-neutral-500">{i.serie}</span>
                    )}
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-neutral-500">×{i.cantidad}</span>
                  {href && (
                    <a href={href} className="shrink-0 text-xs font-semibold text-accent hover:underline">
                      Ver en inventario
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {compra.origen === "canje" && (
        <div>
          <p className="mb-1.5 border-b border-neutral-200 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
            Información del equipo
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(() => {
              const eq = equipoDeCanje(compra);
              return [
                { label: "Modelo", value: eq.modelo },
                { label: "Almacenamiento", value: eq.almacenamiento || "—" },
                { label: "IMEI / serial", value: compra.imei || "—" },
                { label: "Color", value: eq.color || "—" },
                { label: "Estado", value: eq.condicion || "—" },
                {
                  label: "Batería",
                  value:
                    eq.condicion === "NUEVO" ? "No aplica" : eq.bateria !== undefined ? `${eq.bateria}%` : "—",
                },
                { label: "Precio de compra", value: fmtUsd(compra.totalUsd) },
                { label: "Testeo", value: compra.checklist ? "Hecho" : "No se hizo" },
                { label: "Venta", value: compra.ventaId ?? "—" },
              ];
            })().map((f) => (
              <Card key={f.label} className="p-2 text-center">
                <p className="font-grotesk truncate border-b border-neutral-300 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                  {f.label}
                </p>
                <p className="mt-1.5 break-words text-sm font-normal text-neutral-600">{f.value}</p>
              </Card>
            ))}
          </div>
          {compra.celularId && (
            <a
              href={`/inventario?tab=celulares&celular=${compra.celularId}`}
              className="mt-3 inline-block text-xs font-semibold text-accent hover:underline"
            >
              Ver celular en inventario
            </a>
          )}
          {compra.checklist && (
            <div className="mt-3">
              <ReciboChecklist
                titulo="Checklist de ingreso"
                checklist={compra.checklist}
                ocultarColor
              />
            </div>
          )}
          {compra.aclaraciones && (
            <p className="mt-3 text-sm text-neutral-600">
              <span className="font-semibold text-neutral-900">Detalles: </span>
              {compra.aclaraciones}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
