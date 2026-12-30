import "server-only";
import { createServiceRoleClient } from "@/lib/auth/supabase";
import { requireUser } from "@/lib/auth";
import { ULTIMA_NOVEDAD } from "@/lib/novedades";

/** Marca como leídas las novedades del usuario de la sesión, hasta `hasta`.
 * `cartel` = las leyó en el cartel de entrada (no vuelve a salir otro por una
 * semana). Service role filtrado por el id de la sesión. */
export async function marcarNovedadesLeidas(hasta: number, cartel: boolean): Promise<void> {
  const user = await requireUser();
  const numero = Math.min(Math.trunc(hasta), ULTIMA_NOVEDAD);
  if (!(numero > 0)) return;
  const supabase = createServiceRoleClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      novedades_vistas: Math.max(numero, user.novedades?.vistas ?? 0),
      ...(cartel ? { novedades_cartel_at: new Date().toISOString() } : {}),
    })
    .eq("id", user.id);
  if (error) throw error;
}
