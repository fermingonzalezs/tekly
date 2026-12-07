import "server-only";
import { createServerClient, createServiceRoleClient } from "@/lib/auth/supabase";
import { requireRoleEscritura } from "@/lib/auth";
import { errorPlantillaTurno, leerPlantillaTurno } from "@/lib/agenda";
import { resolverTienda } from "@/lib/tiendas";
import type { PlantillaTurno, Tienda, TiendaSeleccion } from "@/lib/types";

/** Tiendas extra activas de la organización (la principal no es una fila). */
export async function listTiendas(): Promise<Tienda[]> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("tiendas")
    .select("id, nombre, texto_turno")
    .eq("activa", true)
    .order("nombre");
  if (error) throw error;
  return data.map((t) => ({ id: t.id, nombre: t.nombre, textoTurno: leerPlantillaTurno(t.texto_turno) }));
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

/** `tienda_id` para una venta nueva: `null` = la principal. Una tienda
 * «nueva» se crea acá (recién al confirmar la venta) o se reusa si ya
 * existía con el mismo nombre. */
export async function resolveTiendaId(
  sel: TiendaSeleccion | undefined,
  nombrePrincipal: string,
): Promise<string | null> {
  const r = resolverTienda(sel, await listTiendas(), nombrePrincipal);
  if (!r.ok) throw new Error(r.error);
  if (r.accion === "principal") return null;
  if (r.accion === "usar") return r.id;
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("tiendas")
    .insert({ nombre: r.nombre })
    .select("id")
    .single();
  if (error) {
    // Carrera: otra venta la creó recién → usar esa.
    if (error.code === "23505") {
      const again = resolverTienda(sel, await listTiendas(), nombrePrincipal);
      if (again.ok && again.accion === "usar") return again.id;
    }
    throw error;
  }
  return data.id;
}
