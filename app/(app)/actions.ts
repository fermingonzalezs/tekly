"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import {
  requestOwnPasswordChange,
  requireUser,
  signOut,
  updateOwnProfile,
  type AuthResult,
} from "@/lib/auth";
import { crearReporteBug, marcarResolucionesVistas } from "@/lib/db/reportes";
import { marcarNovedadesLeidas } from "@/lib/db/novedades";
import {
  buscarGlobal,
  type ResultadoBusqueda,
} from "@/lib/db/busqueda";

export async function signOutAction() {
  await signOut();
  redirect("/login");
}

/** Búsqueda en vivo de la CommandPalette (Cmd+K) -- trae datos reales
 * (clientes, ventas, tickets, celulares, movimientos de caja) de la
 * organización del usuario. No es una mutación (sin revalidatePath), pero sí
 * `requireUser()` primero, mismo criterio que toda action de este archivo. */
export async function buscarGlobalAction(
  query: string,
): Promise<ResultadoBusqueda[]> {
  await requireUser();
  return buscarGlobal(query);
}

export async function updateOwnProfileAction(
  nombre: string,
  alias: string,
  instagram?: string,
): Promise<AuthResult> {
  const result = await updateOwnProfile(nombre, alias, instagram);
  if (!result.error) revalidatePath("/", "layout");
  return result;
}

export type CambiarContrasenaState = {
  error: string | null;
  enviadoA?: string;
};

/** «Cambiar contraseña» de Mi cuenta: manda el mail de confirmación al
 * email de la sesión (ver `requestOwnPasswordChange`). Firma de
 * `useFormState` porque el captcha viaja en el FormData. */
export async function cambiarContrasenaAction(
  _prev: CambiarContrasenaState,
  formData: FormData,
): Promise<CambiarContrasenaState> {
  const captchaToken = formData.get("cf-turnstile-response");
  const { error, email } = await requestOwnPasswordChange(
    typeof captchaToken === "string" ? captchaToken : undefined,
  );
  if (error) return { error };
  return { error: null, enviadoA: email };
}

/** `ruta` sale del header `referer` de la propia request de la action (la
 * página desde la que se mandó el form) -- no de un campo que arme el
 * cliente a mano. */
export async function reportarBugAction(descripcion: string, accion: string) {
  const referer = (await headers()).get("referer");
  const ruta = referer ? new URL(referer).pathname : "desconocida";
  return crearReporteBug(descripcion, ruta, accion);
}

/** La campanita marca como vistas las respuestas a reportes propios al
 * abrirse. Solo toca reportes del usuario de la sesión (lo filtra
 * `marcarResolucionesVistas`). Sin `revalidatePath`: el estado local de la
 * campanita ya refleja el cambio. */
export async function marcarResolucionesVistasAction(ids: string[]): Promise<void> {
  await requireUser();
  await marcarResolucionesVistas(ids.slice(0, 50));
}

/** Leyó las novedades hasta ese número (campanita o cartel de entrada). Sin
 * `revalidatePath`: la pantalla ya refleja el cambio. */
export async function marcarNovedadesLeidasAction(hasta: number, cartel = false): Promise<void> {
  await marcarNovedadesLeidas(hasta, cartel);
}
