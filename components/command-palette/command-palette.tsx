"use client";

import { useCategorias } from "@/components/categorias-provider";
import { nombreTipo } from "@/lib/categorias";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Boxes, Loader2, Package, Search, ShoppingCart, Users, Wallet, Wrench, type LucideIcon, Laptop } from "lucide-react";
import type { Rol } from "@/lib/auth/types";
import {
  filterNavItems,
  filterQuickActions,
  quickActionsForRole,
} from "@/lib/command-palette";
import { navForRole } from "@/lib/nav";
import type {
  ResultadoBusqueda,
  ResultadoBusquedaTipo,
} from "@/lib/db/busqueda";
import { buscarGlobalAction } from "@/app/(app)/actions";
import { lockScroll, unlockScroll } from "@/components/ui/dialog";

const DEBOUNCE_MS = 300;
const QUERY_MIN = 2;

/** Orden y presentación de las secciones de datos en vivo -- una sección por
 * tipo de `ResultadoBusqueda` que haya traído la búsqueda, en este orden. */
const TIPOS: {
  tipo: ResultadoBusquedaTipo;
  label: string;
  icon: LucideIcon;
}[] = [
  { tipo: "cliente", label: "Clientes", icon: Users },
  { tipo: "venta", label: "Ventas", icon: ShoppingCart },
  { tipo: "ticket", label: "Reparaciones", icon: Wrench },
  { tipo: "celular", label: "Celulares", icon: Boxes },
  { tipo: "notebook", label: "Notebooks", icon: Laptop },
  { tipo: "otro", label: "Otros productos", icon: Package },
  { tipo: "movimiento_caja", label: "Movimientos de caja", icon: Wallet },
];

type Item = {
  key: string;
  icon: LucideIcon;
  titulo: string;
  subtitulo?: string;
  href: string;
  /** Índice en la lista aplanada -- el elevador de teclado recorre esa, no
   * las secciones por separado. */
  index: number;
};

/** Controlada: el botón que la abre vive en `FabDock` (`components/fab-dock.tsx`),
 * junto al de "Reportar un problema". Ctrl/⌘+K sigue andando desde acá. */
