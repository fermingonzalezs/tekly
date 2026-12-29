/** Filtros de sección (selects/inputs de búsqueda): pill que hace juego con
 * los botones `outline` (plan 010) -- mismo alto/radio/borde/foco, sin ser un
 * `Button`. */
export const filterPill =
  "truncate rounded-full border-neutral-900/10 text-neutral-900 hover:border-neutral-900/20 focus:border-accent";

/** Separador fino entre los días del encabezado de los calendarios de Agenda,
 * que son grillas de `div`. **No usar en un `th`**: las tablas ya lo dibujan
 * solas (`th + th::before` en `app/globals.css`) y saldría doble. */
export const divisorDias =
  "relative after:absolute after:right-0 after:top-1/2 after:h-4 after:w-px after:-translate-y-1/2 after:bg-white/30 after:content-['']";
