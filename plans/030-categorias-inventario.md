# 030 — Categorías de inventario editables por tienda

**Status:** PENDIENTE — plan aprobado en conversación (01/12), sin empezar.

**Scope:** cada organización administra sus categorías de inventario desde
Configuración:

1. **Celulares** y **Notebooks** siguen siendo entidades fijas (IMEI,
   variantes, serie, CPU…), pero el **nombre que se muestra** es editable
   («iPhones», «MacBooks»…).
2. Las categorías de **Otros** son libres: cada tienda crea, renombra, ordena
   y desactiva las suyas (iPad, AirPods, **Watch**, Accesorios…).
3. Cada categoría de Otros elige si se muestra **en su propia pestaña** de
   Inventario o **dentro de «Otros»** (con un selector de categoría).
4. Otros suma **condición** (Nuevo / Usado + grado), **batería %** (si la
   categoría lo pide) y **observaciones** por unidad, y **garantía por
   categoría** en el recibo.

**Fuera de alcance:** campos personalizados por categoría (lo que no tiene
campo va en el nombre del producto o en observaciones), nuevas entidades
«tipo celular», categorías de Repuestos, rubros por categoría en el
dashboard (ver Decisión 6), importar Otros por CSV (hoy no existe).

Leer antes: `CLAUDE.md` («RLS — reglas de oro», «Plan y rol también en la
base», «Inventario», «Difusión», «Configuración», «Recibos / PDFs»,
«Gráficos — reglas», «Demo sin cuenta») y este plan entero.

## Estado actual (para ubicarse)

- `otros_items.categoria text` con CHECK fijo
  `('ipad','airpods','tablet','accesorio','otro')`
  (`20260913000000_init_schema.sql`). `OtroCategoria` en `lib/types.ts:91`,
  labels/tonos en `otroCategoria` (`lib/status.ts:291`), listas fijas
  `CATS` (`inventario-client.tsx:119`), `OTRO_CATEGORIAS`
  (`lib/inventario.ts:116`), `CATEGORIAS` (`difusion-client.tsx:33`).
- Pestañas iPad/AirPods hardcodeadas (`CatOtros`/`enCatOtros` en
  `inventario-client.tsx`, 01/12). «MacBooks» hardcodeado en la pestaña, la
  tarjeta, `lib/inventario.ts:236` y `command-palette.tsx:34`.
- Nombres «Celular(es)»/«Notebook(s)» sueltos en: `lib/ventas.ts`
  (`RUBRO_LABEL`), `lib/analiticas.ts:438`, `lib/compras.ts:139`,
  `lib/recuentos.ts:82`, `lib/inventario.ts:235`,
  `ventas-client.tsx` (`origenLabel`), `compras-client.tsx:1102`,
  `recuentos-client.tsx:43/393`, `components/inventario-unidades.tsx:26`,
  `components/agenda/agendar-dialog.tsx:792`, `inventario-client.tsx`
  (pestañas, tarjetas, `entity:`).
- Usos de la categoría de Otros: Inventario (tabla, chips, alta/edición
  `OtroDialog` ~3752, `IngresoDialog` ~4149, gráficos
  `unidadesPorCategoria`/`valorPorCategoria`), Compras (`ItemCompraStock`
  nuevo otro, `lib/compras.ts:131`), Difusión (`DifusionReglaOtro.categoria`
  en `listas_difusion.secciones` jsonb, `lib/difusion.ts:62`),
  `lib/db/inventario.ts` (604, 709).
- `OtroUnidad = { serial, color?, costoUsd, estado? }` (jsonb `unidades`);
  `OtroItem` no tiene condición ni garantía. La garantía de un ítem de Otros
  sale «—» en el recibo (`garantiaContenido`, `ventas-client.tsx`).
- `RUBRO_LABEL.otro = "Accesorios"` (ya no describe bien a iPad/Watch).
- El resumen mensual congela labels (`porRubro` con `label`): un renombre no
  cambia resúmenes ya guardados. OK, no requiere nada.

