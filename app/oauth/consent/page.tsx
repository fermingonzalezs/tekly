import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getPedidoConexion, requireUser } from "@/lib/auth";
import { etiquetaRoles } from "@/lib/roles";
import { AppPreviewBackdrop } from "@/components/auth/app-preview-backdrop";
import { AuthModal } from "@/components/auth/auth-modal";
import { ConsentForm } from "./consent-form";

export const metadata: Metadata = { title: "Conectar con Tekly" };

/** A dónde vuelve la conexión, para que el usuario reconozca la aplicación. */
function destino(uri: string): string {
  try {
    const u = new URL(uri);
    if (u.hostname === "localhost" || u.hostname === "127.0.0.1") return "una aplicación en esta computadora";
    return u.host || u.protocol;
  } catch {
    return uri;
  }
}

/** Pantalla de «Conectar con Claude»: Supabase Auth manda acá con el pedido. */
export default async function ConsentPage({
  searchParams,
}: {
  searchParams: Promise<{ authorization_id?: string }>;
}) {
  const user = await requireUser();
  if (user.debeCrearContrasena) redirect("/bienvenida");
  const { authorization_id: id } = await searchParams;
  const pedido = id ? await getPedidoConexion(id) : ({ tipo: "error" } as const);
  // Ya lo había autorizado antes: vuelve directo.
  if (pedido.tipo === "listo") redirect(pedido.url);

  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden bg-neutral-50 p-4">
      <AppPreviewBackdrop />
      <div className="absolute inset-0 bg-white/55" />
      <div className="relative">
        {pedido.tipo === "error" ? (
          <AuthModal title="Pedido vencido">
            <p className="text-sm text-neutral-600">
              Este pedido de conexión no existe o venció. Volvé a la aplicación y conectá Tekly de nuevo.
            </p>
          </AuthModal>
        ) : (
          <AuthModal title={`Conectar ${pedido.cliente}`} description={`Vuelve a ${destino(pedido.vuelveA)}`}>
            <div className="space-y-4 text-sm text-neutral-600">
              <p>
                <strong className="font-semibold text-neutral-900">{pedido.cliente}</strong> va a poder ver y cargar
                datos de <strong className="font-semibold text-neutral-900">{user.organizationNombre}</strong> como{" "}
                {user.nombre} ({etiquetaRoles(user.roles).toLowerCase()}), con tus mismos permisos.
              </p>
              <p>
                Conectala solo si la iniciaste vos. Se desconecta cuando quieras en Configuración → Mi cuenta.
              </p>
              <ConsentForm authorizationId={pedido.id} />
            </div>
          </AuthModal>
        )}
      </div>
    </main>
  );
}
