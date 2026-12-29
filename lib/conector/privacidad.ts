// Qué no sale nunca por el conector. Puro, con test.

/** Costos, márgenes y ganancias: la app no se los muestra a un vendedor. */
const CLAVE_DE_COSTO = /costo|margen|ganancia/i;
/** Clave de desbloqueo del equipo de un cliente: no sale para nadie. */
const CLAVE_SECRETA = /^claveCodigo$/;

/** Copia sin los datos que ese usuario no puede ver. En los textos (historial
 *  de stock) se sacan las partes que hablan de costos. */
export function limpiarRespuesta(valor: unknown, puedeVerCosto: boolean): unknown {
  if (Array.isArray(valor)) return valor.map((v) => limpiarRespuesta(v, puedeVerCosto));
  if (valor && typeof valor === "object") {
    const salida: Record<string, unknown> = {};
    for (const [clave, v] of Object.entries(valor)) {
      if (v === undefined || CLAVE_SECRETA.test(clave)) continue;
      if (!puedeVerCosto) {
        if (CLAVE_DE_COSTO.test(clave)) continue;
        if (clave === "detalle" && typeof v === "string" && CLAVE_DE_COSTO.test(v)) {
          salida[clave] = "Edición";
          continue;
        }
      }
      salida[clave] = limpiarRespuesta(v, puedeVerCosto);
    }
    return salida;
  }
  return valor;
}

/** ¿El pedido trae costos? Un vendedor tampoco los puede cargar. */
export function pideCostos(valor: unknown): boolean {
  if (Array.isArray(valor)) return valor.some(pideCostos);
  if (valor && typeof valor === "object") {
    return Object.entries(valor).some(
      ([k, v]) => v !== undefined && (CLAVE_DE_COSTO.test(k) || pideCostos(v)),
    );
  }
  return false;
}
