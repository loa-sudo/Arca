import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { obtenerSesionActual, verificarAccesoModulo } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { AlmacenBasico } from "@/modules/inventario/types";
import { SolicitudesView } from "@/modules/solicitudes/components/SolicitudesView";
import type {
  EstadoSolicitud,
  SolicitudItemListado,
  TipoSolicitud,
} from "@/modules/solicitudes/types";

interface SolicitudRawRow {
  id: string;
  correlativo: string;
  correlativo_profit: string;
  documento_origen: string;
  cliente_referencia: string;
  tipo: string;
  estado: string;
  motivo: string;
  fecha: string;
  resuelto_en: string | null;
  almacen_origen: { id: string; codigo: string; nombre: string } | null;
  almacen_destino: { id: string; codigo: string; nombre: string } | null;
  solicitante: { id: string; nombre: string } | null;
  aprobador: { id: string; nombre: string } | null;
  solicitudes_detalle: {
    id: string;
    articulo_id: string;
    cantidad: number;
    articulo: {
      codigo_base: string;
      descripcion: string;
      unidad: string;
    } | null;
  }[];
}

async function ContenidoSolicitudes() {
  const sesion = await obtenerSesionActual();
  verificarAccesoModulo(sesion, "solicitudes");
  const supabase = await createClient();

  const [{ data: almacenes }, { data: solicitudesRaw }, { data: clientes }] =
    await Promise.all([
      supabase
        .from("almacenes")
        .select("id, codigo, nombre, sede")
        .eq("activo", true)
        .order("codigo"),
      supabase
        .from("solicitudes")
        .select(
          `
          id,
          correlativo,
          correlativo_profit,
          documento_origen,
          cliente_referencia,
          tipo,
          estado,
          motivo,
          fecha,
          resuelto_en,
          almacen_origen:almacenes!solicitudes_almacen_origen_id_fkey(id, codigo, nombre),
          almacen_destino:almacenes!solicitudes_almacen_destino_id_fkey(id, codigo, nombre),
          solicitante:perfiles!solicitudes_solicitado_por_fkey(id, nombre),
          aprobador:perfiles!solicitudes_aprobado_por_fkey(id, nombre),
          solicitudes_detalle(
            id,
            articulo_id,
            cantidad,
            articulo:articulos(codigo_base, descripcion, unidad)
          )
        `
        )
        .order("fecha", { ascending: false })
        .limit(80),
      supabase
        .from("clientes")
        .select("nombre")
        .eq("activo", true)
        .order("nombre")
        .limit(300),
    ]);

  const lista: SolicitudItemListado[] = (
    (solicitudesRaw ?? []) as unknown as SolicitudRawRow[]
  ).map((s) => ({
    id: s.id,
    correlativo: s.correlativo,
    correlativo_profit: s.correlativo_profit ?? "",
    documento_origen: s.documento_origen ?? "",
    cliente_referencia: s.cliente_referencia ?? "",
    tipo: s.tipo as TipoSolicitud,
    estado: s.estado as EstadoSolicitud,
    motivo: s.motivo,
    fecha: s.fecha,
    resuelto_en: s.resuelto_en,
    almacen_origen: s.almacen_origen,
    almacen_destino: s.almacen_destino,
    solicitante: s.solicitante,
    aprobador: s.aprobador,
    detalles: s.solicitudes_detalle ?? [],
  }));

  const nombresClientes = (clientes ?? []).map((c) => c.nombre);

  return (
    <AppShell sesion={sesion}>
      <SolicitudesView
        almacenes={(almacenes ?? []) as AlmacenBasico[]}
        solicitudesIniciales={lista}
        clientesSugeridos={nombresClientes}
        nombreUsuarioActual={sesion.nombre}
        puedeOperar={sesion.puedeOperar}
        esAdmin={sesion.esAdmin}
      />
    </AppShell>
  );
}

export default function SolicitudesPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f4f4f5] flex items-center justify-center text-sm text-zinc-500">
          Cargando solicitudes...
        </div>
      }
    >
      <ContenidoSolicitudes />
    </Suspense>
  );
}
