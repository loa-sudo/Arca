"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { obtenerSesionActual } from "@/lib/auth";
import type { RolUsuario } from "@/lib/permisos";
import type { CodigoSede, SedeAsignada } from "@/lib/sedes";
import type { AlmacenAdminRow } from "./types";

export async function actualizarUsuarioAction(datos: {
  usuario_id: string;
  rol: RolUsuario;
  sede_asignada?: SedeAsignada;
  activo: boolean;
  modulos_permitidos: string[] | null;
}) {
  const sesion = await obtenerSesionActual();
  if (!sesion.esAdmin) {
    return { error: "Solo un Administrador puede modificar usuarios y permisos." };
  }

  if (datos.usuario_id === sesion.id) {
    if (!datos.activo) {
      return { error: "No puedes suspender tu propia cuenta de Administrador." };
    }
    if (datos.rol !== "admin") {
      return {
        error: "No puedes quitarte el rol Administrador a ti mismo.",
      };
    }
  }

  const sedeFinal: SedeAsignada =
    datos.rol === "admin"
      ? "TODAS"
      : datos.sede_asignada ?? "TODAS";

  const supabase = await createClient();
  const { error } = await supabase
    .from("perfiles")
    .update({
      rol: datos.rol,
      sede_asignada: sedeFinal,
      activo: datos.activo,
      modulos_permitidos:
        datos.rol === "admin" ? null : datos.modulos_permitidos,
      actualizado_en: new Date().toISOString(),
    })
    .eq("id", datos.usuario_id);

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/usuarios");
  revalidatePath("/");
  revalidatePath("/movimientos");
  return { ok: true };
}

export async function guardarAlmacenAction(datos: {
  id?: string;
  codigo: string;
  nombre: string;
  sede: CodigoSede;
  activo: boolean;
}): Promise<{ error?: string; almacen?: AlmacenAdminRow }> {
  const sesion = await obtenerSesionActual();
  if (!sesion.esAdmin) {
    return { error: "Solo un Administrador puede crear o modificar almacenes." };
  }

  const codigo = datos.codigo.trim().toUpperCase();
  const nombre = datos.nombre.trim();
  if (!codigo || !nombre) {
    return { error: "El código y el nombre del almacén son obligatorios." };
  }

  const supabase = await createClient();

  if (datos.id) {
    const { data, error } = await supabase
      .from("almacenes")
      .update({
        codigo,
        nombre,
        sede: datos.sede,
        activo: datos.activo,
      })
      .eq("id", datos.id)
      .select("id, codigo, nombre, sede, activo, creado_en")
      .single();

    if (error) return { error: error.message };

    revalidatePath("/usuarios");
    revalidatePath("/");
    revalidatePath("/movimientos");
    revalidatePath("/solicitudes");
    revalidatePath("/reportes");
    revalidatePath("/etiquetas");
    return { almacen: data as unknown as AlmacenAdminRow };
  }

  const { data, error } = await supabase
    .from("almacenes")
    .insert({
      codigo,
      nombre,
      sede: datos.sede,
      activo: datos.activo,
    })
    .select("id, codigo, nombre, sede, activo, creado_en")
    .single();

  if (error) return { error: error.message };

  revalidatePath("/usuarios");
  revalidatePath("/");
  revalidatePath("/movimientos");
  revalidatePath("/solicitudes");
  revalidatePath("/reportes");
  revalidatePath("/etiquetas");
  return { almacen: data as unknown as AlmacenAdminRow };
}
