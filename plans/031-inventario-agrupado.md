# 031 — Inventario: vista Agrupada en una sola tabla

**Status:** HECHO en código (fases 1 y 2, 10/12). `tsc` + `vitest` en verde y
verificado visualmente a 1440/1280 px con una ruta `/qa` temporal (los grupos
pliegan, unidades, chips, acciones, sin Costo/Margen para el vendedor). Falta
verificación con sesión real y rol vendedor en la app.

**Maqueta de referencia:** `plans/031-inventario-agrupado-maqueta.html`
(abrirla en el navegador; tiene pestañas Celulares / Notebooks / iPad / Otros
/ Repuestos y se puede expandir). **Es la fuente de verdad visual**: copiar su
estructura, no su CSS (pasarlo a Tailwind y a los primitivos del repo).

**Problema:** hoy la vista Agrupada de Celulares/Notebooks
(`components/inventario/variantes-tabla.tsx`) son **tres tablas anidadas**
(grupo → `VarianteRows` con su propio `<thead>` → `UnidadesSubtabla` /
`NotebooksSubtabla` con otro `<thead>`), cada una con columnas distintas,
cajas con sangría (`Anidada`) y bandas de encabezado repetidas. Es difícil de
leer.

**Scope:**

1. **Fase 1 — Celulares y Notebooks** (reemplaza el render de
   `VariantesTabla`): una sola `<table>` con **un solo encabezado** y las
   mismas columnas para los 3 niveles.
2. **Fase 2 — Otros (incl. pestañas iPad/AirPods/categorías) y Repuestos**:
   sumar la vista Agrupada con el mismo componente de filas, como toggle
   «Agrupado / Lista» al lado del de Celulares. **La vista actual (lista con
   Recuento inline e Ingreso) queda intacta** como «Lista».

**Fuera de alcance:** cambios de datos/migraciones (salvo `created_at` en
selects), Recuento dentro de la vista Agrupada, mobile (las cards mobile
actuales de Inventario no se tocan), Difusión, Ventas.

Leer antes: `CLAUDE.md` («Reglas globales de tablas», «Inventario»,
«Variantes», «Botones», «Errores de UI/accesibilidad»), y el código actual de
`components/inventario/variantes-tabla.tsx` (toda la funcionalidad que tiene
hoy tiene que seguir existiendo).

## Diseño (igual en todas las categorías)

Columnas: **Grupo / variante / unidad** (al principio, `AL_PRINCIPIO`) ·
**Stock** · **Precio** · **Costo** · **Margen** · **Días** · acciones (sin
título, `sr-only`). Costo y Margen solo con `puedeVerCosto` (como hoy).
Un solo `<thead>` (la banda índigo global). Sin `Anidada`, sin tablas dentro
de celdas.

El nivel se lee por **sangría de la primera celda y fondo**:

| Nivel | Fondo | Sangría 1ª celda | Contenido de la 1ª celda |
|---|---|---|---|
| Grupo | blanco, borde superior más marcado | 16px | chevron + nombre (bold, 15px) + «N variantes · M sin stock» (gris 12px, «sin stock» en rojo) |
| Variante / producto / repuesto | `#fcfcfe`, hover `zebra` | ~40px | chevron (solo si tiene unidades) + **SKU primero** (mono, `text-accent`, semibold) o nombre del producto (semibold), y **en el mismo renglón** sus características como chips `Clave valor` |
| Unidad | blanco | ~72px | **todos** sus datos como chips `Clave valor` + nota en itálica entre comillas |

**Chip clave/valor** (componente nuevo, p. ej. `DatoChip` en
`components/inventario/`): `rounded-md bg-neutral-100 px-1.5 py-0.5 text-xs`,
la clave en `text-[10px] uppercase tracking-wider text-neutral-500` y el valor
en `text-neutral-800`; IMEI/serie en `font-mono`. La fila de chips es
`flex flex-wrap items-center gap-1.5` (en pantallas angostas baja de renglón;
a 1440 px entra en una línea).

**Las reglas de tablas centradas** siguen para todas las columnas menos la
primera (excepción ya documentada de «columna de árbol», `COLUMNA_ARBOL` +
`AL_PRINCIPIO`).

### Qué muestra cada nivel

**Grupo** — Stock: unidades disponibles del grupo; Precio: rango
(`U$ 580 – U$ 750`); Costo/Margen: «—» (o costo promedio en gris, opcional);
Días: la unidad más vieja del grupo; acción: renombrar (lápiz, como hoy).

**Variante (celulares)** — chips: Almac., Cond. (`condicionLabel`), Color
(«Cualquiera» si `""`). Stock: disponibles de la variante con
`stockDeVariante` — número en **rojo si 0**, **ámbar si < `stockMinimo`** +
chip «Stock bajo». Precio: el de la variante. Costo/Margen: «—». Días: la
unidad más vieja. Acciones: «+ Unidad» (lo que hoy es `onAgregarUnidad`) y el
menú ⋯ actual (editar, unir, desactivar/reactivar, eliminar — mismos roles).

**Variante (notebooks)** — chips: Mem., Almac., Pantalla, Cond.

**Unidad (celular)** — chips: Color, IMEI (mono), Bat., Almac., Cond. + nota.
Stock: chip de estado (`celularStatus` + `dotClass`, como hoy). Precio en
negrita + «PROPIO» si `precioPropio`. Costo, Margen (verde), Días
(`diasEnStock`, `lib/inventario.ts`). Acciones: `BotonCarrito` (si
`vendible`) + `CopiarTexto(copyCelular)`. Click en la fila → `onAbrirUnidad`.
Unidades ordenadas **por precio, la más cara primero** (`porPrecioDesc`).