export function CommandPalette({
  roles,
  open,
  onOpenChange,
}: {
  roles: Rol[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const categorias = useCategorias();
  const setOpen = onOpenChange;
  const [query, setQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [resultados, setResultados] = useState<ResultadoBusqueda[]>([]);
  const [buscando, startBusquedaTransition] = useTransition();
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const navItems = useMemo(
    () => filterNavItems(navForRole(roles), query),
    [roles, query],
  );
  const actions = useMemo(
    () => filterQuickActions(quickActionsForRole(roles), query),
    [roles, query],
  );

  const porTipo = useMemo(() => {
    const map = new Map<ResultadoBusquedaTipo, ResultadoBusqueda[]>();
    for (const r of resultados) {
      const arr = map.get(r.tipo) ?? [];
      arr.push(r);
      map.set(r.tipo, arr);
    }
    return map;
  }, [resultados]);

  // Reset al reabrir -- mismo criterio que los dialogs con key={...}.
  useEffect(() => {
    if (!open) return;
    setQuery("");
    setHighlightedIndex(0);
    setResultados([]);
  }, [open]);

  // Scroll lock mientras está abierto, sobre el mismo contador global que
  // Dialog -- soporta palette abierta sobre un dialog sin liberar el scroll.
  useEffect(() => {
    if (!open) return;
    lockScroll();
    return () => unlockScroll();
  }, [open]);

  // Debounce de la búsqueda global: dispara `buscarGlobalAction` solo con
  // 2+ caracteres; con menos, los resultados en vivo se limpian y quedan
  // solo los locales (nav + acciones rápidas), sin red. El flag `cancelado`
  // descarta respuestas de queries viejas que llegan tarde.
  useEffect(() => {
    const q = query.trim();
    if (q.length < QUERY_MIN) {
      setResultados([]);
      return;
    }
    let cancelado = false;
    const t = setTimeout(() => {
      startBusquedaTransition(async () => {
        try {
          const res = await buscarGlobalAction(q);
          if (!cancelado) setResultados(res);
        } catch {
          if (!cancelado) setResultados([]);
        }
      });
    }, DEBOUNCE_MS);
    return () => {
      cancelado = true;
      clearTimeout(t);
    };
  }, [query]);

  // Secciones: "Ir a" (nav por rol) + "Acciones rápidas" + una por tipo con
  // resultados en vivo. Cada item lleva su índice en la lista aplanada.
  const secciones: { titulo: string; items: Item[] }[] = [];
  let idx = 0;
  const conIndice = (items: Omit<Item, "index">[]): Item[] =>
    items.map((it) => ({ ...it, index: idx++ }));
  if (navItems.length > 0) {
    secciones.push({
      titulo: "Ir a",
      items: conIndice(
        navItems.map((n) => ({
          key: `nav-${n.href}`,
          icon: n.icon,
          titulo: n.label,
          href: n.href,
        })),
      ),
    });
  }
  if (actions.length > 0) {
    secciones.push({
      titulo: "Acciones rápidas",
      items: conIndice(
        actions.map((a) => ({
          key: `action-${a.id}`,
          icon: a.icon,
          titulo: a.label,
          href: a.href,
        })),
      ),
    });
  }
  for (const { tipo, label: labelBase, icon } of TIPOS) {
    const rs = porTipo.get(tipo);
    if (!rs?.length) continue;
    // Celulares/Notebooks con el nombre de la tienda (plan 030).
    const label = tipo === "celular" || tipo === "notebook" ? nombreTipo(categorias, tipo) : labelBase;
    secciones.push({
      titulo: label,
      items: conIndice(
        rs.map((r) => ({
          key: `${tipo}-${r.id}`,
          icon,
          titulo: r.titulo,
          subtitulo: r.subtitulo,
          href: r.href,
        })),
      ),
    });
  }
  const flat = secciones.flatMap((s) => s.items);

  // El highlight nunca puede quedar más allá de la lista (resultados que
  // vienen/ cambian mientras se navega).
  useEffect(() => {
    setHighlightedIndex((i) => Math.min(i, Math.max(flat.length - 1, 0)));
  }, [flat.length]);

  // Con resultados en vivo la lista supera el alto visible: el item
  // resaltado por teclado tiene que entrar en pantalla.
  useEffect(() => {
    itemRefs.current[highlightedIndex]?.scrollIntoView({ block: "nearest" });
  }, [highlightedIndex]);

  // Atajo Cmd/Ctrl+K siempre disponible; el resto de las teclas solo con
  // el buscador abierto. Es el único keydown a nivel window de la app.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(!open);
        return;
      }
      if (!open) return;
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlightedIndex((i) => Math.min(i + 1, Math.max(flat.length - 1, 0)));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlightedIndex((i) => Math.max(i - 1, 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        const item = flat[highlightedIndex];
        if (item) {
          setOpen(false);
          router.push(item.href);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, flat, highlightedIndex, router]);

  function seleccionar(item: Item) {
    setOpen(false);
    router.push(item.href);
  }

  const mostrandoResultadosVivos = query.trim().length >= QUERY_MIN;

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-50 bg-neutral-900/30"
          onClick={() => setOpen(false)}
        >
          <div
            className="mx-auto mt-[12vh] w-full max-w-lg px-4"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Panel sólido (sin blur ni tinte de color) para que el texto
                siempre tenga contraste fuerte, sin importar el accent de la
                organización -- antes era "vidrio" teñido de accent sobre un
                fondo blurreado y quedaba turbio/ilegible en algunas paletas. */}
            <div className="overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-neutral-200">
              <div className="relative">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setHighlightedIndex(0);
                  }}
                  placeholder="Buscar secciones, acciones, clientes, ventas…"
                  className="h-12 w-full bg-transparent pl-11 pr-11 text-sm text-neutral-900 outline-none placeholder:text-neutral-400"
                />
                {buscando && mostrandoResultadosVivos && (
                  <Loader2 className="absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-neutral-500" />
                )}
              </div>
              <div className="max-h-80 overflow-y-auto border-t border-neutral-100">
                {flat.length === 0 ? (
                  <p className="py-6 text-center text-sm text-neutral-500">
                    Sin resultados
                  </p>
                ) : (
                  secciones.map((seccion) => (
                    <div key={seccion.titulo}>
                      <p className="px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                        {seccion.titulo}
                      </p>
                      {seccion.items.map((item) => {
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.key}
                            ref={(el) => {
                              itemRefs.current[item.index] = el;
                            }}
                            onClick={() => seleccionar(item)}
                            onMouseEnter={() => setHighlightedIndex(item.index)}
                            className={
                              "flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm" +
                              (item.index === highlightedIndex
                                ? " bg-accent-soft"
                                : "")
                            }
                          >
                            <Icon className="h-4 w-4 shrink-0 text-neutral-500" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-medium text-neutral-900">
                                {item.titulo}
                              </span>
                              {item.subtitulo && (
                                <span className="block truncate text-xs text-neutral-500">
                                  {item.subtitulo}
                                </span>
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