## Decisiones (no re-decidir)

1. **Una tabla `categorias_inventario`** con `tipo in ('celular','notebook','otro')`.
   Exactamente **una fila `celular` y una `notebook` por organización**
   (índice único parcial), que solo admiten renombrar. Las de tipo `otro`
   son libres.
2. **Sin descripción.** Campos por categoría que sí cambian comportamiento:
   `nombre`, `orden`, `en_pestana` (pestaña propia vs. dentro de «Otros»),
   `activa`, y solo para `otro`: `vende_por` (`unidad` con serie |
   `cantidad`, default del alta), `pide_bateria`, `garantia` (texto,
   default `''` = usa `negocio.garantiaTexto`).
3. **Celulares y Notebooks siempre tienen su pestaña** (`en_pestana` fijo
   en `true`, no editable). Repuestos no es categoría (queda igual).
4. **Productos de Otros apuntan por id**: `otros_items.categoria_id uuid`
   FK `on delete restrict`. Renombrar no rompe nada. Una categoría con
   productos **no se borra, se desactiva** (sale de los selectores de alta,
   sus productos siguen visibles).
5. **Defaults al crear la organización** (trigger `after insert on
   organizations`, `security definer`): Celulares, Notebooks, y en Otros:
   iPad, AirPods, **Watch** (las tres con `en_pestana = true`), Tablet,
   Accesorios, Otro. Las orgs existentes reciben lo mismo en la migración.
   Nombres genéricos (es multi-tenant): el admin renombra a «iPhones» /
   «MacBooks». **Avisar al usuario** que la tienda del reporte tiene que
   renombrar Notebooks → MacBooks (hoy lo ve hardcodeado).
6. **Rubros**: `celular`/`notebook` toman el nombre de la categoría;
   `otro` pasa a llamarse **«Otros productos»** (todas las categorías de
   Otros en un solo rubro); `libre` → «Ítems libres». El detalle por
   categoría de Otros va solo en Analíticas → Inventario (gráfico existente).
7. **Campos nuevos de Otros**: `otros_items.condicion text` (productos por
   cantidad: un valor por producto); en cada `OtroUnidad` (jsonb, sin
   migración): `condicion?`, `bateria?` (solo si la categoría la pide; no en
   `NUEVO`), `notas?`. Condición = `CONDICIONES_CELULAR` (misma lista).
8. **Difusión no se migra en SQL**: `DifusionReglaOtro.categoria` acepta el
   id nuevo **o** la clave vieja (`'ipad'`…); `resolverCategoria` la
   resuelve contra las categorías de la org (por id, si no por `clave`). Las
   listas que se vuelvan a guardar quedan con el id.
9. **Los nombres llegan al cliente por contexto**: `CategoriasProvider`
   montado en `app/(app)/layout.tsx` (fetch en server) + `useCategorias()`;
   la demo monta el provider con `CATEGORIAS_DEFAULT`. Lo que se calcula en
   el server (dashboard, analíticas, resumen mensual) recibe los labels por
   parámetro.

## Pasos

### 1. Base (`supabase/migrations/20261202100000_categorias_inventario.sql`)

- Tabla `categorias_inventario`:
  `id uuid pk default gen_random_uuid()`,
  `organization_id uuid not null references organizations on delete cascade default current_user_org_id()`,
  `tipo text not null check (tipo in ('celular','notebook','otro'))`,
  `clave text` (solo las sembradas: `celular`, `notebook`, `ipad`,
  `airpods`, `watch`, `tablet`, `accesorio`, `otro`; sirve para migrar y
  para Difusión vieja),
  `nombre text not null check (char_length(btrim(nombre)) between 1 and 40)`,
  `orden int not null default 0`, `en_pestana boolean not null default false`,
  `activa boolean not null default true`,
  `vende_por text not null default 'unidad' check (vende_por in ('unidad','cantidad'))`,
  `pide_bateria boolean not null default false`,
  `garantia text not null default ''`, `created_at timestamptz default now()`.
