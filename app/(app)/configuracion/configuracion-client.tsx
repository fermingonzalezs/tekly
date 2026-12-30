"use client";

import { AccionesSeccion, AccionIcono } from "@/components/ui/accion-icono";
import { Button } from "@/components/ui/button";
import { Fragment, useEffect, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useVolverAlOnboarding } from "@/components/onboarding/volver-al-onboarding";
import {
  KeyRound,
  Mail,
  MailCheck,
  RotateCcw,
  Store,
  Trash2,
  UserX,
  UserPlus,
} from "lucide-react";
import { Section } from "@/components/section";
import { Card } from "@/components/ui/card";
import { ChartTitle } from "@/components/ui/chart-title";
import { Tabs } from "@/components/ui/tabs";
import { Dialog } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { fmtNum } from "@/lib/format";
import { Field, GrillaCampos, Input, Select, Textarea } from "@/components/ui/field";
import { dotClass, rolTone, medioPago as medioPagoCfg } from "@/lib/status";
import { cn } from "@/lib/utils";
import {
  cambiarContrasenaAction,
  updateOwnProfileAction,
  type CambiarContrasenaState,
} from "@/app/(app)/actions";
import { useFormState, useFormStatus } from "react-dom";
import { TurnstileWidget } from "@/components/auth/turnstile-widget";
import { instagramUrl, normalizarInstagram } from "@/lib/instagram";
import {
  inviteMemberAction,
  setMemberInstagramAction,
  setMemberNombreAction,
  setMemberRolesAction,
  setMemberEmailAction,
  deactivateMemberAction,
  reactivateMemberAction,
  resendInviteAction,
  deleteMemberAction,
  getHistorialMemberAction,
  updateNegocioAction,
  uploadLogoAction,
  removeLogoAction,
} from "./actions";
import { CategoriasInventario } from "@/components/configuracion/categorias-inventario";
import { PALETAS } from "@/lib/theme-presets";
import type { SessionUser, Rol } from "@/lib/auth/types";
import { ROL_ETIQUETA, mismosRoles, normalizarRoles, tieneRol } from "@/lib/roles";
import type { Miembro, Negocio } from "@/lib/db/configuracion";
import { accionesMiembro, estadoMiembro, type EstadoMiembro } from "@/lib/miembros";
import type { Tienda, Vendedor } from "@/lib/types";
import { ConectarClaude } from "@/components/configuracion/conectar-claude";
import { VendedoresYTiendas } from "@/components/configuracion/vendedores-tiendas";
import { TextoTurnoConfig } from "@/components/configuracion/texto-turno";

type Tab = "usuarios" | "cuenta-negocio" | "claude" | "categorias" | "preferencias" | "recibos" | "agenda";

const ROLES: Rol[] = ["admin", "vendedor", "tecnico"];

/** Tabs válidos para `?tab=`. `negocio` y `cuenta` eran dos pestañas antes de
 * unificarse en `cuenta-negocio`; se siguen aceptando por los links viejos
 * (mails, ayuda, bookmarks). Un valor desconocido cae al default. */
const TABS_VALIDAS: Tab[] = ["usuarios", "cuenta-negocio", "claude", "categorias", "preferencias", "recibos", "agenda"];
const TABS_VIEJAS: Record<string, Tab> = { negocio: "cuenta-negocio", cuenta: "cuenta-negocio" };

function tabDeParam(valor: string | null): Tab | null {
  if (!valor) return null;
  if (valor in TABS_VIEJAS) return TABS_VIEJAS[valor];
  return TABS_VALIDAS.includes(valor as Tab) ? (valor as Tab) : null;
}

