"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { obtenerSesionActual } from "@/lib/auth";
import type { TipoSolicitud } from "./types";

function generarCorrelativoSolicitud(tipo: TipoSolicitud): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  const prefijo = tipo === "traslado" ? "SOL-TR" : "SOL-AJ";
  return `${prefijo}-${y}${m}${day}-${hh}${mm}${ss}`;
}

export async function crearSolicitudAction(datos: {
  tipo: TipoSolicitud;
  almacen_origen_id: string;
  almacen_destino_id?: string | null;
  documento_origen?: string;
  cliente_referencia?: string;
  motivo: string;
  items: { articulo_id: string; cantidad: number }[];
}) {
  const sesion = await obtenerSesionActual();
  if (!sesion.puedeOperar) {
    return { error: "Tu rol actual no tiene permisos para crear solicitudes." };
  }

  const motivoLimpio = datos.motivo.trim();
  if (!motivoLimpio) {
    return { error: "Debes indicar el detalle o motivo de la solicitud." };
  }

  if (!datos.almacen_origen_id) {
    return { error: "Selecciona el almacén de origen." };
  }

  if (datos.tipo === "traslado") {
    if (!datos.almacen_destino_id) {
      return { error: "Selecciona el almacén de destino para el traslado." };
    }
    if (datos.almacen_origen_id === datos.almacen_destino_id) {
      return { error: "El almacén de destino debe ser distinto al de origen." };
    }
  }

  if (!datos.items.length) {
    return { error: "Agrega al menos un artículo a la solicitud." };
  }

  for (const it of datos.items) {
    if (!Number.isInteger(it.cantidad) || it.cantidad === 0) {
      return { error: "Todas las cantidades deben ser números enteros distintos de cero." };
    }
    if (datos.tipo === "traslado" && it.cantidad < 0) {
      return { error: "En traslados, las cantidades deben ser positivas." };
    }
  }

  const supabase = await createClient();
  const correlativo = generarCorrelativoSolicitud(datos.tipo);

  const { data: solicitud, error: errSol } = await supabase
    .from("solicitudes")
    .insert({
      correlativo,
      tipo: datos.tipo,
      estado: "pendiente",
      almacen_origen_id: datos.almacen_origen_id,
      almacen_destino_id:
        datos.tipo === "traslado" ? datos.almacen_destino_id ?? null : null,
      documento_origen: (datos.documento_origen ?? "").trim(),
      cliente_referencia: (datos.cliente_referencia ?? "").trim(),
      solicitado_por: sesion.id,
      motivo: motivoLimpio,
    })
    .select("id, correlativo")
    .single();

  if (errSol || !solicitud) {
    return { error: errSol?.message ?? "No se pudo crear la solicitud." };
  }

  const filasDetalle = datos.items.map((it) => ({
    solicitud_id: solicitud.id,
    articulo_id: it.articulo_id,
    cantidad: it.cantidad,
  }));

  const { error: errDet } = await supabase
    .from("solicitudes_detalle")
    .insert(filasDetalle);

  if (errDet) {
    return { error: `Solicitud creada sin detalle: ${errDet.message}` };
  }

  revalidatePath("/solicitudes");
  return {
    solicitud: {
      id: solicitud.id,
      correlativo: solicitud.correlativo,
    },
  };
}

export async function aprobarSolicitudAction(
  solicitudId: string,
  correlativoProfit: string
) {
  const sesion = await obtenerSesionActual();
  if (!sesion.esAdmin) {
    return { error: "Solo un Administrador puede aprobar y aplicar solicitudes." };
  }

  const corr = correlativoProfit.trim();
  if (!corr) {
    return {
      error: "El correlativo asignado por Profit es obligatorio para aprobar y aplicar.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("aprobar_y_aplicar_solicitud", {
    p_solicitud_id: solicitudId,
    p_correlativo_profit: corr,
  });

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/");
  revalidatePath("/movimientos");
  revalidatePath("/reportes");
  revalidatePath("/solicitudes");

  return { resultado: data };
}

export async function rechazarSolicitudAction(
  solicitudId: string,
  motivoRechazo?: string
) {
  const sesion = await obtenerSesionActual();
  if (!sesion.esAdmin) {
    return { error: "Solo un Administrador puede rechazar solicitudes." };
  }

  const supabase = await createClient();

  const { data: actual, error: errSel } = await supabase
    .from("solicitudes")
    .select("estado, motivo")
    .eq("id", solicitudId)
    .single();

  if (errSel || !actual) {
    return { error: errSel?.message ?? "Solicitud no encontrada." };
  }

  if (actual.estado !== "pendiente") {
    return {
      error: `Solo se pueden rechazar solicitudes pendientes (estado actual: ${actual.estado}).`,
    };
  }

  const notaExtra = motivoRechazo?.trim()
    ? `${actual.motivo} | Rechazo: ${motivoRechazo.trim()}`
    : actual.motivo;

  const { error: errUpd } = await supabase
    .from("solicitudes")
    .update({
      estado: "rechazada",
      aprobado_por: sesion.id,
      resuelto_en: new Date().toISOString(),
      motivo: notaExtra,
    })
    .eq("id", solicitudId);

  if (errUpd) {
    return { error: errUpd.message };
  }

  revalidatePath("/solicitudes");
  return { ok: true };
}