- Índices: único `(organization_id, lower(btrim(nombre)))`; único parcial
  `(organization_id, tipo) where tipo in ('celular','notebook')`; único
  `(organization_id, clave) where clave is not null`.
- RLS + **grants** a `authenticated`/`service_role` + las 4 policies
  (`organization_id = current_user_org_id()`; escritura con
  `org_puede_escribir()` y `current_user_rol() = 'admin'`; `delete` además
  `tipo = 'otro'`). Check: celular/notebook con `en_pestana = true`.
- Función `sembrar_categorias(org uuid)` (`security definer`, idempotente
  con `on conflict do nothing`) + trigger `after insert on organizations`.
  Llamarla para todas las orgs existentes.
- `otros_items`: `add column categoria_id uuid references categorias_inventario(id) on delete restrict`,
  `add column condicion text`; backfill `categoria_id` por
  `(organization_id, clave = categoria)`; `alter column categoria_id set not null`;
  **dropear el CHECK** de `categoria` (la columna vieja queda, nullable, un
  deploy más; borrarla en un plan posterior).
- Aplicar con `apply_migration`; `get_advisors` security (solo los WARN
  esperados).

### 2. Lógica pura `lib/categorias.ts` (+ `lib/categorias.test.ts`)

- Tipo `CategoriaInventario` en `lib/types.ts`
  (`{ id, tipo, clave?, nombre, orden, enPestana, activa, vendePor, pideBateria, garantia }`).
- `errorCategoria(borrador, existentes)`: nombre 1–40, único sin
  mayúsculas/espacios, celular/notebook solo renombrables.
- `ordenarCategorias`, `pestanasInventario(categorias)` (celular, notebook,
  otras con `enPestana` activas en orden, luego Repuestos, luego «Otros»),
  `categoriasEnOtros` (las sin pestaña), `nombreTipo(categorias, 'celular' | 'notebook', plural?)`,
  `resolverCategoria(categorias, idOClave)` (Difusión vieja),
  `CATEGORIAS_DEFAULT` (misma lista que el SQL, para la demo y los tests),
  `garantiaDeCategoria(cat, negocio)`.
- `lib/db/categorias.ts` (`server-only`): `listCategorias()`,
  `createCategoria`, `updateCategoria`, `setCategoriaActiva`,
  `reordenarCategorias`, `deleteCategoria` (solo `otro` sin productos; si
  tiene, error «desactivala»).

### 3. Configuración → pestaña «Categorías» (admin)

- `configuracion-client.tsx`: nueva tab (`?tab=categorias`), tabla con
  Celulares/Notebooks arriba (solo «Renombrar») y las de Otros con orden
  (↑/↓), nombre, «Pestaña propia» (sí/no), «Se vende por», «Pide batería»,
  garantía, activa; botón «Nueva categoría» en la barra.
- `CategoriaDialog` (`Dialog formulario`, `GrillaCampos`): nombre;
  para Otros: se vende por (Select), pestaña propia, pide batería
  (checkboxes), garantía (texto corto), «Categoría activa».
- `actions.ts`: `requireRoleEscritura("admin")` + revalidar `/configuracion`,
  `/inventario`, `/ventas`, `/difusion`, `/analiticas`, `/dashboard`.

### 4. Nombres de Celulares / Notebooks en toda la app

- `CategoriasProvider` / `useCategorias()` (`components/categorias-provider.tsx`),
  montado en `app/(app)/layout.tsx` con `listCategorias()`; demo con
  `CATEGORIAS_DEFAULT`.
- Reemplazar los hardcodeos listados en «Estado actual» por
  `nombreTipo(...)`: pestañas y tarjetas de Inventario, `origenLabel` de
  Nueva venta, Compras, Recuentos, command palette, agenda,
  `inventario-unidades`.
- `RUBRO_LABEL` pasa a función `rubroLabel(rubro, categorias)`; actualizar
  `lib/dashboard.ts`, `lib/analiticas*.ts`,
  `components/analiticas/tendencia-rubros.tsx`, `lib/resumen-mensual.ts`
  (los labels se congelan al guardar, como hoy). `otro` → «Otros
  productos», `libre` → «Ítems libres».

