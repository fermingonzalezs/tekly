// Protocolo MCP (JSON-RPC sobre HTTP, sin estado). Puro, con test: no sabe
// nada de Tekly, recibe las herramientas ya armadas.

export const PROTOCOLOS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"] as const;

export type DefinicionMcp = {
  name: string;
  title: string;
  description: string;
  inputSchema: unknown;
  annotations: { readOnlyHint: boolean; destructiveHint?: boolean };
};

export type ServidorMcp = {
  instrucciones: string;
  herramientas: DefinicionMcp[];
  /** Tira un `Error` con un mensaje para el usuario si no se puede. */
  ejecutar: (nombre: string, args: unknown) => Promise<unknown>;
};

type Respuesta = { jsonrpc: "2.0"; id: unknown; result?: unknown; error?: { code: number; message: string } };

export async function procesarMensaje(msg: unknown, srv: ServidorMcp): Promise<Respuesta | null> {
  if (!msg || typeof msg !== "object" || Array.isArray(msg)) {
    return { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Pedido inválido" } };
  }
  const { id, method, params } = msg as {
    id?: unknown;
    method?: unknown;
    params?: { protocolVersion?: string; name?: unknown; arguments?: unknown };
  };
  // Notificación: no lleva respuesta.
  if (id === undefined || id === null) return null;
  const ok = (result: unknown): Respuesta => ({ jsonrpc: "2.0", id, result });
  const falla = (code: number, message: string): Respuesta => ({ jsonrpc: "2.0", id, error: { code, message } });

  switch (method) {
    case "initialize": {
      const pedido = params?.protocolVersion;
      return ok({
        protocolVersion: PROTOCOLOS.find((p) => p === pedido) ?? PROTOCOLOS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "tekly", title: "Tekly", version: "1.0.0" },
        instructions: srv.instrucciones,
      });
    }
    case "ping":
      return ok({});
    case "tools/list":
      return ok({ tools: srv.herramientas });
    case "tools/call": {
      const nombre = params?.name;
      if (typeof nombre !== "string" || !srv.herramientas.some((h) => h.name === nombre)) {
        return falla(-32602, `Herramienta desconocida: ${String(nombre)}`);
      }
      try {
        const resultado = await srv.ejecutar(nombre, params?.arguments ?? {});
        return ok({ content: [{ type: "text", text: JSON.stringify(resultado ?? { ok: true }) }] });
      } catch (e) {
        const texto = e instanceof Error ? e.message : "No se pudo completar la operación.";
        return ok({ content: [{ type: "text", text: `Error: ${texto}` }], isError: true });
      }
    }
    default:
      return falla(-32601, `Método no soportado: ${String(method)}`);
  }
}
