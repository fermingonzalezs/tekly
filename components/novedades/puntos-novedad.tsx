import { Check } from "lucide-react";
import type { PuntoNovedad } from "@/lib/novedades";

/** Los puntos de una novedad: en el cartel de entrada y en «Novedades». */
export function PuntosNovedad({ puntos }: { puntos: PuntoNovedad[] }) {
  return (
    <ul className="space-y-3.5">
      {puntos.map((p) => (
        <li key={p.titulo} className="flex items-center gap-3">
          <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
            <Check aria-hidden className="h-3 w-3" strokeWidth={3} />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-neutral-900">{p.titulo}</p>
            <p className="mt-0.5 text-[13px] leading-relaxed text-neutral-600">{p.texto}</p>
            {p.aclaracion && (
              <p className="mt-1 text-xs leading-relaxed text-neutral-500">{p.aclaracion.texto}</p>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
