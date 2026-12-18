import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { obtenerSesionActual, verificarAccesoModulo } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { ImportadorExcelView } from "@/modules/inventario/components/ImportadorExcelView";
import { GoogleSheetsCard } from "@/modules/sheets/components/GoogleSheetsCard";
import { obtenerConfigGoogleSheets } from "@/modules/sheets/google-api";
import { RespaldoPortabilidadCard } from "@/modules/respaldos/components/RespaldoPortabilidadCard";

export default function ImportarPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#f4f4f5]">
          <div className="bg-white border border-zinc-200 rounded-2xl px-6 py-4 text-sm text-zinc-600">
            Cargando importador…
          </div>
        </div>
      }
    >
      <ImportarLoader />
    </Suspense>
  );
}

async function ImportarLoader() {
  const sesion = await obtenerSesionActual();
  verificarAccesoModulo(sesion, "importar");
  if (!sesion.puedeOperar) {
    redirect("/");
  }

  const supabase = await createClient();
  const [{ data: almacenes }, { data: configFiscal }] = await Promise.all([
    supabase
      .from("almacenes")
      .select("id, codigo, nombre")
      .eq("activo", true)
      .order("codigo"),
    sesion.esAdmin
      ? supabase
          .from("configuracion_fiscal")
          .select("ultimo_respaldo_en, ultimo_respaldo_por")
          .eq("id", 1)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const sheetsConfigurado = Boolean(obtenerConfigGoogleSheets());

  return (
    <AppShell sesion={sesion}>
      <div className="space-y-5">
        {sesion.esAdmin && (
          <RespaldoPortabilidadCard
            ultimoRespaldoEn={configFiscal?.ultimo_respaldo_en ?? null}
            ultimoRespaldoPor={configFiscal?.ultimo_respaldo_por ?? ""}
          />
        )}
        <ImportadorExcelView almacenes={almacenes ?? []} />
        <GoogleSheetsCard configurado={sheetsConfigurado} />
      </div>
    </AppShell>
  );
}
