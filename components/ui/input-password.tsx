"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { IconButton } from "@/components/ui/button";
import { ConNombre } from "@/components/ui/con-nombre";
import { Input } from "@/components/ui/field";
import { cn } from "@/lib/utils";

/** Casilla de contraseña con el ojito para mostrarla u ocultarla. Arranca
 * siempre oculta. */
export function InputPassword({
  className,
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      {/* Edge dibuja su propio ojito: se oculta para no mostrar dos. */}
      <Input
        {...props}
        type={visible ? "text" : "password"}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className={cn("pr-10 [&::-ms-reveal]:hidden", className)}
      />
      <ConNombre
        nombre={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
        className="absolute right-0.5 top-1/2 -translate-y-1/2"
      >
        <IconButton
          type="button"
          aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
          icon={visible ? EyeOff : Eye}
          variant="ghost"
          size="sm"
          onClick={() => setVisible((v) => !v)}
        />
      </ConNombre>
    </div>
  );
}
