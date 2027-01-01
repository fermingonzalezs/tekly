"use client";

import { useEffect, useRef, useState } from "react";
import Script from "next/script";
import { cn } from "@/lib/utils";

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

type Turnstile = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

const ESPERA_MAXIMA_MS = 8000;
const READY_EVENT = "tekly:turnstile-ready";

/** Widget de Cloudflare Turnstile, compartido por los 3 forms de auth que
 * llaman a Supabase (signup, login, forgot-password) -- "Bot and Abuse
 * Protection" en el dashboard de Supabase exige el token por igual en los
 * tres, no solo en signup (confirmado en los logs: `/token` y `/recover`
 * rechazan sin captcha_token exactamente igual que `/signup`). Sin
 * `NEXT_PUBLIC_TURNSTILE_SITE_KEY` no renderiza nada y el form sigue
 * funcionando igual (sin captcha, Supabase lo ignora si el dashboard no lo
 * tiene prendido). El input oculto que mete el script
 * (`cf-turnstile-response`) viaja solo con el resto del FormData porque
 * este componente se monta dentro del `<form>` que lo usa.
 *
 * Render **explícito** a propósito: con el render implícito (`.cf-turnstile`)
 * el script escanea el DOM una sola vez al cargar, así que al pasar de
 * `/login` a `/signup` por `next/link` (navegación cliente, el script ya
 * está cargado) el widget nuevo nunca se dibujaba y el form mandaba el token
 * vacío -- "no captcha_token found" en los logs de Auth, nadie podía
 * registrarse. Además el token es de un solo uso: `resetKey` (el `state` de
 * `useFormState`) cambia con cada respuesta de la action y fuerza un token
 * nuevo, para que un reintento después de un error no mande uno ya gastado.
 *
 * Trabaja **sin verse** (`interaction-only`): solo aparece si Cloudflare
 * necesita que la persona haga algo. Como la espera no se ve, un envío que se
 * adelanta al token queda retenido y sale solo cuando llega (o a los
 * `ESPERA_MAXIMA_MS`, y ahí contesta el server). */
export function TurnstileWidget({
  size = "normal",
  className,
  resetKey,
}: {
  size?: "normal" | "compact" | "flexible";
  className?: string;
  resetKey?: unknown;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const [visible, setVisible] = useState(false);
  const [esperando, setEsperando] = useState(false);
  const soltarEnvio = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY) return;
    const render = () => {
      if (!ref.current || !window.turnstile || widgetId.current) return;
      widgetId.current = window.turnstile.render(ref.current, {
        sitekey: TURNSTILE_SITE_KEY,
        size,
        "refresh-expired": "auto",
        appearance: "interaction-only",
        language: "es",
        callback: () => soltarEnvio.current?.(),
        "before-interactive-callback": () => {
          setVisible(true);
          setEsperando(false);
          soltarEnvio.current = null;
        },
      });
    };
    render();
    window.addEventListener(READY_EVENT, render);
    return () => {
      window.removeEventListener(READY_EVENT, render);
      if (widgetId.current && window.turnstile) window.turnstile.remove(widgetId.current);
      widgetId.current = null;
    };
  }, [size]);

  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!TURNSTILE_SITE_KEY || !form || visible) return;
    let tope: ReturnType<typeof setTimeout> | undefined;
    let pasar = false;
    const retener = (e: SubmitEvent) => {
      const token = form.querySelector<HTMLInputElement>("[name=cf-turnstile-response]")?.value;
      if (token || pasar) {
        pasar = false;
        return;
      }
      e.preventDefault();
      e.stopPropagation(); // que React no dispare la action todavía
      if (soltarEnvio.current) return;
      setEsperando(true);
      const soltar = () => {
        clearTimeout(tope);
        soltarEnvio.current = null;
        setEsperando(false);
        pasar = true;
        form.requestSubmit();
      };
      soltarEnvio.current = soltar;
      tope = setTimeout(soltar, ESPERA_MAXIMA_MS);
    };
    form.addEventListener("submit", retener, true);
    return () => {
      clearTimeout(tope);
      soltarEnvio.current = null;
      form.removeEventListener("submit", retener, true);
    };
  }, [visible]);

  const primerRender = useRef(true);
  useEffect(() => {
    if (primerRender.current) {
      primerRender.current = false;
      return;
    }
    if (widgetId.current && window.turnstile) window.turnstile.reset(widgetId.current);
  }, [resetKey]);

  if (!TURNSTILE_SITE_KEY) return null;
  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        onReady={() => {
          window.dispatchEvent(new Event(READY_EVENT));
        }}
      />
      <div ref={ref} className={cn(className, !visible && "!m-0 h-0 overflow-hidden")} />
      {esperando && (
        <p role="status" className="text-center text-xs text-neutral-500">
          Verificando…
        </p>
      )}
    </>
  );
}
