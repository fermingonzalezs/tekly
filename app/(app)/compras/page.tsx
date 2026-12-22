import { Section } from "@/components/section";
import { requireRole } from "@/lib/auth";
import { listCompras, listIngresos } from "@/lib/db/compras";
import { listCajas } from "@/lib/db/cajas";
import { getNegocio } from "@/lib/db/configuracion";
import { listCelulares, listOtros, listRepuestos } from "@/lib/db/inventario";
import { listNotebooks } from "@/lib/db/notebooks";
import { listVariantes } from "@/lib/db/variantes";
import { datosCargados } from "@/lib/db/importacion-inicial";
import { importacionesDisponibles } from "@/lib/importacion-inicial";
import { tieneRol } from "@/lib/roles";
import { lecturasIaCompraDelMes, lecturasIaIlimitadas } from "@/lib/db/ia-lecturas";
import { cupoIaCompra } from "@/lib/ia-lecturas";
import { ComprasClient } from "./compras-client";

// «Leer con IA» y las compras de muchos equipos corren como server action de
// esta página: pueden tardar más que el límite por defecto.
export const maxDuration = 120;

// Compras no es una sección para vendedores: expone precios de compra --
// mismo criterio que Cajas/Analíticas/Cuentas corrientes. Desde el plan 025
// es además la única puerta de entrada al stock («Compras / Ingresos»).
export default async function ComprasPage() {
  const user = await requireRole("admin", "tecnico");
  const [compras, ingresos, negocio, cajas, variantes, celulares, notebooks, repuestos, otros, puedeImportar, iaUsadas, iaIlimitadas] =
    await Promise.all([
      listCompras(),
      listIngresos(),
      getNegocio(),
      listCajas(),
      listVariantes({ categoria: "todas" }),
      listCelulares(),
      listNotebooks(),
      listRepuestos(),
      listOtros(),
      // «Importar datos» es la carga inicial: solo admin y sin datos todavía.
      tieneRol(user, "admin")
        ? datosCargados().then((d) => importacionesDisponibles(d).length > 0)
        : false,
      lecturasIaCompraDelMes(),
      lecturasIaIlimitadas(),
    ]);

  return (
    <Section title="Compras / Ingresos" ayuda="compras">
      <ComprasClient
        initialCompras={compras}
        ingresos={ingresos}
        user={user}
        negocio={negocio}
        cajas={cajas}
        puedeImportar={puedeImportar}
        cupoIaInicial={cupoIaCompra(user.suscripcion.plan, iaUsadas, iaIlimitadas)}
        stock={{ variantes, celulares, notebooks, repuestos, otros }}
      />
    </Section>
  );
}
