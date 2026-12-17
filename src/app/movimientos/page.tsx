import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { obtenerSesionActual, verificarAccesoModulo } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { MovimientosView } from "@/modules/movimientos/components/MovimientosView";
import type { MovimientoHistorialItem } from "@/modules/movimientos/types";
import type { ArticuloEscaneadoCarrito } from "@/components/EscanerQRModal";

export default function MovimientosPage({
  searchParams,
}: {
  searchParams: Promise<{ agregar?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#f4f4f5]">
          <div className="bg-white border border-zinc-200 rounded-2xl px-6 py-4 text-sm text-zinc-600">
            Cargando movimientos y despachos…
          </div>
        </div>
      }
    >
      <MovimientosLoader searchParams={searchParams} />
    </Suspense>
  );
}

async function MovimientosLoader({
  searchParams,
}: {
  searchParams: Promise<{ agregar?: string }>;
}) {
  const sesion = await obtenerSesionActual();
  verificarAccesoModulo(sesion, "movimientos");
  const params = await searchParams;
  const agregarParam = params.agregar?.trim() || null;
  const supabase = await createClient();

  const [{ data: almacenes }, { data: clientes }, { data: movs }] =
    await Promise.all([
      supabase
        .from("almacenes")
        .select("id, codigo, nombre, sede")
        .eq("activo", true)
        .order("codigo"),
      supabase
        .from("clientes")
        .select("id, rif_cedula, nombre, telefono, ciudad, direccion, activo, creado_en")
        .eq("activo", true)
        .order("nombre"),
      supabase
        .from("movimientos")
        .select(
          `
          id,
          tipo,
          tipo_documento,
          estado,
          correlativo_profit,
          documento_anterior,
          nota,
          fecha,
          anulado_en,
          motivo_anulacion,
          anulado_por_usuario:perfiles!movimientos_anulado_por_fkey ( nombre ),
          cliente:clientes ( id, nombre, rif_cedula ),
          usuario:perfiles!movimientos_usuario_id_fkey ( nombre ),
          almacen_origen:almacenes!movimientos_almacen_origen_id_fkey ( codigo, nombre ),
          almacen_destino:almacenes!movimientos_almacen_destino_id_fkey ( codigo, nombre ),
          detalles:movimientos_detalle (
            id,
            cantidad,
            stock_anterior,
            stock_nuevo,
            articulo:articulos ( id, codigo_base, descripcion )
          )
        `
        )
        .order("fecha", { ascending: false })
        .limit(150),
    ]);

  const movIds = (movs ?? []).map((m) => m.id);
  const etiquetasPorMov = new Map<string, number>();
  if (movIds.length > 0) {
    const { data: etiqs } = await supabase
      .from("etiquetas_envio")
      .select("movimiento_id")
      .in("movimiento_id", movIds);
    for (const e of etiqs ?? []) {
      if (e.movimiento_id) {
        etiquetasPorMov.set(
          e.movimiento_id,
          (etiquetasPorMov.get(e.movimiento_id) ?? 0) + 1
        );
      }
    }
  }

  const historialEnriquecido = (movs ?? []).map((m) => ({
    ...m,
    etiquetas_vinculadas_count: etiquetasPorMov.get(m.id) ?? 0,
  })) as unknown as MovimientoHistorialItem[];

  let articuloInicialCarrito: ArticuloEscaneadoCarrito | null = null;
  if (agregarParam && sesion.puedeOperar) {
    const esUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        agregarParam
      );
    const { data: artQr } = esUuid
      ? await supabase
          .from("articulos")
          .select("id, codigo_base, descripcion, unidad")
          .eq("id", agregarParam)
          .maybeSingle()
      : await supabase
          .from("articulos")
          .select("id, codigo_base, descripcion, unidad")
          .ilike("codigo_base", agregarParam)
          .limit(1)
          .maybeSingle();

    if (artQr) {
      const almacenDefId = (almacenes ?? [])[0]?.id;
      const { data: stockRow } = almacenDefId
        ? await supabase
            .from("stock_almacen")
            .select("cantidad, ubicacion")
            .eq("articulo_id", artQr.id)
            .eq("almacen_id", almacenDefId)
            .maybeSingle()
        : { data: null };

      articuloInicialCarrito = {
        id: artQr.id,
        codigo_base: artQr.codigo_base,
        descripcion: artQr.descripcion,
        unidad: artQr.unidad || "UNI",
        ubicacion_visible: stockRow?.ubicacion ?? "",
        stock_visible: Number(stockRow?.cantidad ?? 0),
      };
    }
  }

  return (
    <AppShell sesion={sesion}>
      <MovimientosView
        almacenes={almacenes ?? []}
        clientesIniciales={clientes ?? []}
        historialInicial={historialEnriquecido}
        articuloInicialCarrito={articuloInicialCarrito}
        puedeOperar={sesion.puedeOperar}
        esAdmin={sesion.esAdmin}
        rolUsuario={sesion.rol}
        sedeUsuario={sesion.sedeAsignada}
      />
    </AppShell>
  );
}
