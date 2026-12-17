"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { obtenerSesionActual } from "@/lib/auth";
import type { ClienteInput } from "./types";

export async function crearClienteAction(datos: ClienteInput) {
  const sesion = await obtenerSesionActual();
  if (!sesion.puedeOperar) {
    return { error: "No tienes permisos para crear clientes." };
  }

  const nombre = datos.nombre.trim();
  if (!nombre) {
    return { error: "El nombre o razón social del cliente es obligatorio." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("clientes")
    .insert({
      rif_cedula: datos.rif_cedula.trim().toUpperCase(),
      nombre,
      telefono: datos.telefono.trim(),
      ciudad: datos.ciudad.trim(),
      direccion: datos.direccion.trim(),
      activo: true,
    })
    .select("id, rif_cedula, nombre, telefono, ciudad, direccion, activo, creado_en")
    .single();

  if (error) return { error: error.message };

  revalidatePath("/clientes");
  revalidatePath("/movimientos");
  revalidatePath("/presupuestos");
  return { cliente: data };
}

export async function actualizarClienteAction(id: string, datos: ClienteInput) {
  const sesion = await obtenerSesionActual();
  if (!sesion.puedeOperar) {
    return { error: "No tienes permisos para editar clientes." };
  }

  const nombre = datos.nombre.trim();
  if (!nombre) {
    return { error: "El nombre del cliente es obligatorio." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("clientes")
    .update({
      rif_cedula: datos.rif_cedula.trim().toUpperCase(),
      nombre,
      telefono: datos.telefono.trim(),
      ciudad: datos.ciudad.trim(),
      direccion: datos.direccion.trim(),
      actualizado_en: new Date().toISOString(),
    })
    .eq("id", id);

  if (error) return { error: error.message };

  revalidatePath("/clientes");
  revalidatePath("/movimientos");
  revalidatePath("/presupuestos");
  return { ok: true };
}

export async function cambiarEstadoClienteAction(id: string, activo: boolean) {
  const sesion = await obtenerSesionActual();
  if (!sesion.puedeOperar) {
    return { error: "No tienes permisos para archivar o restaurar clientes." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("clientes")
    .update({ activo, actualizado_en: new Date().toISOString() })
    .eq("id", id);

  if (error) return { error: error.message };

  revalidatePath("/clientes");
  revalidatePath("/movimientos");
  return { ok: true };
}

export async function importarClientesLoteAction(items: ClienteInput[]) {
  const sesion = await obtenerSesionActual();
  if (!sesion.puedeOperar) {
    return { error: "No tienes permisos para importar clientes." };
  }

  const limpios = items
    .map((c) => ({
      rif_cedula: c.rif_cedula.trim().toUpperCase(),
      nombre: c.nombre.trim(),
      telefono: c.telefono.trim(),
      ciudad: c.ciudad.trim(),
      direccion: c.direccion.trim(),
      activo: true,
    }))
    .filter((c) => c.nombre.length > 0);

  if (!limpios.length) {
    return { error: "No se encontraron clientes válidos para importar." };
  }

  const supabase = await createClient();
  const { data: existentes } = await supabase
    .from("clientes")
    .select("nombre, rif_cedula");

  const setRif = new Set(
    (existentes ?? [])
      .map((e) => e.rif_cedula.trim().toUpperCase())
      .filter(Boolean)
  );
  const setNom = new Set(
    (existentes ?? []).map((e) => e.nombre.trim().toLowerCase())
  );

  const nuevos = limpios.filter((c) => {
    if (c.rif_cedula && setRif.has(c.rif_cedula)) return false;
    if (setNom.has(c.nombre.toLowerCase())) return false;
    if (c.rif_cedula) setRif.add(c.rif_cedula);
    setNom.add(c.nombre.toLowerCase());
    return true;
  });

  if (nuevos.length > 0) {
    const { error } = await supabase.from("clientes").insert(nuevos);
    if (error) return { error: error.message };
  }

  revalidatePath("/clientes");
  revalidatePath("/movimientos");
  revalidatePath("/presupuestos");
  return {
    creados: nuevos.length,
    omitidos: limpios.length - nuevos.length,
  };
}
