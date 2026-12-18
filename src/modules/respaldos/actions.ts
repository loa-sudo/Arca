"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { obtenerSesionActual } from "@/lib/auth";

export async function registrarEventoRespaldoAction(datos: {
  accion: "exportar_respaldo" | "exportar_fotos_zip";
  formato: "json" | "xlsx" | "zip";
  secciones: string[];
  totalRegistros: number;
  hashSha256?: string;
}) {
  const sesion = await obtenerSesionActual();
  if (!sesion.esAdmin) {
    return {
      error: "Solo los administradores pueden registrar respaldos integrales.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("registrar_evento_respaldo", {
    p_accion: datos.accion,
    p_formato: datos.formato,
    p_secciones: datos.secciones,
    p_total_registros: datos.totalRegistros,
    p_hash_sha256: datos.hashSha256 ?? "",
  });

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/inventario/importar");
  revalidatePath("/auditoria");

  return {
    resultado: data as {
      ok: boolean;
      fecha: string;
      respaldo_completo: boolean;
    },
  };
}

export async function restaurarRespaldoAction(payload: Record<string, unknown>) {
  const sesion = await obtenerSesionActual();
  if (!sesion.esAdmin) {
    return {
      error: "Solo los administradores pueden restaurar respaldos del sistema.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("restaurar_respaldo_integral", {
    p_payload: payload as never,
  });

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/");
  revalidatePath("/movimientos");
  revalidatePath("/clientes");
  revalidatePath("/presupuestos");
  revalidatePath("/solicitudes");
  revalidatePath("/etiquetas");
  revalidatePath("/auditoria");
  revalidatePath("/inventario/importar");

  return {
    resumen: data as Record<string, number>,
  };
}

export async function marcarTutorialUsuarioAction(completado = true) {
  const sesion = await obtenerSesionActual();
  if (!sesion.id) {
    return { error: "Sesión no iniciada." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("marcar_tutorial_usuario", {
    p_completado: completado,
  });

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/");
  revalidatePath("/ayuda");

  return { ok: true };
}
