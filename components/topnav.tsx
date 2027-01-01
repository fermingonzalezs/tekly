"use client";

import { IconButton } from "@/components/ui/button";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, Menu } from "lucide-react";
import { TeklyLogo } from "@/components/brand/tekly-logo";
import { enSeccion, navForRole, navCategoriesForRole, subsecciones } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { useOutsideClick } from "@/components/ui/use-outside-click";
import { NotificationsBell } from "@/components/notifications/bell";
import type { ResolucionReporte } from "@/lib/types";
import { DolarNavbar } from "@/components/dolar-navbar";
import { UserMenu } from "@/components/auth/user-menu";
import { SubNav } from "@/components/sub-nav";
import { MobileNavDrawer } from "@/components/mobile-nav-drawer";
import type { SessionUser } from "@/lib/auth/types";
import { tieneRol } from "@/lib/roles";
import type { NovedadVista } from "@/lib/novedades";

export function TopNav({
  user,
  logoUrl,
  nombre,
  adminPlataforma = false,
  resoluciones = [],
  novedades = [],
}: {
  user: SessionUser;
  /** Respuestas a reportes propios (campanita). */
  resoluciones?: ResolucionReporte[];
  /** Novedades de Tekly para su rol (campanita). */
  novedades?: NovedadVista[];
  /** Email en `PLATFORM_ADMIN_EMAILS`: el menú ofrece el panel `/admin`. */
  adminPlataforma?: boolean;
  /** Logo de la organización (Configuración → Datos del negocio) -- null
   * mientras no haya upload, se muestra el placeholder de siempre. */
  logoUrl?: string | null;
  nombre?: string;
}) {
  // La galería de QA (`/qa/app/ventas`, solo dev) marca la sección como la app.
  const pathname = usePathname().replace(/^\/qa\/app/, "");
  const items = navForRole(user.roles).filter((n) => n.href !== "/configuracion");
  const categories = navCategoriesForRole(user.roles);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [openCategory, setOpenCategory] = useState<string | null>(null);
  const navRef = useOutsideClick<HTMLElement>(() => setOpenCategory(null));

  useEffect(() => setOpenCategory(null), [pathname]);

  return (
    <>
      <header className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b border-neutral-200 bg-white/90 px-5 backdrop-blur">
        <IconButton aria-label="Abrir menú" icon={Menu} variant="ghost" size="lg" onClick={() => setDrawerOpen(true)} className="md:hidden" />

        <Link href="/dashboard" aria-label={`${nombre || "Tekly"}, ir al inicio`} className="flex shrink-0 items-center gap-2">
          {logoUrl ? (
            <img
              src={logoUrl}
              alt={nombre ?? "Logo"}
              className="h-9 w-9 rounded-xl object-contain"
            />
          ) : (
            <TeklyLogo variante="icono-invertido" altura={36} alt="" />
          )}
          <span className="hidden flex-col leading-tight md:flex">
            <span className="font-grotesk text-sm font-semibold uppercase tracking-wide">
              {nombre || "Tekly"}
            </span>
            <span className="text-[10px] font-medium text-neutral-500">by tekly</span>
          </span>
        </Link>

        <nav
          ref={navRef}
          className="hidden min-w-0 flex-1 items-center justify-center gap-1 md:flex"
        >
          {categories.map(({ key, label, icon: Icon, children }) => {
            if (children.length === 1) {
              const { href } = children[0];
              const active = enSeccion(pathname, href);
              return (
                <Link
                  key={key}
                  href={href}
                  className={cn(
                    "flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
                    active
                      ? "border-accent bg-white text-accent"
                      : "border-transparent text-neutral-600 hover:bg-neutral-100",
                  )}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" />
                  <span className="hidden xl:inline">{label}</span>
                </Link>
              );
            }

            const active = children.some((c) => enSeccion(pathname, c.href));
            const open = openCategory === key;
            return (
              <div key={key} className="relative shrink-0">
                <button
                  onClick={() => setOpenCategory(open ? null : key)}
                  aria-label={label}
                  aria-expanded={open}
                  className={cn(
                    "flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
                    active || open
                      ? "border-accent bg-white text-accent"
                      : "border-transparent text-neutral-600 hover:bg-neutral-100",
                  )}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" />
                  <span className="hidden items-center gap-1 xl:flex">
                    {label}
                    <ChevronDown
                      className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")}
                    />
                  </span>
                </button>

                {open && (
                  // El centrado (translate) va en el contenedor y la animación
                  // (scale) en el panel: si comparten elemento, el `transform` de
                  // la animación pisa el `-translate-x-1/2` y el panel se corre.
                  <div className="absolute left-1/2 top-full z-50 mt-2 w-52 -translate-x-1/2">
                  <div className="animate-menu-in origin-top overflow-hidden rounded-xl border border-neutral-200 bg-white py-1 shadow-xl">
                    {children.map((c) => {
                      const childActive = enSeccion(pathname, c.href);
                      return (
                        <Link
                          key={c.href}
                          href={c.href}
                          onClick={() => setOpenCategory(null)}
                          className={cn(
                            "flex items-center gap-2.5 px-4 py-2 text-sm",
                            childActive
                              ? "bg-accent-soft text-accent"
                              : "text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900",
                          )}
                        >
                          <c.icon className="h-4 w-4 shrink-0" />
                          {c.label}
                        </Link>
                      );
                    })}
                  </div>
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-2.5">
          <DolarNavbar />
          <NotificationsBell esAdmin={tieneRol(user, "admin")} resoluciones={resoluciones} novedades={novedades} />
          <UserMenu user={user} adminPlataforma={adminPlataforma} />
        </div>
      </header>

      <SubNav items={subsecciones(categories, pathname)} pathname={pathname} />

      {/* Afuera del <header>: el backdrop-blur del header lo vuelve
          containing block de sus descendientes `fixed`, así que este
          overlay quedaba encajonado en los 64px del header en vez de
          cubrir la pantalla entera. */}
      <MobileNavDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} items={items} />
    </>
  );
}
