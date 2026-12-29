"use client";

import { useFormState, useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { responderConexionAction, type ConsentState } from "./actions";

const INICIAL: ConsentState = { error: null };

function Botones() {
  const { pending, data } = useFormStatus();
  const elegida = data?.get("respuesta");
  return (
    <div className="grid grid-cols-2 gap-2">
      <Button
        type="submit"
        name="respuesta"
        value="rechazar"
        variant="outline"
        className="justify-center"
        disabled={pending}
        loading={pending && elegida === "rechazar"}
      >
        Cancelar
      </Button>
      <Button
        type="submit"
        name="respuesta"
        value="autorizar"
        className="justify-center"
        disabled={pending}
        loading={pending && elegida === "autorizar"}
      >
        Conectar
      </Button>
    </div>
  );
}

export function ConsentForm({ authorizationId }: { authorizationId: string }) {
  const [state, action] = useFormState(responderConexionAction, INICIAL);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="authorization_id" value={authorizationId} />
      {state.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}
      <Botones />
    </form>
  );
}
