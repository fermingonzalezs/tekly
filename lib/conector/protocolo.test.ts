import { describe, expect, it } from "vitest";
import { procesarMensaje, type ServidorMcp } from "./protocolo";

const srv: ServidorMcp = {
  instrucciones: "hola",
  herramientas: [
    { name: "sumar", title: "Sumar", description: "", inputSchema: {}, annotations: { readOnlyHint: true } },
  ],
  ejecutar: async (_n, args) => {
    const { a, b } = args as { a: number; b: number };
    if (a === undefined) throw new Error("Falta a");
    return { total: a + b };
  },
};
const pedir = (method: string, params?: unknown, id: unknown = 1) =>
  procesarMensaje({ jsonrpc: "2.0", id, method, params }, srv);

describe("procesarMensaje", () => {
  it("negocia la versión: respeta una conocida y ofrece la última si no", async () => {
    const r1 = await pedir("initialize", { protocolVersion: "2025-06-18" });
    expect(r1?.result).toMatchObject({ protocolVersion: "2025-06-18", instructions: "hola" });
    const r2 = await pedir("initialize", { protocolVersion: "1999-01-01" });
    expect(r2?.result).toMatchObject({ protocolVersion: "2025-11-25" });
  });
  it("una notificación no lleva respuesta", async () => {
    expect(await procesarMensaje({ jsonrpc: "2.0", method: "notifications/initialized" }, srv)).toBeNull();
  });
  it("ejecuta una herramienta", async () => {
    const r = await pedir("tools/call", { name: "sumar", arguments: { a: 1, b: 2 } });
    expect(r?.result).toEqual({ content: [{ type: "text", text: '{"total":3}' }] });
  });
  it("un error de la herramienta vuelve como resultado con isError", async () => {
    const r = await pedir("tools/call", { name: "sumar" });
    expect(r?.result).toMatchObject({ isError: true, content: [{ text: "Error: Falta a" }] });
  });
  it("rechaza herramientas y métodos desconocidos, y mensajes inválidos", async () => {
    expect((await pedir("tools/call", { name: "borrar_todo" }))?.error?.code).toBe(-32602);
    expect((await pedir("resources/list"))?.error?.code).toBe(-32601);
    expect((await procesarMensaje("x", srv))?.error?.code).toBe(-32600);
  });
});