export function ConfiguracionClient({
  user,
  miembros,
  negocio,
  tiendas = [],
  vendedores = [],
}: {
  user: SessionUser;
  miembros: Miembro[];
  negocio: Negocio | null;
  /** Tiendas extra, desactivadas incluidas. */
  tiendas?: Tienda[];
  vendedores?: Vendedor[];
}) {
  const esAdmin = tieneRol(user, "admin");
  const searchParams = useSearchParams();
  const tabParam = tabDeParam(searchParams.get("tab"));
  // La URL manda: así un link a `?tab=` (menú del usuario) cambia de pestaña
  // aunque ya estés en Configuración. Un no-admin solo tiene su cuenta y Claude.
  const tab: Tab = esAdmin
    ? (tabParam ?? "usuarios")
    : tabParam === "claude"
      ? "claude"
      : "cuenta-negocio";
  const setTab = (t: Tab) => {
    const params = new URLSearchParams(searchParams);
    params.set("tab", t);
    window.history.replaceState(null, "", `?${params}`);
  };

  const [invitando, setInvitando] = useState(false);
  const [editandoMiembro, setEditandoMiembro] = useState<Miembro | null>(null);

  if (!esAdmin) {
    return (
      <Section title="Mi cuenta">
        <div className="space-y-5">
          <Tabs
            value={tab}
            onChange={setTab}
            options={[
              { value: "cuenta-negocio", label: "Mi cuenta" },
              { value: "claude", label: "Conectar con Claude" },
            ]}
          />
          {tab === "claude" ? <ConectarClaude /> : <MiCuenta user={user} conTitulo={false} />}
        </div>
      </Section>
    );
  }

  return (
    <Section title="Configuración" ayuda="configuracion">
      <div className="space-y-5">
        <Tabs
          value={tab}
          onChange={setTab}
          options={[
            { value: "usuarios", label: "Usuarios y roles" },
            { value: "cuenta-negocio", label: "Cuenta y negocio" },
            { value: "claude", label: "Conectar con Claude" },
            { value: "categorias", label: "Categorías" },
            { value: "preferencias", label: "Preferencias" },
            { value: "recibos", label: "Recibos" },
            { value: "agenda", label: "Agenda" },
          ]}
        />

        {tab === "claude" && <ConectarClaude />}

        {tab === "categorias" && <CategoriasInventario />}

        {tab === "usuarios" && (
          <div className="space-y-3">
            <AccionesSeccion className="md:justify-end">
              <AccionIcono icon={UserPlus} nombre="Invitar usuario" principal onClick={() => setInvitando(true)} />
            </AccionesSeccion>
            <div className="space-y-2 md:hidden">
              {miembros.map((u) => (
                <Card
                  key={u.id}
                  onClick={() => setEditandoMiembro(u)}
                  className="cursor-pointer p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-neutral-900">{u.nombre}</p>
                      <p className="truncate text-xs text-neutral-500">{u.email}</p>
                      <InstagramLink usuario={u.instagram} className="text-xs" />
                    </div>
                    <ChipEstadoMiembro miembro={u} className="shrink-0" />
                  </div>
                  <div className="mt-2.5 border-t border-neutral-100 pt-2.5">
                    <ChipsRoles roles={u.roles} />
                  </div>
                </Card>
              ))}
              {miembros.length === 0 && (
                <p className="rounded-2xl border border-dashed border-neutral-200 px-4 py-10 text-center text-sm text-neutral-500">
                  Sin usuarios todavía.
                </p>
              )}
            </div>

            <Card className="hidden overflow-hidden md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-neutral-100 text-xs text-neutral-500">
                    <th className="px-5 py-3 text-center">Nombre</th>
                    <th className="px-5 py-3 text-center">Email</th>
                    <th className="px-5 py-3 text-center">Instagram</th>
                    <th className="px-5 py-3 text-center">Rol</th>
                    <th className="px-5 py-3 text-center">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {miembros.map((u) => (
                    <tr
                      key={u.id}
                      onClick={() => setEditandoMiembro(u)}
                      className="cursor-pointer border-t border-neutral-100 first:border-t-0 hover:bg-neutral-50"
                    >
                      <td className="px-5 py-2 text-center font-medium">{u.nombre}</td>
                      <td className="px-5 py-2 text-center text-neutral-500">{u.email}</td>
                      <td className="px-5 py-2 text-center">
                        {u.instagram ? <InstagramLink usuario={u.instagram} /> : <span className="text-neutral-500">—</span>}
                      </td>
                      <td className="px-5 py-2 text-center">
                        <ChipsRoles roles={u.roles} />
                      </td>
                      <td className="px-5 py-2 text-center">
                        <ChipEstadoMiembro miembro={u} />
                      </td>
                    </tr>
                  ))}
                  {miembros.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center text-sm text-neutral-500">
                        Sin usuarios todavía.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </Card>

            <VendedoresYTiendas
              vendedores={vendedores}
              tiendas={tiendas}
              nombrePrincipal={negocio?.nombre ?? ""}
              onEditarNegocio={() => setTab("cuenta-negocio")}
            />
          </div>
        )}

        {tab === "cuenta-negocio" && (
          <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
            <MiCuenta user={user} />
            {negocio && <NegocioForm negocio={negocio} />}
          </div>
        )}

        {tab === "preferencias" && negocio && <PreferenciasForm negocio={negocio} />}

        {tab === "recibos" && negocio && <RecibosForm negocio={negocio} />}

        {tab === "agenda" && negocio && (
          <TextoTurnoConfig negocio={negocio} tiendas={tiendas.filter((t) => t.activa !== false)} />
        )}
      </div>

      <InvitarUsuarioDialog open={invitando} onClose={() => setInvitando(false)} />
      <EditarMiembroDialog
        key={`miembro-${editandoMiembro?.id ?? "cerrado"}`}
        miembro={editandoMiembro}
        esUnoMismo={editandoMiembro?.id === user.id}
        onClose={() => setEditandoMiembro(null)}
      />
    </Section>
  );
}

const ESTADO_MIEMBRO: Record<EstadoMiembro, { label: string; dot: string }> = {
  activo: { label: "Activo", dot: dotClass.green },
  pendiente: { label: "Invitación pendiente", dot: dotClass.amber },
  inactivo: { label: "Inactivo", dot: dotClass.gray },
};

/** Estado del usuario: chip gris con el color en el punto (patrón de tablas). */
function ChipEstadoMiembro({ miembro, className }: { miembro: Miembro; className?: string }) {
  const e = ESTADO_MIEMBRO[estadoMiembro(miembro)];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700",
        className,
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", e.dot)} />
      {e.label}
    </span>
  );
}

