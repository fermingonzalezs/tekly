import { NextResponse } from "next/server";
import { origenDe } from "@/lib/conector/origen";

export const dynamic = "force-dynamic";

/** Le dice a Claude dónde se inicia sesión para usar `/api/mcp` (RFC 9728). */
export function GET(req: Request) {
  return NextResponse.json({
    resource: `${origenDe(req)}/api/mcp`,
    authorization_servers: [`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1`],
    bearer_methods_supported: ["header"],
    resource_name: "Tekly",
  });
}
