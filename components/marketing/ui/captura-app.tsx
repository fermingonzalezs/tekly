import { cn } from "@/lib/utils";

/** Captura real del sistema (`public/landing/<pantalla>.webp`, generada con
 * `scripts/capturas-landing.mjs`) dentro de un marco de navegador. */
export function CapturaApp({
  pantalla,
  alt,
  className,
}: {
  pantalla: "dashboard" | "ventas" | "inventario" | "reparaciones";
  alt: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl shadow-accent/15",
        className,
      )}
    >
      <div aria-hidden="true" className="flex items-center gap-1.5 border-b border-neutral-100 bg-neutral-50 px-3.5 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-neutral-200" />
        <span className="h-2.5 w-2.5 rounded-full bg-neutral-200" />
        <span className="h-2.5 w-2.5 rounded-full bg-neutral-200" />
      </div>
      <img
        src={`/landing/${pantalla}.webp`}
        alt={alt}
        width={2040}
        height={1275}
        loading="lazy"
        decoding="async"
        className="block h-auto w-full"
      />
    </div>
  );
}
