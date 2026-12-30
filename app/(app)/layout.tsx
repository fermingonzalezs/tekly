import { Suspense } from "react";
import { redirect } from "next/navigation";
import { esAdminPlataforma, requireUser } from "@/lib/auth";
import { requiereAceptarTerminos } from "@/lib/legal";
import { getNegocio } from "@/lib/db/configuracion";
import { listResolucionesPropias } from "@/lib/db/reportes";
import { novedadesDeCampanita, novedadesDelCartel, novedadesPara } from "@/lib/novedades";
import { CartelNovedades } from "@/components/novedades/cartel-novedades";
import { TopNav } from "@/components/topnav";
import { Toaster } from "@/components/notifications/toaster";
import { RealtimeProvider } from "@/components/notifications/realtime-provider";
import { FabDock } from "@/components/fab-dock";
import { PlanBanner } from "@/components/plan-banner";
import { VolverAlOnboardingBar } from "@/components/onboarding/volver-al-onboarding";
import { tieneRol } from "@/lib/roles";
import { listCategorias } from "@/lib/db/categorias";
import { CATEGORIAS_DEFAULT } from "@/lib/categorias";
import { CategoriasProvider } from "@/components/categorias-provider";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [user, negocio, resoluciones, categorias] = await Promise.all([
    requireUser(),
    getNegocio(),
    // Respuestas a «Reportar un problema» para la campanita: si falla, la app
    // sigue igual (sin esas notificaciones).
    listResolucionesPropias().catch(() => []),
    // Nombres de Celulares/Notebooks y categorías de Otros (plan 030).
    listCategorias().catch(() => CATEGORIAS_DEFAULT),
  ]);
  // Entró por una invitación y todavía no eligió contraseña: sin esto, el día
  // que se le cierre la sesión no tiene con qué volver a entrar.
  if (user.debeCrearContrasena) redirect("/bienvenida");
  // Invitados y usuarios previos aceptan la versión vigente de Términos y
  // Privacidad al primer ingreso (solo cuando los textos ya no son borrador).
  if (requiereAceptarTerminos(user.terminosVersion)) redirect("/aceptar-terminos");

  const novedades = novedadesPara(user, user.novedades);

  return (
    <RealtimeProvider organizationId={user.organizationId}>
      <CategoriasProvider categorias={categorias}>
      <TopNav
        user={user}
        logoUrl={negocio.logoUrl}
        nombre={negocio.nombre}
        adminPlataforma={esAdminPlataforma(user.email)}
        resoluciones={resoluciones}
        novedades={novedadesDeCampanita(novedades)}
      />
      <PlanBanner suscripcion={user.suscripcion} esAdmin={tieneRol(user, "admin")} />
      <Suspense>
        <VolverAlOnboardingBar />
      </Suspense>
      {children}
      <Toaster esAdmin={tieneRol(user, "admin")} />
      <CartelNovedades novedades={novedadesDelCartel(novedades, user.novedades?.cartelAt ?? null)} />
      <FabDock roles={user.roles} />
      </CategoriasProvider>
    </RealtimeProvider>
  );
}
