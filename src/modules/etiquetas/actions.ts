"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { obtenerSesionActual } from "@/lib/auth";
import type {
  EstadoEnvio,
  EtiquetaEnvioRow,
  FormatoEtiquetaId,
  PerfilRemitenteRow,
  TipoEnvio,
} from "./types";

export interface CrearEtiquetaInput {
  tipo_envio: TipoEnvio;
  agencia: string;
  pedido: string;
  movimiento_id: string | null;
  cliente_id: string | null;
  fecha: string;
  peso: string;
  bultos: number;
  rem_nombre: string;
  rem_rif: string;
  rem_telefono: string;
  rem_direccion: string;
  dest_nombre: string;
  dest_cedula: string;
  dest_telefono: string;
  dest_ciudad: string;
  dest_direccion: string;
  nota: string;
  formato: FormatoEtiquetaId;
  fragil: boolean;
  lado_arriba: boolean;
  mostrar_qr: boolean;
  qr_url: string;
  mostrar_barcode: boolean;
  guardarEnClientes?: boolean;
}

export async function crearEtiquetaAction(input: CrearEtiquetaInput): Promise<{
  error?: string;
  etiqueta?: EtiquetaEnvioRow;
}> {
  const sesion = await obtenerSesionActual();
  if (!sesion || !sesion.puedeOperar) {
    return { error: "No tienes permisos para emitir etiquetas de envío." };
  }

  const destNombre = input.dest_nombre.trim();
  if (!destNombre) {
    return { error: "El nombre del destinatario es obligatorio." };
  }

  const supabase = await createClient();
  let clienteIdFinal = input.cliente_id || null;

  // Opcional: guardar destinatario nuevo directamente en el catálogo compartido de clientes
  if (input.guardarEnClientes && !clienteIdFinal) {
    const { data: nuevoCli } = await supabase
      .from("clientes")
      .insert({
        nombre: destNombre,
        rif_cedula: input.dest_cedula.trim().toUpperCase(),
        telefono: input.dest_telefono.trim(),
        ciudad: input.dest_ciudad.trim(),
        direccion: input.dest_direccion.trim(),
        activo: true,
      })
      .select("id")
      .maybeSingle();

    if (nuevoCli?.id) {
      clienteIdFinal = nuevoCli.id;
    }
  }

  const { data, error } = await supabase.rpc("crear_etiqueta_envio", {
    p_tipo_envio: input.tipo_envio,
    p_agencia: input.agencia,
    p_pedido: input.pedido,
    p_movimiento_id: input.movimiento_id ?? undefined,
    p_cliente_id: clienteIdFinal ?? undefined,
    p_fecha: input.fecha || undefined,
    p_peso: input.peso,
    p_bultos: Math.max(1, Math.min(99, Number(input.bultos) || 1)),
    p_rem_nombre: input.rem_nombre,
    p_rem_rif: input.rem_rif,
    p_rem_telefono: input.rem_telefono,
    p_rem_direccion: input.rem_direccion,
    p_dest_nombre: destNombre,
    p_dest_cedula: input.dest_cedula,
    p_dest_telefono: input.dest_telefono,
    p_dest_ciudad: input.dest_ciudad,
    p_dest_direccion: input.dest_direccion,
    p_nota: input.nota,
    p_formato: input.formato,
    p_fragil: input.fragil,
    p_lado_arriba: input.lado_arriba,
    p_mostrar_qr: input.mostrar_qr,
    p_qr_url: input.qr_url,
    p_mostrar_barcode: input.mostrar_barcode,
  });

  if (error || !data) {
    return {
      error: error?.message || "No se pudo registrar la etiqueta en la base de datos.",
    };
  }

  revalidatePath("/etiquetas");
  if (input.guardarEnClientes) revalidatePath("/clientes");
  return { etiqueta: data as unknown as EtiquetaEnvioRow };
}