**Unidad (notebook)** — chips: Serie (mono), CPU, GPU (si hay), Color, Res.,
Ciclos (si hay), Bat. (solo usadas), Cond. + notas. Resto igual que celular
(`copyNotebook`).

**Fase 2 — Otros serializados** (iPad, AirPods, categorías con
`vende_por = unidad`): 2º nivel = **producto** (`OtroItem`): nombre + chips
(Garantía si tiene). 3º nivel = cada `OtroUnidad` no vendida: Serie (mono),
Cond., Bat. (si hay), Color + notas; estado con su chip; precio = el del
producto; costo = `OtroUnidad.costoUsd`.

**Fase 2 — Otros por cantidad**: sin 3er nivel; la fila del producto muestra
Stock = `cantidad` (rojo/ámbar contra el mínimo si existe), Precio, Costo,
Margen propios, chips Cond./Garantía, y la acción «Ingreso» (el
`IngresoDialog` actual) en vez de «+ Unidad».

**Fase 2 — Repuestos**: grupo = `Repuesto.modelo` (equipo compatible); fila =
repuesto: nombre + chips SKU (mono) y Proveedor; Stock contra `stockMin`
(rojo/ámbar); Precio «—» (no tienen precio de venta); Costo; acción «Ingreso».

**Agrupación en Otros**: en la pestaña «Otros» (mezcla categorías) el grupo es
la **categoría** (`nombreTipo`/categorías de `useCategorias`); en una pestaña
de una sola categoría (iPad, AirPods, `cat-<id>`) **no hay nivel de grupo**:
los productos van arriba de todo (no inventar «familias»).

## Pasos

1. **Datos de Días para notebooks**: sumar `created_at` a las columnas de
   `listNotebooks` y `ingresoEl?: string` a `Notebook` (mismo patrón que
   `Celular.ingresoEl` en `lib/db/inventario.ts`). `diasEnStock` ya acepta
   cualquier `{ingresoEl, estado}`. Otros/Repuestos: Días = «—» (sus unidades
   no tienen fecha; fuera de alcance agregarla).
2. **Lógica pura** (con test, `lib/inventario-agrupado.ts` o dentro de
   `lib/variantes.ts`): resumen de grupo (`stock`, rango de precio, días
   máx., cantidad sin stock) y de variante (días máx.), y el armado de los
   chips por tipo (`chipsVarianteCelular`, `chipsUnidadCelular`,
   `chipsUnidadNotebook`, … → `{clave, valor, mono?}[]`) para que el
   componente solo dibuje.
3. **Fase 1**: reescribir el render de `VariantesTabla` (props públicas
   **iguales**, así `inventario-client.tsx` no cambia) con una sola tabla y
   filas `GrupoFila` / `VarianteFila` / `UnidadFila`. Mantener: grupos
   plegados por defecto y abiertos con búsqueda/filtro, «Ver desactivadas»,
   variantes desactivadas en gris, stock bajo, todas las acciones del menú ⋯,
   renombrar grupo, `aria-expanded` en las filas que se pliegan, foco/teclado
   si ya existía. Borrar `Anidada`, `UnidadesSubtabla`, `NotebooksSubtabla`.
4. Verificar Fase 1 (ver abajo) **antes** de seguir.
5. **Fase 2**: generalizar las filas (o un `TablaAgrupada` genérico que reciba
   niveles ya armados) y montar el toggle «Agrupado / Lista» en Otros (y sus
   pestañas) y Repuestos en `inventario-client.tsx`, por defecto «Agrupado»,
   sin persistir (igual que Celulares). La vista «Lista» = la tabla actual sin
   cambios.
6. `CLAUDE.md`: actualizar «Inventario → Variantes» (vista Agrupada = una sola
   tabla, chips clave/valor) y la fila del índice en `plans/README.md`.
7. `graphify update .`

## Verificación

- `npx tsc --noEmit` y `npx vitest run --exclude ".claude/**"` en verde (las
  copias en `.claude/worktrees/` fallan solas, ignorarlas).
- Con sesión (dev server en `http://localhost:3100`, **no levantar otro**):
  Inventario → Celulares → Agrupado a 1440 px y a 1280 px: un solo
  encabezado, variante con SKU + chips en una línea, unidades con todos sus
  datos, Días con número, orden por precio; abrir/cerrar grupos y variantes;
  ⋯ de una variante; click en una unidad abre `CelularFormDialog`; carrito y
  copiar funcionan. Lo mismo en Notebooks. Fase 2: Otros, iPad y Repuestos en
  Agrupado y en Lista (la Lista y el Recuento siguen como antes).
- Rol vendedor: sin columnas Costo/Margen.
- Sin errores de hidratación en consola.

## Reglas del repo para quien lo ejecute

- Trabajar directo en `main` de `/Users/test/proyectos/tekly` (sin ramas ni
  worktrees). No commitear sin que el usuario lo pida: hay otros cambios sin
  commitear en el árbol (Ventas, Inventario, FabDock…), no tocarlos ni
  revertirlos; nada de `git stash`/`git checkout` sobre archivos.
- `inventario-client.tsx` ya tiene cambios sin commitear de hoy (orden por
  precio y columna Días en la vista Unidades de celulares): conservarlos.
