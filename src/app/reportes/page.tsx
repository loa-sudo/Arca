import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { obtenerSesionActual, verificarAccesoModulo } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { ReportesView } from "@/modules/reportes/components/ReportesView";
import type { EstadisticasInventario } from "@/modules/reportes/types";

export default function ReportesPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#f4f4f5]">
          <div className="bg-white border border-zinc-200 rounded-2xl px-6 py-4 text-sm text-zinc-600">
            Calculando estadísticas y alertas…
          </div>
        </div>
      }
    >
      <ReportesLoader />
    </Suspense>
  );
}

async function ReportesLoader() {
  const sesion = await obtenerSesionActual();
  verificarAccesoModulo(sesion, "reportes");
  const supabase = await createClient();

  const [{ data: almacenes }, { data: stats }] = await Promise.all([
    supabase
      .from("almacenes")
      .select("id, codigo, nombre, sede")
      .eq("activo", true)
      .order("codigo"),
    supabase.rpc("obtener_estadisticas_inventario", {}),
  ]);

  const inicial: EstadisticasInventario = (stats as unknown as EstadisticasInventario) ?? {
    resumen: {
      total_articulos: 0,
      unidades_totales: 0,
      rotacion_activa: 0,
      stock_estancado: 0,
      negativos: 0,
      bajo_minimo: 0,
      agotados: 0,
      agotados_con_demanda: 0,
      movimientos_periodo: 0,
      unidades_salidas: 0,
      unidades_entradas: 0,
    },
    distribucion: [],
    explorador: [],
    top_cantidad: [],
    top_frecuencia: [],
    top_clientes: [],
    serie_diaria: [],
    serie_semanal: [],
    serie_mensual: [],
    alertas: [],
  };

  return (
    <AppShell sesion={sesion}>
      <ReportesView
        almacenes={almacenes ?? []}
        statsIniciales={inicial}
        sedeUsuario={sesion.sedeAsignada}
      />
    </AppShell>
  );
}
