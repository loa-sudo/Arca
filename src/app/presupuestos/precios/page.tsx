import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { obtenerSesionActual } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { ListaPreciosView } from "@/modules/presupuestos/components/ListaPreciosView";

export default function PreciosPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#f4f4f5]">
          <div className="bg-white border border-zinc-200 rounded-2xl px-6 py-4 text-sm text-zinc-600">
            Cargando lista de precios…
          </div>
        </div>
      }
    >
      <PreciosLoader />
    </Suspense>
  );
}

async function PreciosLoader() {
  const sesion = await obtenerSesionActual();
  if (!sesion.puedeOperar) {
    redirect("/presupuestos");
  }

  const supabase = await createClient();
  const [{ data: articulos }, { data: cfgFiscal }] = await Promise.all([
    supabase
      .from("articulos")
      .select("id, codigo_base, descripcion, precio_ref, aplica_iva")
      .eq("activo", true)
      .order("codigo_base", { ascending: true }),
    supabase
      .from("configuracion_fiscal")
      .select("tasa_bcv, fecha_lista_precios")
      .eq("id", 1)
      .maybeSingle(),
  ]);

  return (
    <AppShell sesion={sesion}>
      <ListaPreciosView
        articulosIniciales={articulos ?? []}
        tasaBcvActual={Number(cfgFiscal?.tasa_bcv) || 0}
        fechaListaActual={cfgFiscal?.fecha_lista_precios ?? ""}
      />
    </AppShell>
  );
}
