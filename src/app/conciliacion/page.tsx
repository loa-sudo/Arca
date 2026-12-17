import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { obtenerSesionActual, verificarAccesoModulo } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { AlmacenBasico } from "@/modules/inventario/types";
import { ConciliacionView } from "@/modules/conciliacion/components/ConciliacionView";
import type { ConciliacionGuardadaRow } from "@/modules/conciliacion/types";

async function ContenidoConciliacion() {
  const sesion = await obtenerSesionActual();
  verificarAccesoModulo(sesion, "conciliacion");
  const supabase = await createClient();

  const [{ data: almacenes }, { data: historial }] = await Promise.all([
    supabase
      .from("almacenes")
      .select("id, codigo, nombre")
      .eq("activo", true)
      .order("codigo"),
    supabase
      .from("conciliaciones_profit")
      .select(
        `
        id,
        fecha_reporte,
        archivo_nombre,
        creado_en,
        resumen,
        negativos_fiscales,
        almacen:almacenes(codigo, nombre),
        usuario:perfiles(nombre)
      `
      )
      .order("creado_en", { ascending: false })
      .limit(20),
  ]);

  return (
    <AppShell sesion={sesion}>
      <ConciliacionView
        almacenes={(almacenes ?? []) as AlmacenBasico[]}
        historialInicial={(historial ?? []) as unknown as ConciliacionGuardadaRow[]}
        puedeOperar={sesion.puedeOperar}
      />
    </AppShell>
  );
}

export default function ConciliacionPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f4f4f5] flex items-center justify-center text-sm text-zinc-500">
          Cargando conciliador Profit Plus...
        </div>
      }
    >
      <ContenidoConciliacion />
    </Suspense>
  );
}
