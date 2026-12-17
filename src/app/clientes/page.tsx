import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { obtenerSesionActual, verificarAccesoModulo } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { ClientesView } from "@/modules/clientes/components/ClientesView";

export default function ClientesPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#f4f4f5]">
          <div className="bg-white border border-zinc-200 rounded-2xl px-6 py-4 text-sm text-zinc-600">
            Cargando clientes…
          </div>
        </div>
      }
    >
      <ClientesLoader />
    </Suspense>
  );
}

async function ClientesLoader() {
  const sesion = await obtenerSesionActual();
  verificarAccesoModulo(sesion, "clientes");
  const supabase = await createClient();

  const { data: clientes } = await supabase
    .from("clientes")
    .select("id, rif_cedula, nombre, telefono, ciudad, direccion, activo, creado_en")
    .order("nombre", { ascending: true });

  return (
    <AppShell sesion={sesion}>
      <ClientesView
        clientesIniciales={clientes ?? []}
        puedeOperar={sesion.puedeOperar}
      />
    </AppShell>
  );
}
