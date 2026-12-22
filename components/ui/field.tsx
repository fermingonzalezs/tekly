"use client";

import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
} from "react";
import { cn } from "@/lib/utils";

// En el server `useLayoutEffect` avisa por consola; allá no hay nada que medir.
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Letra mínima a la que puede achicarse un desplegable para que su texto
 * entre entero (regla: ningún texto cortado en una casilla). */
const SELECT_FONT_MIN_PX = 11;

let canvasMedida: CanvasRenderingContext2D | null = null;
function anchoTexto(texto: string, font: string): number {
  canvasMedida ??= document.createElement("canvas").getContext("2d");
  if (!canvasMedida) return 0;
  canvasMedida.font = font;
  return canvasMedida.measureText(texto).width;
}

const base =
  "h-9 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm text-neutral-900 outline-none transition-colors focus:border-accent disabled:bg-neutral-50 disabled:text-neutral-400";

/** `id` del label del `Field` que envuelve a la casilla: así un lector de
 * pantalla anuncia «Nombre» sin pasar `id`/`htmlFor` en cada formulario. */
const LabelDeCampo = createContext<string | undefined>(undefined);

/** `aria-labelledby` del `Field`, salvo que la casilla traiga su propio nombre
 * o su propio `id` (label asociado a mano). */
function useNombreDeCampo(props: {
  id?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}): string | undefined {
  const delCampo = useContext(LabelDeCampo);
  return props["aria-labelledby"] ?? (props["aria-label"] || props.id ? undefined : delCampo);
}

export function Label({
  children,
  className,
  id,
}: {
  id?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label
      id={id}
      className={cn(
        "mb-1 block text-[11px] font-semibold uppercase tracking-wider text-neutral-500",
        className,
      )}
    >
      {children}
    </label>
  );
}

export const Input = forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(function Input({ className, ...props }, ref) {
  const nombre = useNombreDeCampo(props);
  return <input ref={ref} className={cn(base, className)} {...props} aria-labelledby={nombre} />;
});

/**
 * Desplegable. **Nunca corta el texto elegido**: si la opción no entra en el
 * ancho de la casilla, achica la letra lo justo (hasta `SELECT_FONT_MIN_PX`)
 * y, si aun así no entra, deja el texto completo en el `title`. Se vuelve a
 * medir al cambiar el valor, las opciones o el ancho.
 */
export function Select({
  className,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  const ref = useRef<HTMLSelectElement>(null);
  const nombre = useNombreDeCampo(props);

  const ajustar = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.removeProperty("font-size");
    el.removeAttribute("title");
    const texto = el.options[el.selectedIndex]?.text ?? "";
    if (!texto || el.clientWidth === 0) return;
    const cs = getComputedStyle(el);
    const disponible =
      el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 2;
    const base = parseFloat(cs.fontSize);
    const ancho = anchoTexto(texto, `${cs.fontWeight} ${base}px ${cs.fontFamily}`);
    if (ancho <= disponible) return;
    const tamano = Math.max(SELECT_FONT_MIN_PX, Math.floor((base * disponible) / ancho * 10) / 10);
    // `important`: le gana a un tamaño fijado con `!text-[..]` en la clase.
    el.style.setProperty("font-size", `${tamano}px`, "important");
    if (anchoTexto(texto, `${cs.fontWeight} ${tamano}px ${cs.fontFamily}`) > disponible) {
      el.title = texto;
    }
  }, []);

  useIsoLayoutEffect(ajustar, [ajustar, props.value, props.defaultValue, props.children]);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => ajustar());
    ro.observe(el);
    // Sora carga después del primer render: medir de nuevo con la fuente real.
    document.fonts?.ready.then(ajustar).catch(() => {});
    return () => ro.disconnect();
  }, [ajustar]);

  const { onChange } = props;
  return (
    <select
      ref={ref}
      className={cn(base, "pr-8", className)}
      {...props}
      aria-labelledby={nombre}
      onChange={(e) => {
        onChange?.(e);
        // No controlado (sin `value`): el efecto no se entera del cambio.
        if (props.value === undefined) ajustar();
      }}
    />
  );
}

export function Textarea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const nombre = useNombreDeCampo(props);
  return (
    <textarea
      className={cn(base, "h-auto py-2 leading-relaxed", className)}
      {...props}
      aria-labelledby={nombre}
    />
  );
}

export function Field({
  label,
  children,
  className,
  labelClassName,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
  labelClassName?: string;
}) {
  const id = useId();
  return (
    <div className={className}>
      <Label id={id} className={labelClassName}>{label}</Label>
      <LabelDeCampo.Provider value={id}>{children}</LabelDeCampo.Provider>
    </div>
  );
}

/** Grilla estándar de un formulario: 3 casillas por fila desde `sm`, 1 en
 * mobile. Un campo largo (nombre, dirección, textarea, buscador) ocupa la fila
 * entera con `className="sm:col-span-3"`; un par que necesita más aire usa
 * `sm:col-span-2`. Ver `Dialog` prop `formulario`. */
export function GrillaCampos({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("grid grid-cols-1 gap-3.5 sm:grid-cols-3", className)}>
      {children}
    </div>
  );
}
