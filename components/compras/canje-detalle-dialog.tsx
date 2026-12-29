"use client";

import { useEffect, useState } from "react";
import { Loader2, Printer } from "lucide-react";
import { getCanjeAction } from "@/app/(app)/ventas/actions";
import { CompraDetalle, ReciboCanje } from "@/components/compras/compra-detalle";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { Negocio } from "@/lib/db/configuracion";
import type { Compra } from "@/lib/types";

/** Equipo recibido en canje, abierto encima del detalle de la venta: al cerrar
 * se vuelve a donde se estaba. Montar con `key={compraId}`. */
export function CanjeDetalleDialog({
  compraId,
  negocio,
  onClose,
}: {
  compraId: string | null;
  negocio: Negocio;
  onClose: () => void;
}) {
  const [compra, setCompra] = useState<Compra | null>(null);
  const [error, setError] = useState(false);
  const [imprimiendo, setImprimiendo] = useState(false);

  useEffect(() => {
    if (!compraId) return;
    let vigente = true;
    getCanjeAction(compraId)
      .then((c) => {
        if (!vigente) return;
        if (c) setCompra(c);
        else setError(true);
      })
      .catch(() => vigente && setError(true));
    return () => {
      vigente = false;
    };
  }, [compraId]);

  return (
    <>
      <Dialog
        open={!!compraId}
        onClose={onClose}
        size="2xl"
        title="Equipo recibido en canje"
        description={compraId ? `Compra ${compraId}` : undefined}
        footer={
          <>
            <Button variant="outline" fullOnMobile onClick={onClose}>
              Cerrar
            </Button>
            <Button
              variant="tonal"
              icon={Printer}
              fullOnMobile
              disabled={!compra}
              onClick={() => setImprimiendo(true)}
            >
              Imprimir recibo de canje
            </Button>
          </>
        }
      >
        {compra ? (
          <CompraDetalle compra={compra} ingresos={[]} />
        ) : error ? (
          <p className="py-10 text-center text-sm text-neutral-600">
            No se encontró esa compra. Puede que la hayan eliminado.
          </p>
        ) : (
          <p className="flex items-center justify-center gap-2 py-10 text-sm text-neutral-500">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Cargando…
          </p>
        )}
      </Dialog>
      {compra && (
        <ReciboCanje
          compra={compra}
          negocio={negocio}
          open={imprimiendo}
          onClose={() => setImprimiendo(false)}
        />
      )}
    </>
  );
}
