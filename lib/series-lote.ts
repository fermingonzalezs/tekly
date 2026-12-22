// Carga de «Varios iguales» en Nueva compra: los datos del equipo se escriben
// una vez y las series (IMEI / N.º de serie) van en una lista, una por
// renglón. Puro, con test.

/** Series ya usadas: en el inventario y en la compra que se está armando. */
export type SeriesOcupadas = { enStock: string[]; enCompra: string[] };

export type RevisionSeries = {
  /** Series que se pueden cargar, sin repetir y en el orden escrito. */
  series: string[];
  problemas: { serie: string; motivo: string }[];
};

const norm = (s: string) => s.trim().toUpperCase();

/** Parte lo pegado o escaneado: una por renglón (acepta coma, punto y coma y
 * tabulación). Un espacio **no** separa: hay series e IMEI con espacios. */
export function leerSeries(texto: string): string[] {
  return texto
    .split(/[\r\n,;\t]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function revisarSeries(texto: string, ocupadas: SeriesOcupadas): RevisionSeries {
  const stock = new Set(ocupadas.enStock.map(norm));
  const compra = new Set(ocupadas.enCompra.map(norm));
  const vistas = new Set<string>();
  const r: RevisionSeries = { series: [], problemas: [] };
  for (const serie of leerSeries(texto)) {
    const n = norm(serie);
    if (vistas.has(n)) r.problemas.push({ serie, motivo: "está repetido en la lista" });
    else if (compra.has(n)) r.problemas.push({ serie, motivo: "ya está en esta compra" });
    else if (stock.has(n)) r.problemas.push({ serie, motivo: "ya está cargado en el inventario" });
    else r.series.push(serie);
    vistas.add(n);
  }
  return r;
}
