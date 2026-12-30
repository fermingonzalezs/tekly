# 035 — Acciones de sección como íconos con cartelito, en toda la app

**Status:** HECHO (30/12).

**Pedido del dueño (textual):** «que se muestre el nombre cuando se hace hover,
en un modal personalizado. recuento e ingresar también» → hecho en Inventario →
«mucho mejor, repliquémoslo para las otras secciones». Antes había dicho: «hay
demasiados botones de filtros y categorías y hacen que no se entienda nada».

**Objetivo:** en escritorio, las acciones de la barra de cada sección son íconos
redondos y su nombre aparece en un cartelito propio al pasar el mouse. En el
celular (< `md`) siguen siendo botones con texto, porque no hay hover.

## Antes de tocar nada

- Leer `CLAUDE.md`. Se trabaja **solo en `main`, en
  `/Users/test/proyectos/tekly`**: sin ramas ni worktrees, aunque la sesión
  arranque en uno. Usar rutas absolutas o `cd` en cada comando.
- **El árbol tiene muchos cambios sin commitear de trabajos anteriores**
  (varios pagos por producto en Ventas, Inventario por unidades, vendidos
  ocultos). Son buenos: **no** correr `git checkout`, `restore`, `reset`,
  `clean` ni `stash`. `git diff` de un archivo mezcla esos cambios con este plan.
- No commitear, pushear ni publicar: solo si el dueño lo pide.
- No tocar los `.DS_Store`.
- No reejecutar reemplazos masivos: las secciones de la tabla ya están hechas.
- Server en `localhost:3100` (`npm run dev`). Si no responde, levantarlo ahí;
  no abrir otro puerto ni correr `next build` con el dev andando.

## Piezas (ya existen, usar estas)

| Pieza | Archivo | Qué hace |
|---|---|---|
| `ConNombre` | `components/ui/con-nombre.tsx` | Cartelito oscuro (portal, `fixed`) con hover de mouse o foco de teclado. `siempre` = no se cierra al hacer click (copiar → «¡Copiado!»). Reemplaza al `title` del navegador; nunca los dos juntos |
| `AccionIcono` | `components/ui/accion-icono.tsx` | `{ icon, nombre, principal?, onClick \| href }`. Desde `md`, ícono redondo + `ConNombre`; debajo, botón con texto a todo el ancho |
| `AccionesSeccion` | mismo archivo | La fila que las contiene. **Va siempre alrededor de `AccionIcono`** si hay más de una o si no está dentro de `BarraFiltros` |

Reglas: **una sola `principal` por barra** (violeta, la última a la derecha); el
resto, contorno. Dos acciones de la misma barra no comparten ícono. El control
solo-ícono lleva `aria-label`.

## Estado por sección

| Sección | Acciones (la principal en negrita) | Estado |
|---|---|---|
| Ventas | **Nueva venta** `Plus` · Imprimir garantía (Ítems vendidos) | hecho, salvo un `title` (paso 1) |
| Compras | Importar datos `Upload` · **Nueva compra** `Plus` | hecho |
| Reparaciones · Tickets | **Nuevo ticket** `Plus` | hecho |
| Reparaciones · Servicios | **Nuevo servicio** `Plus` | hecho |
| Clientes | **Nuevo cliente** `UserPlus` | hecho |
| Cuentas corrientes | **Nuevo movimiento** `Plus` · eliminar movimiento | hecho |
| Cajas (3 pestañas) | Conciliar cajas `ClipboardCheck` (solo Conciliaciones) · Nueva caja `Wallet` · **Nuevo movimiento** `Plus` | hecho |
| Agenda | Nuevo pedido `Package` · **Agendar turno** `Plus` | hecho |
| Difusión | **Nueva lista** `Plus` | hecho |
| Resúmenes | **Generar resumen de un mes** `Plus` | hecho |
| Configuración · Usuarios | **Invitar usuario** `UserPlus` | hecho |
| Inventario | Recuento `ClipboardCheck` · **Ingresar equipo** `Plus` | hecho (pasado a `AccionIcono`) |
| Recuentos | sin acciones | nada que hacer |

Compartidos, también hechos: Gráficos/Tarjetas (`seccion-tabla.tsx`: íconos
`BarChart3`/`LayoutGrid`, activos en violeta claro; texto en el celular), `?` de
ayuda, engranaje de categoría (`tabs.tsx`), menú ⋯ (`menu-acciones.tsx`) y la
píldora flotante (`fab-dock.tsx`).

**Fuera de alcance:** botones de los pies de modales, «Ver cajas/cuentas/
inventario» de Patrimonio, altas dentro de Configuración (vendedores, tiendas,
categorías), filtros, landing y demo (la demo hereda Ventas).

## Paso 1 — Terminar el código

1. `components/servicios-catalogo.tsx` (~línea 53): cambiar el `<Button
   variant="tonal" icon={Plus} className="md:ml-auto">` «Nuevo servicio» por
   `<AccionesSeccion className="md:justify-end"><AccionIcono icon={Plus}
   nombre="Nuevo servicio" principal onClick={() => setEditing(blank)} />
   </AccionesSeccion>`. Agregar el import; `Button` sigue usándose en el dialog
   (verificarlo).
2. `app/(app)/ventas/ventas-client.tsx` ~1814: queda un
   `title="Imprimir garantía"` en la tabla de escritorio de Ítems vendidos.
   Envolver ese `IconButton` en `<ConNombre nombre="Imprimir garantía">` y sacar
   el `title`. No meter el `th`/`td` adentro.
