import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RealtimeProvider } from "@/components/notifications/realtime-provider";

/** Pantallas reales con datos de ejemplo, sin sesión ni Supabase. Solo dev. */
export default function QaAppLayout({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <RealtimeProvider organizationId="qa" enabled={false}>
      <Suspense>{children}</Suspense>
    </RealtimeProvider>
  );
}
