import { AyudaProvider, AyudaSeccion } from "@/components/ayuda-seccion";
import { Topbar } from "@/components/topbar";
import type { SeccionAyuda } from "@/lib/ayuda-secciones";

export function Section({
  title: _title,
  children,
  mainClassName = "px-4 pb-6 pt-3 md:px-6",
  toolbar,
  ayuda,
}: {
  /** Ya no se muestra en la Topbar; se mantiene por compatibilidad. */
  title: string;
  children: React.ReactNode;
  /** Reemplaza las clases del <main>. El default es compacto a propósito:
   *  en una notebook el alto útil es de 585-730 px. */
  mainClassName?: string;
  /** Control opcional que se muestra en la Topbar (ej. selector de período). */
  toolbar?: React.ReactNode;
  /** Ayuda contextual (plan 013): sección que abre el `?`. Va en la Topbar si
   * hay `toolbar`, en la fila de Gráficos/Tarjetas si hay `SeccionTabla`, y si
   * no, suelto arriba a la derecha. */
  ayuda?: SeccionAyuda;
}) {
  return (
    <AyudaProvider value={ayuda}>
      {toolbar && <Topbar toolbar={toolbar} />}
      <main className={mainClassName}>
        {!toolbar && ayuda && (
          // Se oculta solo si la página ya dibuja su propio `?` (SeccionTabla).
          <div className="mb-1 flex justify-end [main:has([data-ayuda-en-fila])>&]:hidden">
            <AyudaSeccion />
          </div>
        )}
        {children}
      </main>
    </AyudaProvider>
  );
}
