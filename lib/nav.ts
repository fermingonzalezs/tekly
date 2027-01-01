import {
  LayoutDashboard,
  ShoppingCart,
  ShoppingBag,
  Wrench,
  CalendarClock,
  Boxes,
  Users,
  BookUser,
  Megaphone,
  Wallet,
  BarChart3,
  ClipboardCheck,
  Settings,
  Landmark,
  CalendarRange,
  type LucideIcon,
} from "lucide-react";
import type { Rol } from "@/lib/auth/types";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Roles que pueden ver este ítem. Sin esto, todos los roles lo ven --
   * la mayoría de las secciones no tienen restricción todavía, esto es
   * solo el mecanismo de gating, no una política de permisos completa. */
  roles?: Rol[];
};

export const NAV: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/ventas", label: "Ventas", icon: ShoppingCart },
  { href: "/compras", label: "Compras / Ingresos", icon: ShoppingBag, roles: ["admin", "tecnico"] },
  { href: "/reparaciones", label: "Reparaciones", icon: Wrench },
  { href: "/agenda", label: "Agenda", icon: CalendarClock },
  { href: "/inventario", label: "Inventario", icon: Boxes },
  { href: "/recuentos", label: "Recuentos", icon: ClipboardCheck },
  { href: "/clientes", label: "Clientes", icon: Users },
  {
    href: "/cuentas-corrientes",
    label: "Cuentas corrientes",
    icon: BookUser,
    roles: ["admin", "tecnico"],
  },
  { href: "/difusion", label: "Difusión", icon: Megaphone },
  { href: "/cajas", label: "Cajas", icon: Wallet, roles: ["admin", "tecnico"] },
  { href: "/analiticas", label: "Analíticas", icon: BarChart3, roles: ["admin"] },
  { href: "/patrimonio", label: "Patrimonio", icon: Landmark, roles: ["admin"] },
  { href: "/resumenes", label: "Resúmenes", icon: CalendarRange, roles: ["admin"] },
  { href: "/configuracion", label: "Configuración", icon: Settings, roles: ["admin"] },
];

/** Ítems visibles para un usuario con **esos** roles: un ítem restringido
 * aparece si comparte al menos uno (los permisos son la unión, ver
 * `lib/roles.ts`). */
export function navForRole(roles: readonly Rol[]): NavItem[] {
  return NAV.filter(
    (item) => !item.roles || roles.some((r) => item.roles!.includes(r)),
  );
}

/** Categoría de la navbar horizontal (TopNav, md+): agrupa subsecciones
 * relacionadas bajo un solo botón para no listar las 11 secciones sueltas
 * en pantallas medianas. Una categoría con un solo `href` (Dashboard,
 * Reparaciones, Clientes) es un link directo; con más de uno (Ventas,
 * Stock, Finanzas) es un dropdown. El drawer mobile (`MobileNavDrawer`)
 * sigue usando `navForRole` sin agrupar -- ahí entran cómodas las 11 en una
 * lista vertical, agruparlas no hacía falta. */
type NavGroupDef = { label: string; icon: LucideIcon; hrefs: string[] };

const NAV_GROUPS: NavGroupDef[] = [
  { label: "Dashboard", icon: LayoutDashboard, hrefs: ["/dashboard"] },
  { label: "Ventas", icon: ShoppingCart, hrefs: ["/ventas", "/agenda", "/difusion"] },
  { label: "Stock", icon: Boxes, hrefs: ["/inventario", "/compras", "/recuentos"] },
  { label: "Reparaciones", icon: Wrench, hrefs: ["/reparaciones"] },
  { label: "Clientes", icon: Users, hrefs: ["/clientes"] },
  { label: "Finanzas", icon: Wallet, hrefs: ["/cajas", "/analiticas", "/patrimonio", "/resumenes", "/cuentas-corrientes"] },
];

export type NavCategory = {
  key: string;
  label: string;
  icon: LucideIcon;
  /** length 1 => link directo (usar children[0]); length > 1 => dropdown. */
  children: NavItem[];
};

export function navCategoriesForRole(roles: readonly Rol[]): NavCategory[] {
  const visible = navForRole(roles);
  return NAV_GROUPS.map((g) => ({
    key: g.hrefs[0],
    label: g.label,
    icon: g.icon,
    children: g.hrefs
      .map((href) => visible.find((i) => i.href === href))
      .filter((i): i is NavItem => Boolean(i)),
  })).filter((g) => g.children.length > 0);
}

/** ¿Está parado en esa sección (o en una página de adentro)? */
export const enSeccion = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(href + "/");

/** Subsecciones de la categoría donde está parado, para la segunda barra.
 * Vacío si la categoría tiene una sola: no hay a dónde moverse. */
export function subsecciones(categorias: NavCategory[], pathname: string): NavItem[] {
  const c = categorias.find((x) => x.children.some((i) => enSeccion(pathname, i.href)));
  return c && c.children.length > 1 ? c.children : [];
}