/** Un chip por rol (plan 029), con el punto de color de `lib/status.ts`. */
function ChipsRoles({ roles }: { roles: Rol[] }) {
  return (
    <span className="inline-flex flex-wrap items-center justify-center gap-1">
      {normalizarRoles(roles).map((r) => (
        <span
          key={r}
          className="inline-flex items-center gap-1.5 rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700"
        >
          <span className={cn("h-1.5 w-1.5 rounded-full", dotClass[rolTone[r]])} />
          {ROL_ETIQUETA[r]}
        </span>
      ))}
    </span>
  );
}

/** Checkboxes de roles. «Admin» absorbe al resto: al tildarlo, Vendedor y
 * Técnico quedan tildados y deshabilitados (se guarda `['admin']`). */
function CampoRoles({
  roles,
  onChange,
}: {
  roles: Rol[];
  onChange: (roles: Rol[]) => void;
}) {
  const admin = roles.includes("admin");

  function alternar(rol: Rol) {
    if (rol === "admin") {
      // Destildar Admin vuelve a un rol de trabajo para no dejar «sin rol».
      onChange(admin ? ["vendedor"] : ["admin"]);
      return;
    }
    if (admin) return;
    const siguiente = new Set(roles);
    if (siguiente.has(rol)) siguiente.delete(rol);
    else siguiente.add(rol);
    onChange(normalizarRoles([...siguiente]));
  }

  return (
    <div className="sm:col-span-3">
      <p className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
        Roles
      </p>
      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
        {ROLES.map((r) => (
          <label key={r} className="flex items-center gap-2 text-sm text-neutral-600">
            <input
              type="checkbox"
              checked={admin || roles.includes(r)}
              disabled={admin && r !== "admin"}
              onChange={() => alternar(r)}
              className="h-4 w-4 rounded border-neutral-300 text-accent disabled:opacity-60"
            />
            {ROL_ETIQUETA[r]}
          </label>
        ))}
      </div>
      <p className="mt-1.5 text-xs text-neutral-500">
        {roles.length === 0
          ? "Elegí al menos un rol."
          : "Admin incluye todos los permisos; un usuario puede ser Vendedor y Técnico a la vez."}
      </p>
    </div>
  );
}

function InvitarUsuarioDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const volverAlOnboarding = useVolverAlOnboarding();
  const [email, setEmail] = useState("");
  const [nombre, setNombre] = useState("");
  // Default Vendedor: la combinación útil más común (plan 029).
  const [roles, setRoles] = useState<Rol[]>(["vendedor"]);
  const [error, setError] = useState<string | null>(null);
  const [enviada, setEnviada] = useState(false);
  const [pending, startTransition] = useTransition();

  function cerrar() {
    setEnviada(false);
    onClose();
  }

  function enviar() {
    setError(null);
    startTransition(async () => {
      const result = await inviteMemberAction(email.trim(), nombre.trim(), roles);
      if (result.error) {
        setError(result.error);
        return;
      }
      setEmail("");
      setNombre("");
      setRoles(["vendedor"]);
      if (await volverAlOnboarding()) return;
      setEnviada(true);
      router.refresh();
    });
  }

  return (
    <Dialog
      open={open}
      onClose={cerrar}
      title="Invitar usuario"
      size="lg"
      formulario
      footer={
        <>
          <Button
            onClick={cerrar}
            variant="outline" fullOnMobile className="sm:ml-auto"
          >
            {enviada ? "Cerrar" : "Cancelar"}
          </Button>
          <Button loading={pending}
            onClick={enviar}
            disabled={pending || !email.trim() || !nombre.trim() || roles.length === 0}
            variant="primary" fullOnMobile
          >
            {pending ? "Invitando…" : "Invitar"}
          </Button>
        </>
      }
    >
      <GrillaCampos>
        <Field label="Nombre">
          <Input value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </Field>
        <Field label="Email" className="sm:col-span-2">
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <CampoRoles roles={roles} onChange={setRoles} />
        {enviada && <p className="text-xs text-emerald-700 sm:col-span-3">Invitación enviada.</p>}
        {error && <p className="text-xs text-red-600 sm:col-span-3">{error}</p>}
      </GrillaCampos>
    </Dialog>
  );
}

