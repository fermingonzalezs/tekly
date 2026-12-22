import { PLANES, type PlanId } from "@/lib/planes";

/** Cupo de "Leer con IA" en Importar datos: una lectura por tipo de carga
 * (celulares, notebooks, clientes) por organización, sin renovación, y largo
 * máximo del texto. Puro, sin Supabase -- lo usan la server action y la UI. */
export const IA_LECTURAS_POR_ENTIDAD = 1;
export const IA_MAX_CARACTERES = 20_000;

export const ENTIDADES_IMPORTACION = ["celulares", "notebooks", "clientes"] as const;
export type EntidadImportacion = (typeof ENTIDADES_IMPORTACION)[number];

/** Organizaciones con `organizations.ia_lecturas_ilimitadas` (lo activa a
 * mano el admin de plataforma) no tienen cupo: `Infinity` (viaja bien por
 * RSC / server actions). */
export function lecturasRestantes(usadas: number, ilimitadas = false): number {
  if (ilimitadas) return Number.POSITIVE_INFINITY;
  return Math.max(0, IA_LECTURAS_POR_ENTIDAD - usadas);
}

/** Texto del cupo que queda, para la UI. */
export function etiquetaLecturasRestantes(restantes: number): string {
  if (!Number.isFinite(restantes)) return "Lecturas sin límite";
  return `${restantes} ${restantes === 1 ? "lectura disponible" : "lecturas disponibles"}`;
}

/** Mensaje de error si el texto no se puede mandar a leer, o null si está ok. */
export function validarTextoIa(texto: string): string | null {
  const largo = texto.trim().length;
  if (largo === 0) return "Pegá el texto que querés importar.";
  if (largo > IA_MAX_CARACTERES) {
    return `El texto es muy largo (${largo.toLocaleString("es-AR")} caracteres). El máximo es ${IA_MAX_CARACTERES.toLocaleString("es-AR")}.`;
  }
  return null;
}

/** Cupo de «Leer con IA» en Nueva compra: por mes y por organización, según
 * el plan. `max`/`restantes` son `Infinity` si la org no tiene límite. */
export type CupoIaCompra = { usadas: number; max: number; restantes: number };

export function cupoIaCompra(plan: PlanId, usadas: number, ilimitadas = false): CupoIaCompra {
  const max = ilimitadas ? Number.POSITIVE_INFINITY : PLANES[plan].lecturasIaMes;
  return { usadas, max, restantes: Math.max(0, max - usadas) };
}

export function etiquetaCupoIaCompra(c: CupoIaCompra): string {
  if (!Number.isFinite(c.max)) return "Lecturas sin límite";
  if (c.restantes === 0) return `Usaste las ${c.max} lecturas de este mes`;
  return `Te quedan ${c.restantes} de ${c.max} lecturas este mes`;
}