3. Botones solo-ícono con `title` nativo, mismo cambio:
   `inventario-client.tsx` ~2811 («Eliminar celular») y ~3425 («Eliminar
   notebook»), `components/inventario/detalle-equipo.tsx` ~428 («Cambiar
   variante») y `components/ui/input-password.tsx` ~30. En el de contraseña, si
   el botón está posicionado (`absolute`), esas clases pasan al `className` de
   `ConNombre` (así se hizo en `tabs.tsx`). Los `title` que muestran un texto
   cortado o el dato de un gráfico **se quedan**.
4. Imports sin uso que dejó este cambio: `ButtonLink` en `compras-client.tsx` y
   en `inventario-client.tsx`. Los demás avisos de `--noUnusedLocals` son
   anteriores: no tocarlos.
5. Prolijidad: en `fab-dock.tsx` (3 casos), Ventas y Cuentas corrientes el
   `<ConNombre>` quedó pegado al `<IconButton` en la misma línea; indentarlo.
6. Actualizar el comentario de `SeccionTabla`/`BotonBloque` si dice Eye/EyeOff.

## Paso 2 — Revisar en pantalla

`http://localhost:3100/qa/app/<seccion>` (datos de ejemplo, sin sesión):
`ventas`, `ventas?vista=items`, `compras`, `reparaciones` (y su pestaña
Servicios), `clientes`, `cuentas-corrientes`, `cajas` (3 pestañas), `agenda`,
`difusion`, `resumenes`, `configuracion?tab=usuarios`, `inventario`. A 1280, 768
y 375 px. También `?rol=vendedor` en `ventas` y `compras`.

Qué mirar, porque todavía **no se vio ninguna** con este cambio (Inventario se
vio antes de pasarlo a `AccionIcono`):

- El cartelito aparece, no se corta en el borde derecho y se va al hacer click.
  Abrir y cerrar el modal: no debe quedar colgado.
- Cada acción abre lo mismo que antes («Importar datos» navega).
- Justo en 768 px los íconos entran en la fila de los tabs. `BarraFiltros` y las
  barras de Agenda y Difusión tienen quiebres propios en `sm`: entre 640 y
  767 px el botón va a todo el ancho y no debe pisar a los filtros.
- 375 px: botones con texto, sin íconos sueltos ni acciones repetidas.
- Gráficos/Tarjetas: se ve cuál está prendido y siguen mostrando y ocultando.
  Ojo: `aria-pressed` pasó a significar «visible» (antes, «oculto»).
- El `?` sigue alineado, tanto en `seccion-tabla` como en `topbar` (`ml-auto`).
- Píldora flotante: sigue escondiéndose a la derecha y el contador del carrito
  queda sobre su ícono. El bicho no se ve en el celular.
- Engranaje de Inventario centrado dentro de la píldora del tab.

Opcional: `node scripts/qa-ui.mjs` (skill `revision-ui`). Busca los botones por
nombre accesible, que no cambió.

## Paso 3 — Documentación

- **`CLAUDE.md`**: en «Layout estándar de sección con tabla» (~1176) cambiar
  Eye/EyeOff por los íconos nuevos; en el punto de Filtros y en «Convenciones»
  decir que las acciones van con `AccionIcono`; sumar `AccionIcono`/
  `AccionesSeccion`/`ConNombre` a «Otros primitivos»; en «Botones», que `tonal`
  de toolbar queda para el celular.
- **Ayuda** (`content/ayuda`): los nombres no cambiaron, así que la mayoría de
  los textos sirve. Aclarar «el ícono **+** (en el celular, el botón «…»)» donde
  se indica tocar el botón: `compras/nueva-compra`, `reparaciones/nuevo-ticket`,
  `reparaciones/catalogo-servicios`, `clientes/nuevo-cliente`,
  `cajas/nuevo-movimiento`, `cajas/administrar-cajas`, `cajas/conciliar`,
  `cuentas-corrientes/registrar-pago`, `cuentas-corrientes/cargos-y-pagos`,
  `turnos/agendar-turno`, `turnos/pedidos`, `difusion/armar-lista`,
  `configuracion/usuarios-y-roles`, `primeros-pasos/primera-venta`,
  `primeros-pasos/invitar-equipo`. Usar el ícono real de la tabla (persona,
  billetera, caja…). `ventas/guia.mdx` línea 19 describe Gráficos/Tarjetas.
- **Novedades** (`lib/novedades.ts`): la nº 3 ya tiene 4 puntos. Proponer un
  quinto y **mostrárselo al dueño antes de darlo por bueno**, junto con los
  otros cuatro. Borrador: «Barras más limpias — Las acciones de cada sección
  ahora son íconos: pasá el mouse por encima y te dice qué hace cada uno.»
- `plans/README.md`: actualizar el estado del 035.

## Verificación final

```bash
cd /Users/test/proyectos/tekly && npx tsc --noEmit
```

```bash
cd /Users/test/proyectos/tekly && npx vitest run --exclude '.claude/**'
```

Listo cuando: ningún botón de alta de la tabla muestra texto desde 768 px, todos
lo muestran por debajo, todos tienen cartelito, y ambos comandos dan bien.
`graphify` no está instalado en esta máquina: saltear ese paso de `CLAUDE.md`.

## Al cerrar, contarle al dueño

En español llano: qué secciones cambiaron, qué se miró de verdad en pantalla, el
texto de la novedad para que lo apruebe, y que no está commiteado. También sigue
sin probarse guardar una venta real con varios pagos por producto (trabajo
anterior).
