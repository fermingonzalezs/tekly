import "server-only";
import { cache } from "react";
import { createServerClient } from "@/lib/auth/supabase";
import { requireRoleEscritura } from "@/lib/auth";
import { errorNombreLista, normalizarNombreTienda } from "@/lib/tiendas";
import type { Vendedor } from "@/lib/types";

/** Vendedores de la organización, desactivados incluidos (el filtro de Ventas
 * los sigue ofreciendo; Nueva venta, solo los activos). */
export const listVendedores = cache(async (): Promise<Vendedor[]> => {
  const { data, error } = await createServerClient()
    .from("vendedores")
    .select("id, nombre, profile_id, activo")
    .order("nombre");
  if (error) throw error;
  return data.map((v) => ({
    id: v.id,
    nombre: v.nombre,
    profileId: v.profile_id,
    activo: v.activo,
  }));
});

/** Alta o edición (Configuración → Usuarios y roles, solo admin; la RLS lo
 * exige también). Cambiar el nombre acá no toca el del usuario vinculado. */
export async function guardarVendedor(
  id: string | null,
  datos: { nombre: string; activo: boolean },
): Promise<void> {
  await requireRoleEscritura("admin");
  const err = errorNombreLista(datos.nombre, await listVendedores(), id);
  if (err) throw new Error(err);
  const fila = { nombre: normalizarNombreTienda(datos.nombre), activo: datos.activo };
  const tabla = createServerClient().from("vendedores");
  const { data, error } = await (id
    ? tabla.update(fila).eq("id", id).select("id")
    : tabla.insert(fila).select("id"));
  if (error) throw error;
  if (!data?.length) throw new Error("El vendedor no existe.");
}
