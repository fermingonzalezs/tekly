// El negocio opera en Argentina: el server (UTC en producción) tiene que
// calcular "hoy", "este mes" y cualquier `new Date().getMonth()/getDate()`
// en hora argentina, igual que el navegador del usuario -- si no, después de
// las 21 h el server ya está en "mañana" (o en el mes siguiente) y el
// dashboard, las analíticas y los recibos no coinciden con lo que ve el
// cliente. Node toma el cambio de `process.env.TZ` en caliente.
//
// Esto cubre la aritmética de fechas con `Date` local. El formateo de
// timestamps igual pasa siempre por `lib/format.ts` (`partesAR`,
// `fechaISOAR`, `fmtTime`...), que fija el huso explícitamente y no depende
// de esto.
export function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    process.env.TZ = "America/Argentina/Buenos_Aires";
  }
}
