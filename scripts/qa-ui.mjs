// Revisión visual del frontend: recorre la galería `/qa/app/*` (datos de
// ejemplo, solo dev), abre modales/menús/filas y guarda captura + mediciones.
//
//   node scripts/qa-ui.mjs                        todo, a 1280, 768 y 390
//   node scripts/qa-ui.mjs --solo ventas,cajas    solo esas pantallas
//   node scripts/qa-ui.mjs --anchos 390 --sin-abrir   sin tocar botones (rápido)
//   node scripts/qa-ui.mjs --solo venta,ticket        recorridos guionados (ESCENARIOS)
//   node scripts/qa-ui.mjs --salida /tmp/qa
//
// Nunca guarda nada: todos los POST (server actions) se bloquean.
import { chromium } from "playwright";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { ESCENARIOS, PANTALLAS } from "./qa-ui.pantallas.mjs";

const arg = (n, def) => {
  const i = process.argv.indexOf(`--${n}`);
  return i < 0 ? def : (process.argv[i + 1] ?? "");
};
const BASE = arg("base", "http://localhost:3100");
const SALIDA = arg("salida", ".qa-ui");
const SOLO = arg("solo", "").split(",").filter(Boolean);
const ANCHOS = arg("anchos", "1280,768,390").split(",").map(Number);
const ABRIR = !process.argv.includes("--sin-abrir");
const PARALELO = Number(arg("paralelo", "4"));
const ALTO = { 390: 844, 360: 780, 768: 1024 };
const axeSrc = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");

mkdirSync(SALIDA, { recursive: true });
const elegida = (id) => !SOLO.length || SOLO.some((s) => id === s || id.startsWith(`${s}-`));
const informe = [];

const exe = ["/usr/bin/chromium", "/usr/bin/google-chrome-stable"].find(existsSync);
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });

/** Se ejecuta en la página: mide el árbol visible (dentro del diálogo si hay). */
function medir() {
  const out = [];
  const raiz = [...document.querySelectorAll("[role=dialog]")].at(-1) ?? document.body;
  const nombre = (e) =>
    `${e.tagName.toLowerCase()} «${(e.innerText || e.value || e.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 50)}»`;
  const add = (tipo, e, extra = "") => out.push({ tipo, donde: nombre(e), extra });
  const de = document.documentElement;
  if (de.scrollWidth > innerWidth + 1) out.push({ tipo: "desborde-pagina", donde: "html", extra: `${de.scrollWidth}/${innerWidth}` });
  for (const e of raiz.querySelectorAll("*")) {
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height || e.closest("svg") || e.closest(".sr-only")) continue;
    const cs = getComputedStyle(e);
    if (cs.visibility === "hidden" || cs.opacity === "0") continue;
    const hoja = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (hoja && e.scrollWidth > e.clientWidth + 1 && ["hidden", "clip"].includes(cs.overflowX))
      add(e.closest("[title]") ? "cortado-con-title" : "texto-cortado", e, `${e.scrollWidth}/${e.clientWidth}`);
    if (hoja && cs.overflowX === "visible" && e.scrollWidth > e.clientWidth + 2 && cs.display !== "inline")
      add("texto-se-sale", e, `${e.scrollWidth}/${e.clientWidth}`);
    if (e.matches("input,textarea")) {
      if (e.scrollWidth > e.clientWidth + 1 && e.tagName === "INPUT") add("casilla-cortada", e, `${e.scrollWidth}/${e.clientWidth}`);
      if (e.placeholder && !e.value && e.tagName === "INPUT") {
        const c = document.createElement("canvas").getContext("2d");
        c.font = cs.font;
        const libre = e.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        const w = c.measureText(e.placeholder).width;
        if (w > libre + 1) out.push({ tipo: "placeholder-cortado", donde: `«${e.placeholder}»`, extra: `${Math.round(w)}/${Math.round(libre)}` });
      }
    }
    if (e.matches("button,a[href]") && hoja && r.height > 1.9 * parseFloat(cs.lineHeight) + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) - 2 && r.height < 90 && cs.display.includes("flex"))
      add("boton-en-varias-lineas", e, `${Math.round(r.width)}x${Math.round(r.height)}`);
    if (e.matches("button,a[href],select,input:not([type=hidden])") && (r.width < 24 || r.height < 24) && !e.closest("label") && cs.display !== "inline")
      add("toque-chico", e, `${Math.round(r.width)}x${Math.round(r.height)}`);
    if (["auto", "scroll"].includes(cs.overflowX) && e.scrollWidth > e.clientWidth + 1)
      add("scroll-horizontal", e, `${e.scrollWidth}/${e.clientWidth}`);
    if (hoja && parseFloat(cs.fontSize) < 10) add("letra-chica", e, cs.fontSize);
  }
  const vistos = new Set();
  return out.filter((x) => { const k = x.tipo + x.donde; if (vistos.has(k)) return false; vistos.add(k); return true; });
}

