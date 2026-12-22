// Capturas de la landing (`public/landing/*.webp`): pantallas reales de la
// galería `/qa/app/*` (datos de ejemplo). Regenerarlas si cambia una pantalla:
//   node scripts/capturas-landing.mjs     (con el dev server en :3100 e ImageMagick)
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BASE = "http://localhost:3100";
const TMP = mkdtempSync(join(tmpdir(), "tekly-landing-"));
const PANTALLAS = {
  dashboard: "dashboard",
  ventas: "ventas?preset=todo",
  inventario: "inventario",
  reparaciones: "reparaciones",
};
mkdirSync("public/landing", { recursive: true });

const exe = ["/usr/bin/chromium", "/usr/bin/google-chrome-stable"].find(existsSync);
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
const ctx = await browser.newContext({
  viewport: { width: 1360, height: 850 }, // 16:10, igual que el marco (`CapturaApp`)
  deviceScaleFactor: 1.5,
  locale: "es-AR",
  timezoneId: "America/Argentina/Buenos_Aires",
  reducedMotion: "reduce",
});
await Promise.all(
  Object.entries(PANTALLAS).map(async ([nombre, url]) => {
    const p = await ctx.newPage();
    await p.goto(`${BASE}/qa/app/${url}`, { waitUntil: "load", timeout: 60_000 });
    await p.addStyleTag({ content: "nextjs-portal{display:none!important}" });
    // Las unidades se ven mejor que los grupos plegados.
    if (nombre === "inventario") await p.getByRole("button", { name: "Unidades", exact: true }).click();
    // El dock flotante queda cortado contra el borde: afuera de la captura.
    await p.evaluate(() => {
      for (const e of document.querySelectorAll("body *")) {
        const r = e.getBoundingClientRect();
        if (getComputedStyle(e).position === "fixed" && r.width < 200 && r.right >= innerWidth - 8) e.style.display = "none";
      }
    });
    await p.waitForTimeout(1500);
    const png = join(TMP, `${nombre}.png`);
    await p.screenshot({ path: png });
    execFileSync("magick", [png, "-quality", "82", `public/landing/${nombre}.webp`]);
  }),
);
await browser.close();
