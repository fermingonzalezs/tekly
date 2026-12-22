import "server-only";
import { hoyISO } from "@/lib/date-presets";
import { createServerClient, createServiceRoleClient } from "@/lib/auth/supabase";
import { ENTIDADES_IMPORTACION, type EntidadImportacion } from "@/lib/ia-lecturas";

/** De dónde viene la lectura: carga inicial (una por tipo) o una compra
 * (cupo mensual por plan). */
export type OrigenLectura = "importar" | "compra";

/** Lecturas de la carga inicial de la organización, por tipo (RLS acota a la
 * org). Las de Nueva compra no cuentan acá. */
export async function lecturasIaUsadas(): Promise<Record<EntidadImportacion, number>> {
  const supabase = createServerClient();
  const { data, error } = await supabase.from("ia_lecturas").select("entidad").eq("origen", "importar");
  if (error) throw error;
  const usadas = Object.fromEntries(ENTIDADES_IMPORTACION.map((e) => [e, 0])) as Record<
    EntidadImportacion,
    number
  >;
  for (const fila of data) usadas[fila.entidad as EntidadImportacion] += 1;
  return usadas;
}

/** Lecturas de Nueva compra hechas en el mes en curso (hora argentina). */
export async function lecturasIaCompraDelMes(): Promise<number> {
  const supabase = createServerClient();
  const { count, error } = await supabase
    .from("ia_lecturas")
    .select("id", { count: "exact", head: true })
    .eq("origen", "compra")
    .gte("created_at", `${hoyISO().slice(0, 7)}-01T00:00:00-03:00`);
  if (error) throw error;
  return count ?? 0;
}

/** Si la organización tiene "Leer con IA" sin cupo
 * (`organizations.ia_lecturas_ilimitadas`, RLS acota a la propia org). */
export async function lecturasIaIlimitadas(): Promise<boolean> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("organizations")
    .select("ia_lecturas_ilimitadas")
    .maybeSingle();
  if (error) throw error;
  return data?.ia_lecturas_ilimitadas === true;
}

/** Filas que devolvió la última lectura de ese tipo, para retomarla. */
export async function ultimaLecturaIa(
  entidad: EntidadImportacion,
  origen: OrigenLectura = "importar",
): Promise<Record<string, string>[] | null> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("ia_lecturas")
    .select("filas_resultado")
    .eq("entidad", entidad)
    .eq("origen", origen)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return (data?.filas_resultado as Record<string, string>[] | undefined) ?? null;
}

/** Solo service role escribe la tabla, con la org explícita. */
export async function registrarLecturaIa(params: {
  organizationId: string;
  usuarioId: string;
  entidad: EntidadImportacion;
  origen?: OrigenLectura;
  filas: Record<string, string>[];
  inputTokens: number;
  outputTokens: number;
}): Promise<void> {
  const service = createServiceRoleClient();
  const { error } = await service.from("ia_lecturas").insert({
    organization_id: params.organizationId,
    usuario_id: params.usuarioId,
    entidad: params.entidad,
    origen: params.origen ?? "importar",
    filas: params.filas.length,
    filas_resultado: params.filas,
    input_tokens: params.inputTokens,
    output_tokens: params.outputTokens,
  });
  if (error) throw error;
}
