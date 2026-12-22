import { Suspense } from "react";
import { Section } from "@/components/section";
import { ButtonLink } from "@/components/ui/button";
import { requireRole } from "@/lib/auth";
import { lecturasIaIlimitadas, lecturasIaUsadas } from "@/lib/db/ia-lecturas";
import { listVariantes } from "@/lib/db/variantes";
import { ENTIDADES_IMPORTACION, lecturasRestantes, type EntidadImportacion } from "@/lib/ia-lecturas";
import { datosCargados } from "@/lib/db/importacion-inicial";
import { importacionesDisponibles } from "@/lib/importacion-inicial";
import { ImportarDatos } from "./importar-datos";

// La lectura con IA corre como server action de esta página; un texto largo
// puede tardar más que el límite por defecto.
export const maxDuration = 120;

/** Importar datos (ex pestaña de Configuración, 21/12): carga inicial de
 * celulares, notebooks y clientes. Solo admin, aunque Compras la vea también
 * un técnico, y solo mientras la organización no tiene datos
 * (`importacionesDisponibles`). */
export default async function ImportarDatosPage() {
  await requireRole("admin");
  const [usadas, ilimitadas, variantes, datos] = await Promise.all([
    lecturasIaUsadas(),
    lecturasIaIlimitadas(),
    listVariantes({ categoria: "todas" }),
    datosCargados(),
  ]);

  return (
    <Section title="Importar datos" ayuda="compras">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-neutral-900">Importar datos</h1>
            <p className="text-[13px] text-neutral-500">
              Para cargar lo que ya tenías. No registra proveedor ni gasto: la mercadería nueva va
              con «Nueva compra».
            </p>
          </div>
          <ButtonLink href="/compras" variant="outline">
            Volver a Compras
          </ButtonLink>
        </div>
        <Suspense>
          <ImportarDatos
            disponibles={importacionesDisponibles(datos)}
            variantes={variantes}
            iaRestantes={
              Object.fromEntries(
                ENTIDADES_IMPORTACION.map((e) => [e, lecturasRestantes(usadas[e], ilimitadas)]),
              ) as Record<EntidadImportacion, number>
            }
          />
        </Suspense>
      </div>
    </Section>
  );
}
