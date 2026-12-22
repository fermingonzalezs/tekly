# UX/UI audit: Tekly, sistema completo (2026-12-21)

Reemplaza al informe del 26/09. Se juzgó contra «Sistema de diseño» de
`CLAUDE.md`. **Método**: 44 pantallas y 5 recorridos de modales con datos de
ejemplo (`/qa/app/*`), a 1280, 768 y 390 px, con capturas miradas una por una,
mediciones de cortes y desbordes, consola y `axe-core`. Se repite con la skill
`revision-ui`.

**No se probó**: datos reales con sesión iniciada, guardar de verdad (los POST
están bloqueados), menús y desplegables a 390 px fuera de los recorridos, ni
las páginas públicas (landing, login, registro, ayuda).

## Verdict

La base es consistente y se reconoce como un solo sistema. El problema mayor
estaba en los números: varios gráficos y variaciones comparaban cosas
distintas. Le seguían las tablas, que no entraban a 1280 px. La mayor
oportunidad que queda es la fila vacía de arriba, que ocupa 58 px en cada
pantalla.

## Scores

Después de las correcciones.

| Category | Score | Why |
|---|---|---|
| Visual hierarchy | 4 | Montos y acciones claros; la fila vacía del encabezado resta |
| Typography | 4 | Escala consistente; quedan rótulos de 9 px en un gráfico |
| Color and contrast | 4 | Textos de estado corregidos; quedan casos chicos (P2) |
| Spacing and layout | 4 | Sin desborde de página en los tres anchos |
| Consistency with CLAUDE.md | 4 | Títulos, porcentajes y separadores unificados |
| Components and states | 4 | Vacío, plan vencido y rol vendedor revisados |
| Responsiveness | 4 | Celular bien; a 768 las tablas se desplazan dentro de su card |
| Accessibility | 4 | Campos con nombre; quedan blancos de toque chicos |
| Interaction and feedback | 4 | Modales en pasos, con el motivo cuando no se puede seguir |
| Content and microcopy | 4 | Español, plurales y formatos parejos |
| Performance perception | — | No medido: es el server de desarrollo |

## Findings

### P0 Blocking

Ninguno. El error al abrir «Gráficos» en Clientes era de la galería (sin
sesión), no de la app.

### P1 High (todos corregidos)

- **What**: el Dashboard comparaba el mes en curso contra el mes anterior
  entero. **Where**: `lib/dashboard.ts`. **Why it matters**: a mitad de mes
  siempre parecía que se vendía menos. **Fix**: compara el mismo tramo.
- **What**: Tendencia y Rentabilidad usaban solo las ventas del período
  elegido y mostraban «Infinity» o meses en cero. **Where**:
  `lib/analiticas-resumen.ts`, `tendencia-rubros.tsx`. **Why it matters**:
  dibujaban caídas que no existían. **Fix**: usan toda la historia de la
  ventana y «—» si no hay dato.
- **What**: las barras verticales no compartían base ni escala. **Where**:
  `app/(app)/analiticas/bar-rows.tsx`. **Why it matters**: una barra más alta
  podía valer menos. **Fix**: base y escala únicas.
- **What**: los equipos extraviados contaban como stock en Analíticas.
  **Where**: `lib/analiticas.ts`. **Fix**: se excluyen, como en Inventario.
- **What**: Ventas y otras tablas no entraban a 1280 px. **Where**:
  `ventas-client.tsx`, `inventario-client.tsx`. **Why it matters**: Total y
  Acciones quedaban escondidos. **Fix**: columnas más angostas y montos en una
  línea.
- **What**: a 390 px, la serie de un producto serializado quedaba en una
  casilla de 10 px y los datos de la variante se salían del modal. **Where**:
  `inventario-client.tsx`, `detalle-equipo.tsx`. **Why it matters**: no se
  podía ver lo que se escribía. **Fix**: la serie ocupa toda la fila y los
  datos bajan de renglón.
- **What**: casillas sin nombre para lectores de pantalla. **Where**:
  `components/ui/field.tsx`. **Fix**: `Field` le pasa su label a la casilla.

### P2 Medium

Corregidos: la fecha faltaba en los movimientos de Cajas; títulos en inglés en
Analíticas; porcentajes, plurales y negativos escritos de varias formas; doble
línea en los títulos de los gráficos; textos grises, rojos, verdes y ámbar por
debajo del contraste AA; valores cortados sin forma de leerlos.

Pendientes:

- **What**: el lila `--chart-3` como texto queda en 4,48:1. **Where**: Agenda y
  su tarjeta del Dashboard. **Fix**: usar `--chart-2` cuando es texto.
- **What**: los pedidos del calendario mensual miden 20 px de alto. **Where**:
  `components/agenda/`. **Fix**: 24 px.

- **What**: a 390 px los botones flotantes (carrito y lupa) tapan el final de
  algunos montos. **Where**: `FabDock`, captura de Compras y Clientes. **Fix**:
  esconderlos más en celular; es una decisión tomada, se deja a elección.

### P3 Low

- **What**: `useFormState` está en desuso. **Where**: login, registro,
  bienvenida, contraseña. **Fix**: `useActionState` al pasar a React 19 en
  `package.json`.
- **What**: rótulos «Entra / Sale / Stock» a 9 px. **Where**: Analíticas ·
  Inventario. **Fix**: 10 px.
- **What**: a 390 px las horas del mapa de Agenda quedan muy justas. **Where**:
  `heatmap-actividad.tsx`. **Fix**: mostrar solo la hora («9»).

## Generic-AI tells

Vidrio en los modales y emojis en medios de pago: los dos son decisiones
documentadas. Nada más.

## Quick wins (under 1 hour total)

1. Usar `--chart-2` en los textos lila de Agenda.
2. Subir a 24 px los pedidos del calendario mensual.
3. Pasar a 10 px los rótulos del flujo de inventario.
4. Mostrar solo la hora en el mapa de Agenda en celular.
5. Llevar el «?» al encabezado y sacar la fila vacía (decisión de diseño).

## What is already good

- Las tablas se vuelven tarjetas en el celular en vez de achicarse.
- Los modales de dos pasos dicen qué falta para seguir.
- Una sola paleta en todos los gráficos.
