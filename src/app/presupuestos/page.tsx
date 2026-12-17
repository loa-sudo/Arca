import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { obtenerSesionActual, verificarAccesoModulo } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { PresupuestosView } from "@/modules/presupuestos/components/PresupuestosView";

export default function PresupuestosPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#f4f4f5]">
          <div className="bg-white border border-zinc-200 rounded-2xl px-6 py-4 text-sm text-zinc-600">
            Cargando presupuestos…
          </div>
        </div>
      }
    >
      <PresupuestosLoader />
    </Suspense>
  );
}

async function PresupuestosLoader() {
  const sesion = await obtenerSesionActual();
  verificarAccesoModulo(sesion, "presupuestos");
  const supabase = await createClient();

  const [{ data: historial }, { data: clientes }, { data: cfgFiscal }] =
    await Promise.all([
      supabase
        .from("presupuestos")
        .select("id, numero, cliente_nombre, moneda, total, creado_en, usuario_id")
        .order("creado_en", { ascending: false })
        .limit(30),
      supabase
        .from("clientes")
        .select("id, rif_cedula, nombre, telefono")
        .eq("activo", true)
        .order("nombre", { ascending: true }),
      supabase
        .from("configuracion_fiscal")
        .select("tasa_bcv, fecha_lista_precios")
        .eq("id", 1)
        .maybeSingle(),
    ]);

  return (
    <AppShell sesion={sesion}>
      <PresupuestosView
        historialInicial={historial ?? []}
        clientesCatalogo={clientes ?? []}
        tasaBcvInicial={Number(cfgFiscal?.tasa_bcv) || 0}
        fechaTasaInicial={cfgFiscal?.fecha_lista_precios ?? ""}
        usuarioId={sesion.id}
        puedeOperar={sesion.puedeOperar}
        esAdmin={sesion.esAdmin}
      />
    </AppShell>
  );
}