export async function actualizarEstadoEtiquetasAction(
  ids: string[],
  estado: EstadoEnvio
): Promise<{ error?: string }> {
  const sesion = await obtenerSesionActual();
  if (!sesion || !sesion.puedeOperar) {
    return { error: "No tienes permisos para actualizar estados de envío." };
  }
  if (!ids.length) return { error: "Selecciona al menos una etiqueta." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("etiquetas_envio")
    .update({ estado, actualizado_en: new Date().toISOString() })
    .in("id", ids);

  if (error) return { error: error.message };
  revalidatePath("/etiquetas");
  return {};
}

export async function duplicarEtiquetaAction(id: string): Promise<{
  error?: string;
  etiqueta?: EtiquetaEnvioRow;
}> {
  const sesion = await obtenerSesionActual();
  if (!sesion || !sesion.puedeOperar) {
    return { error: "No tienes permisos para duplicar etiquetas." };
  }

  const supabase = await createClient();
  const { data: orig, error: errOrig } = await supabase
    .from("etiquetas_envio")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (errOrig || !orig) {
    return { error: "No se encontró la etiqueta original." };
  }

  const { data, error } = await supabase.rpc("crear_etiqueta_envio", {
    p_tipo_envio: orig.tipo_envio,
    p_agencia: orig.agencia,
    p_pedido: orig.pedido,
    p_movimiento_id: orig.movimiento_id ?? undefined,
    p_cliente_id: orig.cliente_id ?? undefined,
    p_fecha: new Date().toISOString().slice(0, 10),
    p_peso: orig.peso,
    p_bultos: orig.bultos,
    p_rem_nombre: orig.rem_nombre,
    p_rem_rif: orig.rem_rif,
    p_rem_telefono: orig.rem_telefono,
    p_rem_direccion: orig.rem_direccion,
    p_dest_nombre: orig.dest_nombre,
    p_dest_cedula: orig.dest_cedula,
    p_dest_telefono: orig.dest_telefono,
    p_dest_ciudad: orig.dest_ciudad,
    p_dest_direccion: orig.dest_direccion,
    p_nota: orig.nota,
    p_formato: orig.formato,
    p_fragil: orig.fragil,
    p_lado_arriba: orig.lado_arriba,
    p_mostrar_qr: orig.mostrar_qr,
    p_qr_url: orig.qr_url,
    p_mostrar_barcode: orig.mostrar_barcode,
  });

  if (error || !data) {
    return { error: error?.message || "No se pudo duplicar la etiqueta." };
  }

  revalidatePath("/etiquetas");
  return { etiqueta: data as unknown as EtiquetaEnvioRow };
}

export async function moverPapeleraEtiquetaAction(
  ids: string[],
  eliminado: boolean
): Promise<{ error?: string }> {
  const sesion = await obtenerSesionActual();
  if (!sesion || !sesion.puedeOperar) {
    return { error: "No tienes permisos para modificar la papelera." };
  }
  if (!ids.length) return { error: "Selecciona al menos una etiqueta." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("etiquetas_envio")
    .update({ eliminado, actualizado_en: new Date().toISOString() })
    .in("id", ids);

  if (error) return { error: error.message };
  revalidatePath("/etiquetas");
  return {};
}

export async function eliminarDefinitivoEtiquetaAction(
  id: string
): Promise<{ error?: string }> {
  const sesion = await obtenerSesionActual();
  if (!sesion || !sesion.esAdmin) {
    return { error: "Solo un administrador puede eliminar etiquetas definitivamente." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("etiquetas_envio")
    .delete()
    .eq("id", id);

  if (error) return { error: error.message };
  revalidatePath("/etiquetas");
  return {};
}

export interface GuardarRemitenteInput {
  id?: string;
  etiqueta: string;
  nombre: string;
  rif: string;
  telefono: string;
  direccion: string;
  qr_url: string;
  es_default: boolean;
}

export async function guardarPerfilRemitenteAction(
  input: GuardarRemitenteInput
): Promise<{ error?: string; perfil?: PerfilRemitenteRow }> {
  const sesion = await obtenerSesionActual();
  if (!sesion || !sesion.puedeOperar) {
    return { error: "No tienes permisos para editar perfiles de remitente." };
  }

  const etiqueta = input.etiqueta.trim();
  const nombre = input.nombre.trim();
  if (!etiqueta || !nombre) {
    return { error: "El nombre del perfil y la razón social son obligatorios." };
  }

  const supabase = await createClient();

  if (input.es_default) {
    await supabase
      .from("perfiles_remitente")
      .update({ es_default: false })
      .neq("id", input.id || "00000000-0000-0000-0000-000000000000");
  }

  if (input.id) {
    const { data, error } = await supabase
      .from("perfiles_remitente")
      .update({
        etiqueta,
        nombre,
        rif: input.rif.trim().toUpperCase(),
        telefono: input.telefono.trim(),
        direccion: input.direccion.trim(),
        qr_url: input.qr_url.trim(),
        es_default: input.es_default,
        actualizado_en: new Date().toISOString(),
      })
      .eq("id", input.id)
      .select("*")
      .single();

    if (error) return { error: error.message };
    revalidatePath("/etiquetas");
    return { perfil: data as unknown as PerfilRemitenteRow };
  }

  const { data, error } = await supabase
    .from("perfiles_remitente")
    .insert({
      etiqueta,
      nombre,
      rif: input.rif.trim().toUpperCase(),
      telefono: input.telefono.trim(),
      direccion: input.direccion.trim(),
      qr_url: input.qr_url.trim(),
      es_default: input.es_default,
      activo: true,
    })
    .select("*")
    .single();

  if (error) return { error: error.message };
  revalidatePath("/etiquetas");
  return { perfil: data as unknown as PerfilRemitenteRow };
}

export async function eliminarPerfilRemitenteAction(
  id: string
): Promise<{ error?: string }> {
  const sesion = await obtenerSesionActual();
  if (!sesion || !sesion.esAdmin) {
    return { error: "Solo un administrador puede eliminar perfiles de remitente." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("perfiles_remitente")
    .delete()
    .eq("id", id);

  if (error) return { error: error.message };
  revalidatePath("/etiquetas");
  return {};
}
