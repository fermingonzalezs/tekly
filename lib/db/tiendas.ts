import "server-only";
import { cache } from "react";
import { createServerClient, createServiceRoleClient } from "@/lib/auth/supabase";
import { requireRoleEscritura } from "@/lib/auth";
import { errorPlantillaTurno, leerPlantillaTurno } from "@/lib/agenda";
import { errorNombreLista, normalizarNombreTienda, resolverTienda } from "@/lib/tiendas";
import type { PlantillaTurno, Tienda, TiendaSeleccion } from "@/lib/types";

/** Tiendas extra de la organización, desactivadas incluidas (la principal no
 * es una fila). */
export const listTiendasTodas = cache(async (): Promise<Tienda[]> => {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("tiendas")
    .select("id, nombre, texto_turno, activa")
    .order("nombre");
  if (error) throw error;
  return data.map((t) => ({
    id: t.id,
    nombre: t.nombre,
    textoTurno: leerPlantillaTurno(t.texto_turno),
    activa: t.activa,
  }));
});

/** Las que se ofrecen al cargar una venta, un ticket o un turno. */
export async function listTiendas(): Promise<Tienda[]> {
  return (await listTiendasTodas()).filter((t) => t.activa);
}

/** Alta o edición de una tienda (Configuración, solo admin). */
export async function guardarTienda(
  id: string | null,
  datos: { nombre: string; activa: boolean },
  nombrePrincipal: string,
): Promise<void> {
  await requireRoleEscritura("admin");
  const err = errorNombreLista(datos.nombre, await listTiendasTodas(), id, nombrePrincipal);
  if (err) throw new Error(err);
  const fila = { nombre: normalizarNombreTienda(datos.nombre), activa: datos.activa };
  const tabla = createServerClient().from("tiendas");
  const { data, error } = await (id
    ? tabla.update(fila).eq("id", id).select("id")
    : tabla.insert(fila).select("id"));
  if (error) throw error;
  if (!data?.length) throw new Error("La tienda no existe.");
}

/** Guarda la plantilla de «Copiar texto» de los turnos de una tienda
 * (Configuración → Agenda, solo admin). `tiendaId = null` = la principal,
 * que vive en `organizations` (sin policy de update: service role filtrado
 * por la organización de la sesión, igual que `updateNegocio`). */
export async function updatePlantillaTurno(
  tiendaId: string | null,
  plantilla: PlantillaTurno,
): Promise<void> {
  const caller = await requireRoleEscritura("admin");
  // Normaliza lo que manda el cliente: nunca se guarda una forma rara.
  const limpia = leerPlantillaTurno(plantilla);
  if (!limpia) throw new Error("Plantilla inválida.");
  const err = errorPlantillaTurno(limpia);
  if (err) throw new Error(err);

  if (tiendaId === null) {
    const { error } = await createServiceRoleClient()
      .from("organizations")
      .update({ texto_turno: limpia })
      .eq("id", caller.organizationId);
    if (error) throw error;
    return;
  }
  const { data, error } = await createServerClient()
    .from("tiendas")
    .update({ texto_turno: limpia })
    .eq("id", tiendaId)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("La tienda no existe.");
}

/** `tienda_id` de la tienda elegida: `null` = la principal. Acepta una
 * desactivada (un turno viejo la conserva al editarlo). */
export async function resolveTiendaId(sel: TiendaSeleccion | undefined): Promise<string | null> {
  if (!sel || sel.tipo === "principal") return null;
  const r = resolverTienda(sel, await listTiendasTodas());
  if (!r.ok) throw new Error(r.error);
  return r.id;
}
