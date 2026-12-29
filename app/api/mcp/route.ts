import { NextResponse } from "next/server";
import { usuarioDeTokenOAuth } from "@/lib/auth";
import { conUsuarioDeToken } from "@/lib/auth/scope";
import { servidorDeUsuario } from "@/lib/conector";
import { origenDe } from "@/lib/conector/origen";
import { procesarMensaje } from "@/lib/conector/protocolo";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_BYTES = 1_000_000;
const MAX_LOTE = 20;

function sinPermiso(req: Request) {
  const metadata = `${origenDe(req)}/.well-known/oauth-protected-resource/api/mcp`;
  return NextResponse.json(
    { error: "unauthorized" },
    { status: 401, headers: { "WWW-Authenticate": `Bearer resource_metadata="${metadata}"` } },
  );
}

/** Conector para Claude (MCP sobre HTTP, sin estado). Cada pedido trae el token
 *  de OAuth del usuario y corre con SUS permisos: misma RLS y mismas server
 *  actions que la app. */
export async function POST(req: Request) {
  const token = /^Bearer (\S+)$/i.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!token) return sinPermiso(req);
  const sesion = await usuarioDeTokenOAuth(token);
  if (!sesion) return sinPermiso(req);

  const cuerpo = await req.text();
  if (cuerpo.length > MAX_BYTES) return NextResponse.json({ error: "too_large" }, { status: 413 });
  let mensaje: unknown;
  try {
    mensaje = JSON.parse(cuerpo);
  } catch {
    return NextResponse.json(
      { jsonrpc: "2.0", id: null, error: { code: -32700, message: "JSON inválido" } },
      { status: 400 },
    );
  }
  const lote = Array.isArray(mensaje) ? mensaje : [mensaje];
  if (lote.length === 0 || lote.length > MAX_LOTE) {
    return NextResponse.json(
      { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Pedido inválido" } },
      { status: 400 },
    );
  }

  return conUsuarioDeToken(sesion.usuario, async () => {
    let servidor;
    try {
      servidor = await servidorDeUsuario(sesion.clienteOAuth);
    } catch (e) {
      // Usuario sin perfil o dado de baja, o cuenta sin terminar de activar.
      const esRedirect = typeof (e as { digest?: unknown }).digest === "string";
      const message = !esRedirect && e instanceof Error ? e.message : "Tu usuario no tiene acceso a Tekly.";
      return NextResponse.json({ jsonrpc: "2.0", id: null, error: { code: -32000, message } }, { status: 403 });
    }
    const respuestas = [];
    // En orden: dos escrituras del mismo lote no se pisan.
    for (const m of lote) {
      const r = await procesarMensaje(m, servidor);
      if (r) respuestas.push(r);
    }
    if (respuestas.length === 0) return new Response(null, { status: 202 });
    return NextResponse.json(Array.isArray(mensaje) ? respuestas : respuestas[0], {
      headers: { "Cache-Control": "no-store" },
    });
  });
}

/** Sin canal de eventos: el servidor no manda nada por su cuenta. */
export function GET() {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}