function EditarMiembroDialog({
  miembro,
  esUnoMismo,
  onClose,
}: {
  miembro: Miembro | null;
  /** El admin abrió su propia fila -- acá no se edita rol/email ni se
   * elimina (mismo bloqueo que valida `deactivateMember` server-side): el
   * autoservicio de nombre/alias vive en la pestaña "Mi cuenta". */
  esUnoMismo: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [roles, setRoles] = useState<Rol[]>(
    miembro ? normalizarRoles(miembro.roles) : ["vendedor"],
  );
  const [nombre, setNombre] = useState(miembro?.nombre ?? "");
  const [email, setEmail] = useState(miembro?.email ?? "");
  const [instagram, setInstagram] = useState(miembro?.instagram ?? "");
  const igInvalido = errorInstagram(instagram);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  /** Baja abierta: «eliminar» (borrado real) o «desactivar» (con historial). */
  const [confirmBaja, setConfirmBaja] = useState<"eliminar" | "desactivar" | null>(null);
  const [pending, startTransition] = useTransition();
  const [pendingBaja, startBajaTransition] = useTransition();
  const [pendingAccion, startAccionTransition] = useTransition();
  const [historial, setHistorial] = useState<{ tieneHistorial: boolean; resumen: string } | null>(
    null,
  );

  // El historial decide si se ofrece «Eliminar» o «Desactivar»: se consulta
  // al abrir (el dialog se remonta por `key` para cada miembro).
  useEffect(() => {
    if (!miembro || esUnoMismo) return;
    let vigente = true;
    getHistorialMemberAction(miembro.id).then((r) => {
      if (!vigente) return;
      if (r.error) setError(r.error);
      else setHistorial({ tieneHistorial: r.tieneHistorial, resumen: r.resumen });
    });
    return () => {
      vigente = false;
    };
  }, [miembro, esUnoMismo]);

  const acciones = miembro
    ? accionesMiembro({
        activo: miembro.activo,
        pendiente: miembro.pendiente,
        tieneHistorial: historial?.tieneHistorial,
        esUnoMismo,
      })
    : null;

  function reactivar() {
    if (!miembro) return;
    setError(null);
    setAviso(null);
    startAccionTransition(async () => {
      const result = await reactivateMemberAction(miembro.id);
      if (result.error) {
        setError(result.error);
        return;
      }
      router.refresh();
      onClose();
    });
  }

  function reenviarInvitacion() {
    if (!miembro) return;
    setError(null);
    setAviso(null);
    startAccionTransition(async () => {
      const result = await resendInviteAction(miembro.id);
      if (result.error) setError(result.error);
      else setAviso(`Invitación reenviada a ${miembro.email}.`);
    });
  }

  function guardar() {
    if (!miembro) return;
    setError(null);
    startTransition(async () => {
      if (!mismosRoles(roles, miembro.roles)) {
        const result = await setMemberRolesAction(miembro.id, roles);
        if (result.error) {
          // «La organización necesita al menos un admin activo», etc.
          setError(result.error);
          return;
        }
      }
      if (nombre.trim() !== miembro.nombre) {
        const result = await setMemberNombreAction(miembro.id, nombre);
        if (result.error) {
          setError(result.error);
          return;
        }
      }
      const emailLimpio = email.trim();
      if (emailLimpio && emailLimpio !== miembro.email) {
        const result = await setMemberEmailAction(miembro.id, emailLimpio);
        if (result.error) {
          setError(result.error);
          return;
        }
      }
      if (instagram.trim() !== (miembro.instagram ?? "")) {
        const result = await setMemberInstagramAction(miembro.id, instagram);
        if (result.error) {
          setError(result.error);
          return;
        }
      }
      router.refresh();
      onClose();
    });
  }

  function confirmarBaja() {
    if (!miembro || !confirmBaja) return;
    const modo = confirmBaja;
    startBajaTransition(async () => {
      const result =
        modo === "eliminar"
          ? await deleteMemberAction(miembro.id)
          : await deactivateMemberAction(miembro.id);
      setConfirmBaja(null);
      if (result.error) {
        setError(result.error);
        return;
      }
      router.refresh();
      onClose();
    });
  }

  return (
    <Fragment>
      <Dialog
        open={!!miembro}
        onClose={onClose}
        title={miembro ? `Editar usuario · ${miembro.nombre}` : ""}
        size="lg"
        formulario
        footer={
          esUnoMismo ? (
            <Button
              onClick={onClose}
              variant="outline" fullOnMobile className="sm:ml-auto"
            >
              Cerrar
            </Button>
          ) : (
            <>
              {acciones?.eliminar && (
                <Button icon={Trash2}
                  onClick={() => setConfirmBaja("eliminar")}
                  variant="danger-outline" fullOnMobile className="sm:mr-auto"
                >
                  Eliminar usuario
                </Button>
              )}
              {acciones?.desactivar && (
                <Button icon={UserX}
                  onClick={() => setConfirmBaja("desactivar")}
                  variant="danger-outline" fullOnMobile className="sm:mr-auto"
                >
                  Desactivar usuario
                </Button>
              )}
              {acciones?.reenviarInvitacion && (
                <Button icon={Mail}
                  onClick={reenviarInvitacion}
                  loading={pendingAccion}
                  variant="tonal" fullOnMobile
                >
                  Reenviar invitación
                </Button>
              )}
              {acciones?.reactivar && (
                <Button icon={RotateCcw}
                  onClick={reactivar}
                  loading={pendingAccion}
                  variant="tonal" fullOnMobile
                >
                  Reactivar usuario
                </Button>
              )}
              <Button
                onClick={onClose}
                variant="outline" fullOnMobile
              >
                Cancelar
              </Button>
              <Button loading={pending}
                onClick={guardar}
                disabled={pending || nombre.trim().length < 2 || !email.trim() || !!igInvalido || roles.length === 0}
                variant="primary" fullOnMobile
              >
                {pending ? "Guardando…" : "Guardar"}
              </Button>
            </>
          )
        }
      >
        {esUnoMismo ? (
          <p className="text-sm text-neutral-500">
            No podés cambiar tu propio rol ni email, ni eliminar tu cuenta,
            desde acá. Para cambiar tu nombre o alias, andá a la pestaña «Mi
            cuenta».
          </p>
        ) : (
          <GrillaCampos>
            <Field label="Nombre" className="sm:col-span-3">
              <Input value={nombre} onChange={(e) => setNombre(e.target.value)} />
            </Field>
            <Field label="Email" className="sm:col-span-3">
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <CampoRoles roles={roles} onChange={setRoles} />
            <CampoInstagram value={instagram} onChange={setInstagram} error={igInvalido} className="sm:col-span-3" />
          </GrillaCampos>
        )}
        {miembro && !esUnoMismo && !miembro.activo && (
          <p className="mt-3 text-xs text-neutral-500">
            Usuario desactivado: no puede entrar a Tekly.
            {historial && !historial.tieneHistorial && " Como no tiene historial, también lo podés eliminar."}
          </p>
        )}
        {miembro && !esUnoMismo && miembro.activo && miembro.pendiente && (
          <p className="mt-3 text-xs text-neutral-500">
            Todavía no aceptó la invitación. Si no le llegó el mail o el link venció, reenviásela.
          </p>
        )}
        {aviso && <p className="mt-3 text-xs text-emerald-700">{aviso}</p>}
        {error && <p className="mt-3 text-xs text-red-600">{error}</p>}
      </Dialog>

      {miembro && !esUnoMismo && (
        <ConfirmDialog
          open={confirmBaja !== null}
          onClose={() => setConfirmBaja(null)}
          onConfirm={confirmarBaja}
          pending={pendingBaja}
          title={confirmBaja === "eliminar" ? "¿Eliminar usuario?" : "¿Desactivar usuario?"}
          confirmLabel={confirmBaja === "eliminar" ? "Eliminar usuario" : "Desactivar usuario"}
        >
          {confirmBaja === "eliminar" ? (
            <>
              Se eliminará a «{miembro.nombre}» de forma definitiva. No tiene
              ventas, tickets ni movimientos, así que no se pierde historial, y
              su email queda libre para invitarlo de nuevo.
            </>
          ) : (
            <>
              «{miembro.nombre}» pierde el acceso a Tekly de inmediato. No se
              puede eliminar porque tiene {historial?.resumen || "historial"}, que
              se conserva. Lo podés reactivar cuando quieras.
            </>
          )}
        </ConfirmDialog>
      )}
    </Fragment>
  );
}

function NegocioForm({ negocio }: { negocio: Negocio }) {
  const router = useRouter();
  const volverAlOnboarding = useVolverAlOnboarding();
  const [form, setForm] = useState(negocio);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function guardar() {
    setSaved(false);
    startTransition(async () => {
      await updateNegocioAction(form);
      if (await volverAlOnboarding()) return;
      setSaved(true);
      router.refresh();
    });
  }

  return (
    <Card className="max-w-lg p-5">
      <ChartTitle align="left" divider>
        Datos del negocio
      </ChartTitle>
      <div className="space-y-3">
        <Field label="Nombre">
          <Input
            value={form.nombre}
            onChange={(e) => setForm((f) => ({ ...f, nombre: e.target.value }))}
          />
        </Field>
        <Field label="Dirección">
          <Input
            value={form.direccion}
            onChange={(e) => setForm((f) => ({ ...f, direccion: e.target.value }))}
          />
        </Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Teléfono">
            <Input
              value={form.telefono}
              onChange={(e) => setForm((f) => ({ ...f, telefono: e.target.value }))}
            />
          </Field>
          <Field label="CUIT">
            <Input
              value={form.cuit}
              onChange={(e) => setForm((f) => ({ ...f, cuit: e.target.value }))}
            />
          </Field>
        </div>
        <Field label="Horario de atención">
          <Input
            value={form.horario}
            onChange={(e) => setForm((f) => ({ ...f, horario: e.target.value }))}
          />
        </Field>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <Button loading={pending} onClick={guardar} disabled={pending} variant="primary">
          {pending ? "Guardando…" : "Guardar cambios"}
        </Button>
        {saved && <p className="text-xs text-emerald-700">Cambios guardados.</p>}
      </div>
    </Card>
  );
}

/** Apariencia (color + logo) y comercial (objetivo del mes + recargos por
 * medio de pago) -- separado de "Datos del negocio" a pedido, no es
 * información de facturación/contacto. Mismo `updateNegocioAction` de
 * siempre: el form arranca del `negocio` completo y solo expone estos
 * campos, así que guardar no pisa nombre/dirección/etc. */
function PreferenciasForm({ negocio }: { negocio: Negocio }) {
  const router = useRouter();
  const [form, setForm] = useState(negocio);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();
  // Logo: flujo propio (upload/remove), no se guarda con el form -- sube
  // apenas se elige el archivo (no hay botón "Subir" aparte: con dos
  // acciones de guardado en la misma pestaña, era fácil elegir el archivo y
  // tocar el "Guardar cambios" general, que no toca el logo). El preview
  // sale del prop `negocio.logoUrl` -- el useState de arriba no se
  // re-sincroniza con props nuevas tras el refresh.
  const fileRef = useRef<HTMLInputElement>(null);
  const [logoPending, startLogoTransition] = useTransition();
  const [logoError, setLogoError] = useState<string | null>(null);

  function guardar() {
    setSaved(false);
    startTransition(async () => {
      await updateNegocioAction(form);
      setSaved(true);
      router.refresh();
    });
  }

  function subirLogo(file: File) {
    setLogoError(null);
    startLogoTransition(async () => {
      try {
        const fd = new FormData();
        fd.set("file", file);
        await uploadLogoAction(fd);
        if (fileRef.current) fileRef.current.value = "";
        router.refresh();
      } catch {
        setLogoError("No se pudo subir el logo. Probá de nuevo en un rato.");
      }
    });
  }

  function quitarLogo() {
    setLogoError(null);
    startLogoTransition(async () => {
      try {
        await removeLogoAction();
        router.refresh();
      } catch {
        setLogoError("No se pudo quitar el logo.");
      }
    });
  }

  return (
    <div className="max-w-3xl space-y-5">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <p className="mb-3 border-b border-neutral-200 pb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
            Apariencia
          </p>
          <div className="space-y-3">
            <Field label="Color del tema">
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {PALETAS.map((p) => {
                  const elegida = form.colorTema === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, colorTema: p.id }))}
                      className={cn(
                        "flex flex-col items-center gap-1.5 rounded-lg border p-2 transition-colors",
                        elegida
                          ? "border-accent bg-accent-soft"
                          : "border-neutral-200 hover:border-neutral-300",
                      )}
                    >
                      <span
                        className={cn(
                          "h-6 w-6 rounded-full",
                          elegida && "ring-2 ring-accent ring-offset-2",
                        )}
                        style={{ backgroundColor: p.chart[2] }}
                      />
                      <span className="text-[11px] font-medium text-neutral-600">
                        {p.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </Field>
            <Field label="Logo">
              <div className="flex flex-wrap items-center gap-3">
                {negocio.logoUrl ? (
                  <img
                    src={negocio.logoUrl}
                    alt="Logo actual"
                    className="h-12 w-12 rounded-xl border border-neutral-200 bg-white object-contain p-1"
                  />
                ) : (
                  <div className="grid h-12 w-12 place-items-center rounded-xl border border-neutral-200 bg-neutral-50 text-neutral-400">
                    <Store className="h-5 w-5" />
                  </div>
                )}
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/svg+xml"
                  disabled={logoPending}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) subirLogo(file);
                  }}
                  className="block w-full max-w-xs text-sm text-neutral-500 file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-neutral-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-neutral-600 hover:file:bg-neutral-200 disabled:opacity-50"
                />
                {logoPending && (
                  <span className="text-xs text-neutral-500">Subiendo…</span>
                )}
                {negocio.logoUrl && !logoPending && (
                  <Button
                    onClick={quitarLogo}
                    variant="outline"
                  >
                    Quitar logo
                  </Button>
                )}
              </div>
              {logoError && <p className="mt-2 text-xs text-red-600">{logoError}</p>}
            </Field>
          </div>
        </Card>
        <Card className="p-5">
          <div className="space-y-4">
            <div>
              <p className="mb-2 border-b border-neutral-200 pb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                Objetivo del mes
              </p>
              <Field label="Objetivo del mes (USD)">
                {/* type="text": un number no puede mostrar el punto de miles */}
                <Input
                  type="text"
                  inputMode="numeric"
                  value={form.objetivoMesUsd ? fmtNum(form.objetivoMesUsd) : ""}
                  placeholder="0"
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      objetivoMesUsd: Number(e.target.value.replace(/\D/g, "")),
                    }))
                  }
                />
              </Field>
            </div>
            <div>
              <p className="mb-2 border-b border-neutral-200 pb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                Recargo de cuenta corriente
              </p>
              <div className="flex items-center gap-2">
                <span className="flex-1 text-sm text-neutral-600">
                  {medioPagoCfg.cuenta_corriente.emoji} {medioPagoCfg.cuenta_corriente.label}
                </span>
                <Input
                  className="w-24 text-center"
                  type="number"
                  min={0}
                  placeholder="0"
                  value={form.recargosMediosPago.cuenta_corriente ?? ""}
                  onChange={(e) => {
                    const v = Number(e.target.value) || 0;
                    setForm((f) => ({
                      ...f,
                      recargosMediosPago: {
                        ...f.recargosMediosPago,
                        cuenta_corriente: v || undefined,
                      },
                    }));
                  }}
                />
                <span className="text-sm text-neutral-500">%</span>
              </div>
              <p className="mt-2 text-[11px] text-neutral-500">
                El recargo de las cajas (tarjeta, transferencia, etc.) se configura en cada caja.{" "}
                <a href="/cajas?tab=cajas" className="font-semibold text-accent hover:underline">
                  Ir a Cajas
                </a>
              </p>
            </div>
          </div>
        </Card>
      </div>
      <div className="flex items-center gap-3">
        <Button loading={pending}
          onClick={guardar}
          disabled={pending}
          variant="primary"
        >
          {pending ? "Guardando…" : "Guardar cambios"}
        </Button>
        {saved && <p className="text-xs text-emerald-700">Cambios guardados.</p>}
      </div>
    </div>
  );
}

