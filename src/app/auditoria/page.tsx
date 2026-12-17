import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { obtenerSesionActual, verificarAccesoModulo } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { AuditoriaView } from "@/modules/auditoria/components/AuditoriaView";
import type { EventoAuditoriaRow } from "@/modules/auditoria/types";

export default function AuditoriaPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#f4f4f5]">
          <div className="bg-white border border-zinc-200 rounded-2xl px-6 py-4 text-sm text-zinc-600">
            Cargando bitácora de auditoría inalterable…
          </div>
        </div>
      }
    >
      <AuditoriaLoader />
    </Suspense>
  );
}

async function AuditoriaLoader() {
  const sesion = await obtenerSesionActual();
  verificarAccesoModulo(sesion, "auditoria");
  if (!sesion.esAdmin) {
    redirect("/");
  }

  const supabase = await createClient();
  const { data: eventos } = await supabase
    .from("auditoria_eventos")
    .select(
      "id, fecha, usuario_id, usuario_nombre, usuario_rol, modulo, accion, entidad_tipo, entidad_id, entidad_ref, resumen, motivo, datos_anteriores, datos_nuevos"
    )
    .order("fecha", { ascending: false })
    .limit(400);

  return (
    <AppShell sesion={sesion}>
      <AuditoriaView
        eventosIniciales={(eventos ?? []) as unknown as EventoAuditoriaRow[]}
      />
    </AppShell>
  );
}
