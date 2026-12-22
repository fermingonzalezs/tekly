import "server-only";
import { createServerClient } from "@/lib/auth/supabase";
import type { DatosCargados } from "@/lib/importacion-inicial";

/** Qué datos ya tiene la organización (RLS acota a la propia). Cuenta también
 * lo dado de baja: alcanza con que haya existido. */
export async function datosCargados(): Promise<DatosCargados> {
  const supabase = createServerClient();
  const hay = async (tabla: string) => {
    const { data, error } = await supabase.from(tabla).select("id").limit(1);
    if (error) throw error;
    return data.length > 0;
  };
  const [celulares, notebooks, clientes, ventas, compras, tickets] = await Promise.all(
    ["celulares", "notebooks", "clientes", "ventas", "compras", "tickets"].map(hay),
  );
  return { celulares, notebooks, clientes, opero: ventas || compras || tickets };
}
