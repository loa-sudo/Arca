import { Suspense } from "react";
import { obtenerSesionActual } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { AyudaView } from "@/modules/ayuda/components/AyudaView";

export default function AyudaPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#f4f4f5]">
          <div className="bg-white border border-zinc-200 rounded-2xl px-6 py-4 text-sm text-zinc-600">
            Cargando Centro de Ayuda…
          </div>
        </div>
      }
    >
      <AyudaLoader />
    </Suspense>
  );
}

async function AyudaLoader() {
  const sesion = await obtenerSesionActual();

  return (
    <AppShell sesion={sesion}>
      <AyudaView rolUsuario={sesion.rol} nombreUsuario={sesion.nombre} />
    </AppShell>
  );
}