type DocTab = "garantia" | "ingreso" | "presupuesto" | "egreso";

const DOC_TABS: { value: DocTab; label: string }[] = [
  { value: "garantia", label: "Garantía" },
  { value: "ingreso", label: "Ticket de ingreso" },
  { value: "presupuesto", label: "Presupuesto" },
  { value: "egreso", label: "Ticket de egreso" },
];

/** Textos editables de los 4 documentos con recibo (Garantía de Ventas +
 * los 3 de Reparaciones) -- separados por tab (`DOC_TABS`) para que cada
 * uno edite solo el suyo, en vez de un formulario largo único. */
function RecibosForm({ negocio }: { negocio: Negocio }) {
  const router = useRouter();
  const [form, setForm] = useState(negocio);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();
  const [docTab, setDocTab] = useState<DocTab>("garantia");

  function guardar() {
    setSaved(false);
    startTransition(async () => {
      await updateNegocioAction(form);
      setSaved(true);
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <Tabs value={docTab} onChange={setDocTab} options={DOC_TABS} />
      <Card className="h-fit max-w-2xl p-5">
        <div className="space-y-3">
          {docTab === "garantia" && (
            <>
              <Field label="Texto de garantía por ítem">
                <Input
                  value={form.garantiaTexto}
                  onChange={(e) => setForm((f) => ({ ...f, garantiaTexto: e.target.value }))}
                  placeholder="Ej: Garantía oficial Apple (12 meses)"
                />
              </Field>
              <Field label="Condiciones de garantía">
                <Textarea
                  rows={5}
                  value={form.garantiaCondiciones}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, garantiaCondiciones: e.target.value }))
                  }
                  placeholder="Párrafos separados por una línea en blanco."
                />
              </Field>
              <Field label="Importante">
                <Textarea
                  rows={4}
                  value={form.garantiaImportante}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, garantiaImportante: e.target.value }))
                  }
                  placeholder="Párrafos separados por una línea en blanco."
                />
              </Field>
              <Field label="Causales de anulación">
                <Textarea
                  rows={4}
                  value={form.garantiaCausales}
                  onChange={(e) => setForm((f) => ({ ...f, garantiaCausales: e.target.value }))}
                  placeholder="Una causal por línea."
                />
              </Field>
            </>
          )}
          {docTab === "ingreso" && (
            <>
              <Field label="Términos y condiciones">
                <Textarea
                  rows={4}
                  value={form.reparacionTerminosIngreso}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, reparacionTerminosIngreso: e.target.value }))
                  }
                  placeholder="Párrafos separados por una línea en blanco."
                />
              </Field>
              <Field label="Aclaraciones">
                <Textarea
                  rows={4}
                  value={form.reparacionAclaracionesIngreso}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, reparacionAclaracionesIngreso: e.target.value }))
                  }
                  placeholder="Párrafos separados por una línea en blanco."
                />
              </Field>
            </>
          )}
          {docTab === "presupuesto" && (
            <Field label="Términos y condiciones">
              <Textarea
                rows={4}
                value={form.reparacionTerminosPresupuesto}
                onChange={(e) =>
                  setForm((f) => ({ ...f, reparacionTerminosPresupuesto: e.target.value }))
                }
                placeholder="Párrafos separados por una línea en blanco."
              />
            </Field>
          )}
          {docTab === "egreso" && (
            <>
              <Field label="Términos y condiciones">
                <Textarea
                  rows={4}
                  value={form.reparacionTerminosEgreso}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, reparacionTerminosEgreso: e.target.value }))
                  }
                  placeholder="Párrafos separados por una línea en blanco."
                />
              </Field>
              <Field label="Aclaraciones">
                <Textarea
                  rows={4}
                  value={form.reparacionAclaracionesEgreso}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, reparacionAclaracionesEgreso: e.target.value }))
                  }
                  placeholder="Párrafos separados por una línea en blanco."
                />
              </Field>
            </>
          )}
          {saved && <p className="text-xs text-emerald-700">Cambios guardados.</p>}
          <Button loading={pending}
            onClick={guardar}
            disabled={pending}
            variant="primary"
          >
            {pending ? "Guardando…" : "Guardar cambios"}
          </Button>
        </div>
        </Card>
    </div>
  );
}