### 5. Inventario

- Sacar `CatOtros`/`enCatOtros`/`TabVista` fijos: las pestañas salen de
  `pestanasInventario(categorias)`. Valor de pestaña de una categoría de
  Otros: `cat-<id>`; `?tab=ipad|airpods|watch` sigue andando (por `clave`).
- Pestaña «Otros»: productos cuya categoría no tiene pestaña propia +
  **selector de categoría** en `BarraFiltros` (Todas + cada una de
  `categoriasEnOtros`). Se oculta si no queda ninguna categoría ahí ni
  productos.
- Chips de categoría de la tabla de Otros: nombre de la categoría + punto
  `chartColor(orden)` (no `otroCategoria`).
- Alta/edición de producto (`OtroDialog`), `IngresoDialog` y el alta desde
  Compras (`ItemCompraStock` nuevo otro): Select de categorías **activas**
  de tipo `otro`; al elegirla, `serializado` arranca según `vendePor`;
  sumar **Condición** (Select `CONDICIONES_CELULAR`); por unidad: color,
  condición, batería (solo si `pideBateria` y no `NUEVO`) y observaciones.
  Desde la pestaña de una categoría, «Ingresar» precarga esa categoría
  (`/compras?accion=nueva-compra&categoria=<id>`).
- `unidadesPorCategoria`/`valorPorCategoria` (`lib/inventario.ts`) reciben
  las categorías (nombre por id; colores `chartColor(orden)`; > 5
  categorías → leyenda + etiqueta directa obligatorias).
- `lib/db/inventario.ts`: leer/escribir `categoria_id` y `condicion`;
  validar que la categoría sea de la org, activa y de tipo `otro`.

### 6. Ventas, recibos, Difusión

- Nueva venta: en el buscador, el chip de un producto de Otros muestra el
  nombre de su categoría en vez de «Producto».
- Recibo de garantía: un ítem de Otros usa `garantiaDeCategoria` (antes
  «—»). Comprobante: sin cambios.
- Difusión: el Select de categoría lista las de la org (activas, tipo
  `otro`); `expandirEntrada` usa `resolverCategoria` (id o clave vieja);
  el texto muestra el nombre actual.
- `copyOtro`/texto para publicar: incluir condición y batería si las hay.

### 7. Ayuda y documentación

- `content/ayuda/configuracion/categorias.mdx` (nuevo) + actualizar
  `inventario/guia.mdx`, `inventario/otros.mdx`, `difusion/armar-lista.mdx`.
- `CLAUDE.md`: secciones Inventario, Configuración, Difusión, Recibos y el
  modelo de datos (tabla nueva); quitar la nota de «MacBooks» hardcodeado.
- Fila 030 en `plans/README.md`.

## Verificación

- `npx tsc --noEmit`, `npx vitest run` (tests nuevos: `categorias`,
  `inventario` con categorías dinámicas, `difusion` con clave vieja e id,
  `ventas` rubroLabel).
- SQL: cada org existente tiene 8 categorías; todo `otros_items` con
  `categoria_id`; crear una org de prueba (signup local) y ver que el
  trigger siembra; intentar desde la API REST como vendedor crear/borrar
  categoría → rechazado; borrar Celulares → rechazado.
- Navegador (sesión admin, con una org de prueba): renombrar Celulares →
  «iPhones» y Notebooks → «MacBooks» y ver el cambio en Inventario, Nueva
  venta, Compras, buscador global y rubros del dashboard; crear «Watch» con
  pestaña propia, ingresar uno usado con batería y condición, venderlo y ver
  la garantía de la categoría en el recibo; desactivar una categoría con
  productos (sigue visible, no sale en el alta); pasar iPad a «dentro de
  Otros» y filtrarlo con el selector.
- `/demo/ventas` sigue andando sin sesión (categorías por default).
