"use client";

import { useEffect, useState, useTransition } from "react";
import { desconectarAction, listConexionesAction } from "@/app/(app)/configuracion/actions";
import { CopiarTexto } from "@/components/copiar-texto";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChartTitle } from "@/components/ui/chart-title";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { Conexion } from "@/lib/auth";
import { fmtFechaHora } from "@/lib/format";

/** «Conectar con Claude»: la dirección del conector, los pasos y las
 *  aplicaciones ya conectadas. La ve cualquier rol (cada uno conecta su usuario). */
export function ConectarClaude() {
  const [url, setUrl] = useState("");
  const [conexiones, setConexiones] = useState<Conexion[] | null>(null);
  const [aCortar, setACortar] = useState<Conexion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    setUrl(`${window.location.origin}/api/mcp`);
    listConexionesAction()
      .then(setConexiones)
      .catch(() => setConexiones(null));
  }, []);

  function desconectar(c: Conexion) {
    setError(null);
    startTransition(async () => {
      const r = await desconectarAction(c.clienteId);
      if (r.error) {
        setError(r.error);
        return;
      }
      setConexiones((prev) => (prev ?? []).filter((x) => x.clienteId !== c.clienteId));
      setACortar(null);
    });
  }

  return (
    <Card className="max-w-lg p-5">
      <ChartTitle align="left" divider sub="Consultá y cargá datos hablando con Claude, con tus mismos permisos">
        Conectar con Claude
      </ChartTitle>
      <div className="space-y-3 text-[13px] text-neutral-600">
        <ol className="list-decimal space-y-1 pl-5">
          <li>Copiá esta dirección.</li>
          <li>En Claude, entrá a Configuración → Conectores → Agregar conector personalizado y pegala.</li>
          <li>Iniciá sesión en Tekly y tocá «Conectar».</li>
        </ol>
        <div className="flex items-center gap-2 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-1.5">
          <span className="min-w-0 flex-1 break-all font-mono text-xs text-neutral-900">{url || "…"}</span>
          <CopiarTexto texto={url} label="Copiar dirección" />
        </div>
        <p className="text-xs text-neutral-500">
          Antes de guardar algo, Claude te muestra qué va a cargar y espera tu OK.
        </p>
        {conexiones && conexiones.length > 0 && (
          <ul className="divide-y divide-neutral-100 border-t border-neutral-100">
            {conexiones.map((c) => (
              <li key={c.clienteId} className="flex items-center gap-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-neutral-900">{c.nombre}</p>
                  <p className="text-xs text-neutral-500">Conectada el {fmtFechaHora(c.desde)}</p>
                </div>
                <Button size="sm" variant="danger-outline" onClick={() => setACortar(c)}>
                  Desconectar
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <ConfirmDialog
        open={!!aCortar}
        onClose={() => setACortar(null)}
        title="Desconectar"
        confirmLabel="Desconectar"
        pending={pending}
        onConfirm={() => {
          if (aCortar) desconectar(aCortar);
        }}
      >
        <p>{aCortar?.nombre ?? "La aplicación"} deja de tener acceso a Tekly con tu usuario.</p>
        {error && <p className="text-red-600">{error}</p>}
      </ConfirmDialog>
    </Card>
  );
}
