import { ENTIDADES_IMPORTACION, type EntidadImportacion } from "@/lib/ia-lecturas";

/** Si la organización ya tiene filas de cada cosa. */
export type DatosCargados = Record<EntidadImportacion, boolean> & {
  /** Ya registró alguna venta, compra o reparación. */
  opero: boolean;
};

/** Qué se puede importar todavía. «Importar datos» es solo la carga inicial:
 * se ofrece mientras la organización no tiene datos. Es por tipo para poder
 * cargar celulares, notebooks y clientes uno atrás del otro, y se cierra del
 * todo cuando empieza a operar (desde ahí todo entra con «Nueva compra»). */
export function importacionesDisponibles(datos: DatosCargados): EntidadImportacion[] {
  if (datos.opero) return [];
  return ENTIDADES_IMPORTACION.filter((e) => !datos[e]);
}
