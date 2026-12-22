---
name: revision-ui
description: Revisión visual del frontend de tekly con capturas (escritorio, tablet y celular; páginas, tablas, modales, desplegables y gráficos) para encontrar errores de UX/UI y corregirlos. Usar cuando se pida «revisión de la UI», «sacar capturas», «revisar el frontend», «ver cómo quedó en el celular», o después de cambiar una pantalla, un modal o un componente compartido.
---

# Revisión visual de tekly

Se revisa **lo que se ve**, no el código. Las capturas salen de `/qa/app/*`: la
app real con datos de ejemplo, sin sesión ni base, solo en desarrollo. El
script bloquea todos los POST: no guarda nada.

Necesita el server de siempre en `localhost:3100` (no levantar otro ni correr
`next build`), Chromium e ImageMagick.

## 1. Elegir el alcance

- **Cambió una pantalla** → solo esa y sus modales.
- **Cambió algo de `components/ui/`, `globals.css` o `lib/format.ts`** → todo.
- **Pidieron revisión integral** → todo.

Los nombres están en `scripts/qa-ui.pantallas.mjs`: `PANTALLAS` (páginas y
pestañas) y `ESCENARIOS` (recorridos: `nav`, `venta`, `compra`,
`inventario-arbol`, `ticket`).

## 2. Capturar

```bash
node scripts/qa-ui.mjs --anchos 1280,390 --solo ventas,cajas --salida .qa-ui/r1
node scripts/qa-ui.mjs --anchos 1280,390 --solo venta,ticket --sin-abrir --salida .qa-ui/r1m
node scripts/qa-ui.mjs --sin-abrir --anchos 1280 --salida .qa-ui/r1a   # todas las páginas
```

- Sin `--sin-abrir` toca además cada botón, menú y fila (tarda bastante más).
- `ventas` trae la página y todas las `ventas-*`; `venta` es el recorrido de
  Nueva venta.
- Todo a la vez pasa de 2 minutos: partirlo por ancho o por sección y correrlo
  en segundo plano. No subir `--paralelo` de 5 (el dev server se ahoga).
- La primera pasada después de editar compila: si algo da timeout, repetir esa
  pantalla antes de llamarlo error.

## 3. Mirar

Juntar varias capturas por imagen y abrirlas con Read:

```bash
scripts/qa-ui-hoja.sh fila   .qa-ui/r1/h/a.png 1100 .qa-ui/r1/ventas@1280.png .qa-ui/r1/cajas@1280.png
scripts/qa-ui-hoja.sh cuadro .qa-ui/r1/h/b.png .qa-ui/r1m/*@1280.png
```

3 páginas de escritorio, 5 de celular o 4 a 6 modales por imagen; con más no se
lee el texto. Después leer `informe.txt`, agrupado por tipo:

| Aviso | Qué hacer |
|---|---|
| `desborde-pagina`, `FALLO`, `consola` | Corregir siempre (o arreglar el recorrido si cambió la pantalla) |
| `texto-cortado`, `casilla-cortada`, `placeholder-cortado`, `texto-se-sale` | Corregir; `cortado-con-title` se acepta en nombres largos |
| `scroll-horizontal` | A 1280 una tabla no debe tenerlo; a 768 se acepta dentro de su card |
| `boton-en-varias-lineas`, `letra-chica`, `toque-chico` | Mirar la captura y decidir |
| `axe` | Corregir nombres faltantes y contraste. Los chips `Delta` y los colores de estado: 700 sobre blanco |

El informe no ve lo más importante. Mirar en cada captura:

- Columnas alineadas, montos en una línea, encabezado encima de su dato.
- Gráficos: misma base y escala, sin «NaN/Infinity», leyenda que coincide,
  nada tapado, sin tarjeta medio vacía.
- Que los números se contradigan entre sí (tarjeta contra tabla o gráfico).
- Estados: sin datos (`-vacio`), plan vencido, rol vendedor (sin costos).
- Modales: footer visible, campos en 3 columnas (1 en celular), nada cortado.
- Textos: español, plurales, «31,7%», «U$ 1.250», «—» si no hay dato.

El criterio de estilo es `CLAUDE.md` («Sistema de diseño»). Lo que ahí figura
como decisión del usuario **no** es un error (tablas centradas, vidrio de los
modales, FabDock medio escondido).

## 4. Corregir

1. Confirmar la causa en el código. Si el mismo error aparece en varias
   pantallas, arreglarlo en el componente compartido.
2. Un error que aparece solo en la galería puede ser de los datos de ejemplo:
   revisar `lib/qa/datos.ts` antes de tocar la app.
3. Volver a capturar **solo** lo tocado, en los mismos anchos, y mirarlo.
4. Cambios de gusto o de producto: no aplicarlos, dejarlos como sugerencia.
5. Al final, en paralelo: `npx tsc --noEmit` y
   `npx vitest run --exclude '.claude/**'`.

## 5. Contar

Para una revisión integral, reescribir `AUDIT.md`. Siempre responder en
español, corto: qué se encontró, qué se corrigió, qué queda como sugerencia y
qué **no** se probó. Si cambió un texto o una pantalla, actualizar
`content/ayuda` y `CLAUDE.md`. No commitear sin que lo pidan.

## Agregar una pantalla o un modal

- Sección nueva: un `case` en `app/qa/app/[seccion]/page.tsx`, sus datos en
  `lib/qa/datos.ts` y una línea en `PANTALLAS`.
- Modal de varios pasos: un recorrido en `ESCENARIOS` (`pasos(p, foto)`).
- Una sección que pide datos al server desde el cliente necesita recibirlos por
  prop en la galería (ver `rows` en `fuente-clientes.tsx`): no hay sesión.
