import { AyudaSeccion } from "@/components/ayuda-seccion";

/** Barra fija debajo del nav. Solo existe si la sección tiene un control
 * propio (`toolbar`, ej. el selector de mes del Dashboard). */
export function Topbar({ toolbar }: { toolbar: React.ReactNode }) {
  return (
    <div className="sticky top-16 z-20 flex h-12 items-center gap-4 border-b border-neutral-200 bg-neutral-50/85 px-4 backdrop-blur md:px-6">
      {toolbar}
      <AyudaSeccion className="ml-auto" />
    </div>
  );
}
