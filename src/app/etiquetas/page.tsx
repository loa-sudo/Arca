import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { obtenerSesionActual, verificarAccesoModulo } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ClienteRow } from "@/modules/clientes/types";
import type { AlmacenBasico } from "@/modules/inventario/types";
import { EtiquetasView } from "@/modules/etiquetas/components/EtiquetasView";
import type { ArticuloEstanteCatalogo } from "@/modules/etiquetas/components/EstantesTab";
import type {
  EtiquetaEnvioRow,
  PerfilRemitenteRow,
  PrellenadoMovimiento,
} from "@/modules/etiquetas/types";

interface EtiquetasPageProps {
  searchParams: Promise<{
    movimiento_id?: string;
    tab?: string;
    articulo_id?: string;
  }>;
}

async function EtiquetasContent({
  searchParams,
}: {
  searchParams: Promise<{
    movimiento_id?: string;
    tab?: string;
    articulo_id?: string;
  }>;
}) {
  const sesion = await obtenerSesionActual();
  if (!sesion) redirect("/login");
  verificarAccesoModulo(sesion, "etiquetas");

  const params = await searchParams;
  const movId = params.movimiento_id?.trim() || null;
  const tabInicial = params.tab === "estantes" ? "estantes" : undefined;
  const articuloPreseleccionadoId = params.articulo_id?.trim() || null;

  const supabase = await createClient();

  const [remRes, etqRes, cliRes, almRes, artRes, stockRes] = await Promise.all([
    supabase
      .from("perfiles_remitente")
      .select("*")
      .eq("activo", true)
      .order("es_default", { ascending: false })
      .order("etiqueta", { ascending: true }),
    supabase
      .from("etiquetas_envio")
      .select("*")
      .order("creado_en", { ascending: false })
      .limit(2000),
    supabase
      .from("clientes")
      .select("*")
      .eq("activo", true)
      .order("nombre", { ascending: true })
      .limit(5000),
    supabase
      .from("almacenes")
      .select("id, codigo, nombre, sede")
      .eq("activo", true)
      .order("codigo", { ascending: true }),
    supabase
      .from("articulos")
      .select("id, codigo_base, descripcion")
      .eq("activo", true)
      .order("codigo_base", { ascending: true })
      .limit(5000),
    supabase
      .from("stock_almacen")
      .select("articulo_id, almacen_id, ubicacion, cantidad")
      .limit(20000),
  ]);

  const remitentes = (remRes.data ?? []) as unknown as PerfilRemitenteRow[];
  const etiquetas = (etqRes.data ?? []) as unknown as EtiquetaEnvioRow[];
  const clientes = (cliRes.data ?? []) as unknown as ClienteRow[];
  const almacenesEstante = (almRes.data ?? []) as AlmacenBasico[];

  const mapaAlmInfo = new Map(
    almacenesEstante.map((a) => [a.id, { codigo: a.codigo, sede: a.sede ?? null }])
  );
  const ubicacionesPorArt = new Map<
    string,
    {
      almacen_id: string;
      almacen_codigo: string;
      almacen_sede: string | null;
      ubicacion: string;
      cantidad: number;
    }[]
  >();
  for (const s of stockRes.data ?? []) {
    const arr = ubicacionesPorArt.get(s.articulo_id) ?? [];
    const info = mapaAlmInfo.get(s.almacen_id);
    arr.push({
      almacen_id: s.almacen_id,
      almacen_codigo: info?.codigo ?? "",
      almacen_sede: info?.sede ?? null,
      ubicacion: s.ubicacion ?? "",
      cantidad: Number((s as { cantidad?: number }).cantidad ?? 0),
    });
    ubicacionesPorArt.set(s.articulo_id, arr);
  }

  const articulosEstante: ArticuloEstanteCatalogo[] = (artRes.data ?? []).map(
    (a) => ({
      id: a.id,
      codigo_base: a.codigo_base,
      descripcion: a.descripcion,
      ubicaciones: ubicacionesPorArt.get(a.id) ?? [],
    })
  );

  const maxCorrelativo = etiquetas.reduce(
    (max, e) => (e.correlativo > max ? e.correlativo : max),
    0
  );
  const proximoCorrelativo = maxCorrelativo + 1;

  // Si venimos desde un despacho en /movimientos, precargamos sus datos
  let prellenado: PrellenadoMovimiento | null = null;
  if (movId) {
    const { data: mov } = await supabase
      .from("movimientos")
      .select(
        `
        id, correlativo_profit, nota, fecha, cliente_id,
        cliente:clientes(id, nombre, rif_cedula, telefono, ciudad, direccion),
        detalles:movimientos_detalle(cantidad, articulo:articulos(codigo_base, descripcion))
      `
      )
      .eq("id", movId)
      .maybeSingle();

    if (mov) {
      const cliRaw = Array.isArray(mov.cliente) ? mov.cliente[0] : mov.cliente;
      const detallesRaw = Array.isArray(mov.detalles) ? mov.detalles : [];
      const resumenArticulos = detallesRaw
        .slice(0, 4)
        .map((d: { cantidad: number; articulo: unknown }) => {
          const art = Array.isArray(d.articulo) ? d.articulo[0] : d.articulo;
          const cod = (art as { codigo_base?: string } | null)?.codigo_base ?? "";
          return `${Math.abs(d.cantidad)}× ${cod}`;
        })
        .filter(Boolean)
        .join(", ");

      prellenado = {
        movimiento_id: mov.id,
        correlativo_profit: mov.correlativo_profit || "",
        nota: mov.nota || "",
        fecha: mov.fecha || new Date().toISOString().slice(0, 10),
        cliente_id: cliRaw?.id ?? mov.cliente_id ?? null,
        dest_nombre: cliRaw?.nombre ?? "",
        dest_cedula: cliRaw?.rif_cedula ?? "",
        dest_telefono: cliRaw?.telefono ?? "",
        dest_ciudad: cliRaw?.ciudad ?? "",
        dest_direccion: cliRaw?.direccion ?? "",
        resumen_articulos: resumenArticulos,
      };
    }
  }

  return (
    <AppShell sesion={sesion}>
      <EtiquetasView
        remitentesIniciales={remitentes}
        etiquetasIniciales={etiquetas}
        clientes={clientes}
        articulosEstante={articulosEstante}
        almacenesEstante={almacenesEstante}
        tabInicial={tabInicial}
        articuloPreseleccionadoId={articuloPreseleccionadoId}
        proximoCorrelativo={proximoCorrelativo}
        prellenado={prellenado}
        sedeUsuario={sesion.sedeAsignada}
        puedeOperar={sesion.puedeOperar}
        esAdmin={sesion.esAdmin}
      />
    </AppShell>
  );
}

export default function EtiquetasPage({ searchParams }: EtiquetasPageProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#f4f4f5] text-sm text-zinc-500">
          Cargando módulo de etiquetas de envío…
        </div>
      }
    >
      <EtiquetasContent searchParams={searchParams} />
    </Suspense>
  );
}
