"use server";

import { redirect } from "next/navigation";
import { responderConexion } from "@/lib/auth";

export type ConsentState = { error: string | null };

export async function responderConexionAction(_prev: ConsentState, formData: FormData): Promise<ConsentState> {
  const id = formData.get("authorization_id");
  if (typeof id !== "string" || !id) return { error: "Falta el pedido de conexión." };
  const r = await responderConexion(id, formData.get("respuesta") === "autorizar");
  if ("error" in r) return { error: r.error };
  redirect(r.url);
}