async function pagina(ancho) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: ALTO[ancho] ?? 900 }, locale: "es-AR", timezoneId: "America/Argentina/Buenos_Aires", reducedMotion: "reduce" });
  await ctx.route("**/*", (r) => (r.request().method() === "POST" && r.request().url().startsWith(BASE) && !r.request().url().includes("__nextjs") ? r.abort() : r.continue()));
  const p = await ctx.newPage();
  p.setDefaultTimeout(6000);
  p.errores = [];
  p.on("console", (m) => m.type() === "error" && !/ERR_FAILED|Failed to fetch|Failed to load resource/.test(m.text()) && p.errores.push(m.text().slice(0, 400)));
  p.on("pageerror", (e) => !/Failed to fetch/.test(e.message) && p.errores.push(`EXC ${e.message.slice(0, 400)}`));
  return p;
}

async function ir(p, url) {
  await p.goto(`${BASE}/qa/${url}`, { waitUntil: "load", timeout: 90_000 });
  await p.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  await p.waitForTimeout(500);
}

async function guardar(p, id, ancho, { entera = false } = {}) {
  await p.waitForTimeout(350);
  const archivo = `${id}@${ancho}.png`;
  await p.screenshot({ path: `${SALIDA}/${archivo}`, fullPage: entera });
  const medidas = await p.evaluate(medir);
  await p.evaluate(axeSrc);
  const axe = await p.evaluate(async () => {
    const r = await axe.run([...document.querySelectorAll("[role=dialog]")].at(-1) ?? document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] });
    return r.violations.map((v) => ({ id: v.id, impacto: v.impact, n: v.nodes.length, ej: v.nodes.slice(0, 3).map((n) => n.html.slice(0, 160) + " · " + (n.any[0]?.message ?? "").slice(0, 160)) }));
  });
  informe.push({ id, ancho, archivo, medidas, axe, errores: [...new Set(p.errores.splice(0))] });
}

const CAPAS = "[role=dialog],[role=menu],[role=listbox]";
const capas = (p) => p.locator(CAPAS).count();

