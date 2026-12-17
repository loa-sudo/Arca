import { Suspense } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { obtenerSesionActual } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { ArticuloDetalleView } from "@/modules/inventario/components/ArticuloDetalleView";

export default function ArticuloPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#f4f4f5]">
          <div className="bg-white border border-zinc-200 rounded-2xl px-6 py-4 text-sm text-zinc-600">
            Cargando ficha del artículo…
          </div>
        </div>
      }
    >
      <ArticuloDetalleLoader paramsPromise={params} />
    </Suspense>
  );
}

async function ArticuloDetalleLoader({
  paramsPromise,
}: {
  paramsPromise: Promise<{ id: string }>;
}) {
  const { id } = await paramsPromise;
  const sesion = await obtenerSesionActual();
  const supabase = await createClient();

  const [
    { data: articulo },
    { data: almacenes },
    { data: stocks },
    { data: movs },
  ] = await Promise.all([
    supabase
      .from("articulos")
      .select(
        "id, codigo_base, descripcion, nombres_alternos, caracteristicas, observaciones, precio_ref, imagen_url, unidad, activo, actualizado_en"
      )
      .eq("id", id)
      .single(),
    supabase
      .from("almacenes")
      .select("id, codigo, nombre, sede")
      .eq("activo", true)
      .order("codigo"),
    supabase
      .from("stock_almacen")
      .select("almacen_id, cantidad, ubicacion, stock_minimo")
      .eq("articulo_id", id),
    supabase
      .from("movimientos_detalle")
      .select(
        `
        id,
        cantidad,
        stock_anterior,
        stock_nuevo,
        movimiento:movimientos (
          tipo,
          tipo_documento,
          estado,
          correlativo_profit,
          documento_anterior,
          fecha,
          nota,
          motivo_anulacion,
          cliente:clientes ( nombre ),
          usuario:perfiles!movimientos_usuario_id_fkey ( nombre )
        )
      `
      )
      .eq("articulo_id", id)
      .limit(50),
  ]);

  if (!articulo) {
    notFound();
  }

  const movsOrdenados = [...(movs ?? [])].sort((a, b) => {
    const fa = (a as unknown as { movimiento?: { fecha?: string } }).movimiento?.fecha ?? "";
    const fb = (b as unknown as { movimiento?: { fecha?: string } }).movimiento?.fecha ?? "";
    return fb.localeCompare(fa);
  });

  return (
    <AppShell sesion={sesion}>
      <ArticuloDetalleView
        articulo={articulo}
        almacenes={almacenes ?? []}
        stocks={stocks ?? []}
        movimientos={movsOrdenados as unknown as never[]}
        puedeOperar={sesion.puedeOperar}
        esAdmin={sesion.esAdmin}
      />
    </AppShell>
  );
}
