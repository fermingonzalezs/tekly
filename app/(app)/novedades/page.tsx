import { Section } from "@/components/section";
import { ListaNovedades } from "@/components/novedades/lista-novedades";
import { requireUser } from "@/lib/auth";
import { novedadesPara } from "@/lib/novedades";

export default async function NovedadesPage() {
  const user = await requireUser();
  return (
    <Section title="Novedades">
      <ListaNovedades novedades={novedadesPara(user, user.novedades)} />
    </Section>
  );
}