/** Botones y primeras filas de la pantalla, sin repetir los iguales. */
const candidatos = (p) => p.evaluate(() => {
  const vistos = new Set();
  const sueltos = { fila: 0, b: 0 };
  let n = 0;
  const out = [];
  const main = document.querySelector("main") ?? document.body;
  const els = [...main.querySelectorAll("button"), ...[...main.querySelectorAll("table")].map((t) => t.querySelector("tbody tr")).filter(Boolean)];
  for (const e of els) {
    const r = e.getBoundingClientRect();
    if (!r.width || e.disabled) continue;
    const fila = e.tagName === "TR";
    const t = fila ? `fila ${[...document.querySelectorAll("table")].indexOf(e.closest("table"))}` : (e.getAttribute("aria-label") || e.innerText || "").trim().replace(/\s+/g, " ");
    // Los que solo cambian de fila en fila se prueban una vez.
    const pal = t.replace(/[\d.,#:]+/g, "#").split(" ");
    const clave = pal.slice(0, /^(expandir|contraer|editar|quitar|acciones|agendar|marcar|desmarcar|copiar|vender|imprimir|ver|agregar)$/i.test(pal[0]) ? 1 : 2).join(" ");
    if (!t || vistos.has(clave)) continue;
    vistos.add(clave);
    if (++sueltos[fila ? "fila" : "b"] > 24) continue;
    e.setAttribute("data-qa", String(n));
    out.push({ n: n++, t });
  }
  return out;
});

const slug = (t) => t.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32);

async function recorrer({ id, url }, ancho) {
  const p = await pagina(ancho);
  try {
    await ir(p, url);
    await guardar(p, id, ancho, { entera: true });
    if (ABRIR && ancho !== 768) {
      const lista = await candidatos(p);
      const graficos = p.getByRole("button", { name: "Gráficos", exact: true });
      if (await graficos.count()) {
        await graficos.click();
        await guardar(p, `${id}--graficos`, ancho, { entera: true });
      }
      let limpia = false;
      for (const c of lista) {
        if (/^(gráficos|tarjetas)$/i.test(c.t)) continue;
        // Cada botón arranca de la pantalla limpia (el anterior pudo cambiarla).
        if (!limpia) { await ir(p, url); await candidatos(p); }
        limpia = false;
        try {
          await p.locator(`[data-qa="${c.n}"]`).first().click({ timeout: 1500 });
        } catch { continue; }
        await p.waitForTimeout(250);
        if ((await capas(p)) > 0) {
          await guardar(p, `${id}--${slug(c.t)}`, ancho);
          for (let i = 0; i < 3 && (await capas(p)) > 0; i++) { await p.keyboard.press("Escape"); await p.waitForTimeout(150); }
          limpia = (await capas(p)) === 0 && p.url().endsWith(url);
        }
      }
    }
  } catch (e) {
    informe.push({ id, ancho, fallo: String(e).slice(0, 300) });
  }
  await p.context().close();
}

async function escenario({ id, url, pasos }, ancho) {
  const p = await pagina(ancho);
  try {
    await ir(p, url);
    await pasos(p, (sufijo) => guardar(p, `${id}--${sufijo}`, ancho));
  } catch (e) {
    await p.screenshot({ path: `${SALIDA}/${id}--FALLO@${ancho}.png` }).catch(() => {});
    informe.push({ id, ancho, fallo: String(e).slice(0, 400) });
  }
  await p.context().close();
}

const tareas = ANCHOS.flatMap((a) => [
  ...PANTALLAS.filter((x) => elegida(x.id)).map((x) => () => recorrer(x, a)),
  ...(a !== 768 && (ABRIR || SOLO.length) ? ESCENARIOS.filter((x) => (SOLO.length ? SOLO.includes(x.id) : true)).map((x) => () => escenario(x, a)) : []),
]);
await Promise.all(Array.from({ length: PARALELO }, async () => { while (tareas.length) await tareas.shift()(); }));
await browser.close();

// ── Informe: agrupa lo repetido para que se lea de una ──
informe.sort((a, b) => `${a.id}${a.ancho}`.localeCompare(`${b.id}${b.ancho}`));
writeFileSync(`${SALIDA}/informe.json`, JSON.stringify(informe, null, 1));
const grupos = new Map();
const sumar = (k, d, donde) => { const g = grupos.get(k) ?? { d, en: new Set() }; g.en.add(donde); grupos.set(k, g); };
for (const r of informe) {
  const en = `${r.id}@${r.ancho}`;
  if (r.fallo) sumar(`0 FALLO|${r.fallo}`, "", en);
  for (const e of r.errores ?? []) sumar(`1 consola|${e.slice(0, 220)}`, "", en);
  for (const a of r.axe ?? []) sumar(`2 axe ${a.impacto} ${a.id}|${a.ej[0]}`, `x${a.n}`, en);
  for (const m of r.medidas ?? []) sumar(`3 ${m.tipo}|${m.donde}`, m.extra, en);
}
const lineas = [...grupos].sort(([a], [b]) => a.localeCompare(b)).map(([k, g]) => `${k.slice(2)}  [${g.d}]  (${g.en.size}) ${[...g.en].slice(0, 3).join(", ")}`);
writeFileSync(`${SALIDA}/informe.txt`, lineas.join("\n"));
console.log(`${informe.length} capturas en ${SALIDA} · ${lineas.length} avisos en informe.txt`);