function MiCuenta({ user, conTitulo = true }: { user: SessionUser; conTitulo?: boolean }) {
  const router = useRouter();
  const [nombre, setNombre] = useState(user.nombre);
  const [alias, setAlias] = useState(user.alias ?? "");
  const [instagram, setInstagram] = useState(user.instagram ?? "");
  const igInvalido = errorInstagram(instagram);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function guardar() {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const result = await updateOwnProfileAction(nombre.trim(), alias.trim(), instagram);
      if (result.error) {
        setError(result.error);
        return;
      }
      setSaved(true);
      router.refresh();
    });
  }

  return (
    <Card className="max-w-lg p-5">
      {conTitulo && (
        <ChartTitle align="left" divider>
          Mi cuenta
        </ChartTitle>
      )}
      <div className="space-y-3">
        <Field label="Nombre">
          <Input value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </Field>
        <Field label="Alias">
          <Input value={alias} onChange={(e) => setAlias(e.target.value)} />
        </Field>
        <Field label="Email">
          <Input value={user.email} disabled />
        </Field>
        <CampoInstagram value={instagram} onChange={setInstagram} error={igInvalido} />
        {error && <p className="text-xs text-red-600">{error}</p>}
        {saved && !error && (
          <p className="text-xs text-emerald-700">Cambios guardados.</p>
        )}
        <Button
          onClick={guardar}
          disabled={pending || !nombre.trim() || !!igInvalido}
          variant="primary"
        >
          Guardar cambios
        </Button>
      </div>
      <CambiarContrasena email={user.email} />
    </Card>
  );
}

