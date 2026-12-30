/**
 * Helper de URLs de la landing (app/marketing): los CTAs ("Ingresar",
 * "Probar gratis", ...) apuntan al sistema de gestión, que en producción
 * vive en otro dominio (sistema.tekly.tech). Único lugar que conoce el
 * default -- los componentes nunca hardcodean la URL.
 */

// En desarrollo la app corre en el mismo servidor (puerto del repo): sin esto,
// los CTAs de la landing local (Ver demo, Ingresar, Probar gratis) saltaban a
// producción, que puede no tener todavía lo que se está probando.
const PROD_APP_URL = "https://sistema.tekly.tech";
const DEFAULT_APP_URL =
  process.env.NODE_ENV === "production"
    ? PROD_APP_URL
    : "http://localhost:3100";

export function appUrl(path = ""): string {
  const base = process.env.NEXT_PUBLIC_APP_URL || DEFAULT_APP_URL;
  return `${base.replace(/\/$/, "")}${path}`;
}

/** Dirección del conector para Claude. Siempre la de producción, también en
 * desarrollo: Claude se conecta desde internet y no llega a un localhost. */
export function conectorUrl(): string {
  return `${PROD_APP_URL}/api/mcp`;
}

export function loginUrl(): string {
  return appUrl("/login");
}

export function signupUrl(): string {
  return appUrl("/signup");
}

/** Demo sin cuenta (plan 014): arranca en el dashboard de la demo. */
export function demoUrl(): string {
  return appUrl("/demo/dashboard");
}
