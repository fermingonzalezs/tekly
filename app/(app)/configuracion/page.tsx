import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { listMiembros, getNegocio } from "@/lib/db/configuracion";
import { listTiendasTodas } from "@/lib/db/tiendas";
import { listVendedores } from "@/lib/db/vendedores";
import { tieneRol } from "@/lib/roles";
import { ConfiguracionClient } from "./configuracion-client";

export default async function ConfiguracionPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  // Importar datos se mudó a Compras (21/12): los links viejos siguen andando.
  if ((await searchParams).tab === "importar") redirect("/compras/importar");

  if (!tieneRol(user, "admin")) {
    return (
      <Suspense>
        <ConfiguracionClient
          user={user}
          miembros={[]}
          negocio={null}
        />
      </Suspense>
    );
  }

  const [miembros, negocio, tiendas, vendedores] = await Promise.all([
    listMiembros(),
    getNegocio(),
    listTiendasTodas(),
    listVendedores(),
  ]);

  return (
    <Suspense>
      <ConfiguracionClient
        user={user}
        miembros={miembros}
        negocio={negocio}
        tiendas={tiendas}
        vendedores={vendedores}
      />
    </Suspense>
  );
}
