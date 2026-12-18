import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { obtenerSesionActual } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { InventarioView } from "@/modules/inventario/components/InventarioView";
import type { ArticuloBusqueda } from "@/modules/inventario/types";

function CargandoShell() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f4f4f5] p-6">
      <div className="bg-white border border-zinc-200 rounded-2xl px-6 py-4 text-sm text-zinc-600 shadow-xs">
        Cargando sistema…
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<CargandoShell />}>
      <InventarioHome />
    </Suspense>
  );
}

async function InventarioHome() {
  const sesion = await obtenerSesionActual();
  const supabase = await createClient();

  const [{ data: almacenes }, { data: iniciales }, { count: totalCatalogo }] =
    await Promise.all([
      supabase
        .from("almacenes")
        .select("id, codigo, nombre, sede")
        .eq("activo", true)
        .order("codigo"),
      supabase.rpc("buscar_articulos", {
        p_termino: "",
        p_estado: "todos",
        p_limite: 500,
      }),
      supabase
        .from("articulos")
        .select("*", { count: "exact", head: true })
        .eq("activo", true),
    ]);

  return (
    <AppShell sesion={sesion}>
      <InventarioView
        almacenes={almacenes ?? []}
        articulosIniciales={(iniciales ?? []) as unknown as ArticuloBusqueda[]}
        totalCatalogo={totalCatalogo ?? 0}
        puedeOperar={sesion.puedeOperar}
        esAdmin={sesion.esAdmin}
      />
    </AppShell>
  );
}
