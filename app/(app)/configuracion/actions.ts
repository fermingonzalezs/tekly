"use server";

import { revalidatePath } from "next/cache";
import {
  requireEscritura,
  requireRoleEscritura,
  inviteMember,
  setMemberInstagram,
  setMemberNombre,
  setMemberRoles,
  deactivateMember,
  reactivateMember,
  resendInvite,
  deleteMember,
  getHistorialMember,
  setMemberEmail,
  getSession,
  listConexiones,
  desconectar,
  type Conexion,
} from "@/lib/auth";
import type { AuthResult, Rol } from "@/lib/auth/types";
import { getNegocio, updateNegocio, uploadLogo, removeLogo, type Negocio } from "@/lib/db/configuracion";
import { guardarTienda, updatePlantillaTurno } from "@/lib/db/tiendas";
import { guardarVendedor } from "@/lib/db/vendedores";
import type { PlantillaTurno } from "@/lib/types";
import {
  createCategoria,
  deleteCategoria,
  listCategorias,
  reordenarCategorias,
  updateCategoria,
  type DatosCategoria,
} from "@/lib/db/categorias";
import { moverCategoria } from "@/lib/categorias";

export async function inviteMemberAction(
  email: string,
  nombre: string,
  roles: Rol[],
): Promise<AuthResult> {
  const result = await inviteMember({ email, nombre, roles });
  if (!result.error) revalidatePath("/configuracion");
  return result;
}

/** Cambia los roles de un miembro (plan 029). La RPC valida admin, misma org y
 * que no quede la organización sin ningún admin activo. */
export async function setMemberRolesAction(
  targetProfileId: string,
  roles: Rol[],
): Promise<AuthResult> {
  const result = await setMemberRoles(targetProfileId, roles);
  if (!result.error) revalidatePath("/configuracion");
  return result;
}

export async function setMemberEmailAction(
  targetProfileId: string,
  nuevoEmail: string,
): Promise<AuthResult> {
  const result = await setMemberEmail(targetProfileId, nuevoEmail);
  if (!result.error) revalidatePath("/configuracion");
  return result;
}

export async function setMemberNombreAction(
  targetProfileId: string,
  nombre: string,
): Promise<AuthResult> {
  const result = await setMemberNombre(targetProfileId, nombre);
  if (!result.error) {
    revalidatePath("/configuracion");
    revalidatePath("/ventas");
  }
  return result;
}

export async function deactivateMemberAction(targetProfileId: string): Promise<AuthResult> {
  const result = await deactivateMember(targetProfileId);
  if (!result.error) revalidatePath("/configuracion");
  return result;
}

export async function reactivateMemberAction(targetProfileId: string): Promise<AuthResult> {
  const result = await reactivateMember(targetProfileId);
  if (!result.error) revalidatePath("/configuracion");
  return result;
}

export async function resendInviteAction(targetProfileId: string): Promise<AuthResult> {
  return resendInvite(targetProfileId);
}

/** Borrado real: solo si el miembro no tiene historial (lo revalida adentro). */
export async function deleteMemberAction(targetProfileId: string): Promise<AuthResult> {
  const result = await deleteMember(targetProfileId);
  if (!result.error) revalidatePath("/configuracion");
  return result;
}

/** Solo lectura: decide si el dialog ofrece «Eliminar» o «Desactivar». */
export async function getHistorialMemberAction(targetProfileId: string) {
  return getHistorialMember(targetProfileId);
}

export async function updateNegocioAction(data: Negocio): Promise<void> {
  await requireEscritura();
  await updateNegocio(data);
  revalidatePath("/configuracion");
}

/** Vendedores y tiendas (Usuarios y roles): alta, nombre y activar/desactivar. */
export async function guardarVendedorAction(
  id: string | null,
  nombre: string,
  activo: boolean,
): Promise<{ error?: string }> {
  await requireRoleEscritura("admin");
  try {
    await guardarVendedor(id, { nombre, activo });
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo guardar el vendedor." };
  }
  revalidatePath("/configuracion");
  revalidatePath("/ventas");
  return {};
}

export async function guardarTiendaAction(
  id: string | null,
  nombre: string,
  activa: boolean,
): Promise<{ error?: string }> {
  await requireRoleEscritura("admin");
  try {
    await guardarTienda(id, { nombre, activa }, (await getNegocio()).nombre);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo guardar la tienda." };
  }
  for (const p of ["/configuracion", "/ventas", "/reparaciones", "/agenda"]) revalidatePath(p);
  return {};
}

/** Plantilla de «Copiar texto» de los turnos de una tienda (`null` = la
 * principal). Devuelve el error en vez de tirarlo: en producción Next
 * esconde el mensaje de una excepción. */
export async function updatePlantillaTurnoAction(
  tiendaId: string | null,
  plantilla: PlantillaTurno,
): Promise<{ error?: string }> {
  await requireRoleEscritura("admin");
  try {
    await updatePlantillaTurno(tiendaId, plantilla);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo guardar el texto." };
  }
  revalidatePath("/configuracion");
  revalidatePath("/agenda");
  return {};
}

/** Upload del logo (FormData con `file`) -- flujo propio, no va con el
 * form de `updateNegocioAction`. */
export async function uploadLogoAction(formData: FormData): Promise<void> {
  const caller = await requireRoleEscritura("admin");
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    throw new Error("Elegí un archivo de imagen para el logo.");
  }
  await uploadLogo(caller.organizationId, file);
  revalidatePath("/configuracion");
}

export async function removeLogoAction(): Promise<void> {
  const caller = await requireRoleEscritura("admin");
  await removeLogo(caller.organizationId);
  revalidatePath("/configuracion");
}

export async function setMemberInstagramAction(
  targetProfileId: string,
  instagram: string,
): Promise<AuthResult> {
  const result = await setMemberInstagram(targetProfileId, instagram);
  if (!result.error) revalidatePath("/configuracion");
  return result;
}

// ── Categorías de inventario (plan 030) ─────────────────────────────

/** Todo lo que muestra el nombre de una categoría (pestañas, ventas, rubros…). */
function revalidarCategorias() {
  for (const p of ["/configuracion", "/inventario", "/ventas", "/compras", "/difusion", "/analiticas", "/dashboard", "/recuentos", "/agenda"]) {
    revalidatePath(p);
  }
  revalidatePath("/", "layout");
}

export async function guardarCategoriaAction(
  id: string | null,
  datos: DatosCategoria,
): Promise<{ error: string | null }> {
  await requireRoleEscritura("admin");
  try {
    if (id) await updateCategoria(id, datos);
    else await createCategoria(datos);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo guardar la categoría." };
  }
  revalidarCategorias();
  return { error: null };
}

export async function moverCategoriaAction(id: string, dir: -1 | 1): Promise<void> {
  await requireRoleEscritura("admin");
  await reordenarCategorias(moverCategoria(await listCategorias(), id, dir));
  revalidarCategorias();
}

export async function borrarCategoriaAction(id: string): Promise<{ error: string | null }> {
  await requireRoleEscritura("admin");
  try {
    await deleteCategoria(id);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo borrar la categoría." };
  }
  revalidarCategorias();
  return { error: null };
}

/** Aplicaciones conectadas (Claude) con el usuario de la sesión. `null` = la
 * conexión por OAuth todavía no está activada en Supabase. */
export async function listConexionesAction(): Promise<Conexion[] | null> {
  if (!(await getSession())) return null;
  return listConexiones();
}

export async function desconectarAction(clienteId: string): Promise<{ error: string | null }> {
  return desconectar(clienteId);
}