const CAMBIAR_CONTRASENA_INICIAL: CambiarContrasenaState = { error: null };

function BotonCambiarContrasena() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="tonal" icon={KeyRound} loading={pending}>
      {pending ? "Enviando mail…" : "Cambiar contraseña"}
    </Button>
  );
}

/** «Cambiar contraseña» con confirmación por mail: no se cambia acá, se
 * manda un link al email de la cuenta y la contraseña nueva se elige al
 * abrirlo (`/reset-password`). Si alguien usa una sesión ajena abierta, no
 * puede cambiar la contraseña sin acceso al mail del dueño. */
function CambiarContrasena({ email }: { email: string }) {
  const [state, formAction] = useFormState(
    cambiarContrasenaAction,
    CAMBIAR_CONTRASENA_INICIAL,
  );

  return (
    <div className="mt-5 border-t border-neutral-100 pt-4">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
        Contraseña
      </p>
      {state.enviadoA ? (
        <div className="mt-2 flex gap-3 rounded-lg bg-accent-soft p-3 text-sm text-neutral-700">
          <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
          <p>
            Te mandamos un mail a <span className="font-semibold">{state.enviadoA}</span>.
            Abrí el link para elegir la contraseña nueva (vence en 1 hora). Hasta
            entonces, tu contraseña actual sigue funcionando.
          </p>
        </div>
      ) : (
        <form action={formAction} className="mt-2 space-y-3">
          <p className="text-sm text-neutral-500">
            Por seguridad, te mandamos un link a <span className="font-medium text-neutral-700">{email}</span> para
            confirmar el cambio y elegir la contraseña nueva.
          </p>
          <TurnstileWidget resetKey={state} />
          {state.error && <p className="text-xs text-red-600">{state.error}</p>}
          <BotonCambiarContrasena />
        </form>
      )}
    </div>
  );
}

/** Mensaje de error del campo Instagram mientras se escribe, o `null`. */
function errorInstagram(valor: string): string | null {
  const r = normalizarInstagram(valor);
  return r.ok ? null : r.error;
}

function CampoInstagram({
  value,
  onChange,
  error,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  error: string | null;
  className?: string;
}) {
  const r = normalizarInstagram(value);
  return (
    <Field label="Instagram (opcional)" className={className}>
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="@usuario o link al perfil"
        aria-invalid={!!error}
      />
      {error ? (
        <p className="mt-1 text-xs text-red-600">{error}</p>
      ) : r.ok && r.usuario && r.usuario !== value.trim() ? (
        <p className="mt-1 text-xs text-neutral-500">Se guarda como @{r.usuario}</p>
      ) : null}
    </Field>
  );
}

function InstagramLink({ usuario, className }: { usuario: string | null; className?: string }) {
  if (!usuario) return null;
  return (
    <a
      href={instagramUrl(usuario)}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      className={cn("text-accent hover:underline", className)}
    >
      @{usuario}
    </a>
  );
}
