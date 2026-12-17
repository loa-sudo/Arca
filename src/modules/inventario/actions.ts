"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { obtenerSesionActual } from "@/lib/auth";
import type { FilaImportacion } from "./types";
import type {
  AlmacenLibro,
  ArticuloLibro,
  MovimientoLibro,
} from "./parser-libro-historico";

export async function crearArticuloAction(datos: {
  codigo_base: string;
  descripcion: string;
  nombres_alternos?: string;
  caracteristicas?: string;
  observaciones?: string;
  precio_ref?: number;
  unidad?: string;
  almacen_id?: string;
  cantidad_inicial?: number;
  ubicacion?: string;
  stock_minimo?: number;
}) {
  const sesion = await obtenerSesionActual();
  if (!sesion.puedeOperar) {
    return { error: "Tu rol actual (Consulta) no tiene permisos para crear artículos." };
  }

  const codigo = datos.codigo_base.trim().toUpperCase().replace(/-F$/, "");
  const descripcion = datos.descripcion.trim();
  if (!codigo || !descripcion) {
    return { error: "El código y la descripción son obligatorios." };
  }

  const supabase = await createClient();
  const { data: creado, error } = await supabase
    .from("articulos")
    .insert({
      codigo_base: codigo,
      descripcion,
      nombres_alternos: (datos.nombres_alternos ?? "").trim(),
      caracteristicas: (datos.caracteristicas ?? "").trim(),
      observaciones: (datos.observaciones ?? "").trim(),
      precio_ref: Math.max(0, Number(datos.precio_ref ?? 0)),
      unidad: (datos.unidad ?? "UNI").trim().toUpperCase() || "UNI",
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") {
      return { error: `Ya existe un artículo con el código ${codigo}.` };
    }
    return { error: error.message };
  }

  if (datos.almacen_id && creado?.id) {
    await supabase.from("stock_almacen").upsert(
      {
        articulo_id: creado.id,
        almacen_id: datos.almacen_id,
        cantidad: Math.round(Number(datos.cantidad_inicial ?? 0)),
        ubicacion: (datos.ubicacion ?? "").trim(),
        stock_minimo: Math.max(0, Math.round(Number(datos.stock_minimo ?? 0))),
      },
      { onConflict: "articulo_id,almacen_id" }
    );
  }

  revalidatePath("/");
  return { id: creado.id };
}

export async function actualizarArticuloAction(
  articuloId: string,
  datos: {
    codigo_base?: string;
    descripcion: string;
    nombres_alternos: string;
    caracteristicas: string;
    observaciones: string;
    precio_ref: number;
    unidad: string;
    imagen_url?: string | null;
  }
) {
  const sesion = await obtenerSesionActual();
  if (!sesion.puedeOperar) {
    return { error: "No tienes permisos para editar artículos." };
  }

  const supabase = await createClient();
  const actualizacion: {
    codigo_base?: string;
    descripcion: string;
    nombres_alternos: string;
    caracteristicas: string;
    observaciones: string;
    precio_ref: number;
    unidad: string;
    imagen_url?: string | null;
  } = {
    descripcion: datos.descripcion.trim(),
    nombres_alternos: datos.nombres_alternos.trim(),
    caracteristicas: datos.caracteristicas.trim(),
    observaciones: datos.observaciones.trim(),
    precio_ref: Math.max(0, Number(datos.precio_ref ?? 0)),
    unidad: datos.unidad.trim().toUpperCase() || "UNI",
  };

  if (datos.codigo_base !== undefined && sesion.esAdmin) {
    const codLimpio = datos.codigo_base.trim().toUpperCase().replace(/-F$/, "");
    if (!codLimpio) {
      return { error: "El código base no puede estar vacío." };
    }
    actualizacion.codigo_base = codLimpio;
  }

  if (datos.imagen_url !== undefined) {
    actualizacion.imagen_url = datos.imagen_url;
  }

  const { error } = await supabase
    .from("articulos")
    .update(actualizacion)
    .eq("id", articuloId);

  if (error) {
    if (error.code === "23505") {
      return { error: `Ya existe otro artículo con el código ${actualizacion.codigo_base}.` };
    }
    return { error: error.message };
  }

  revalidatePath("/");
  revalidatePath(`/inventario/${articuloId}`);
  return { ok: true };
}

export async function cambiarEstadoArticulosAction(
  ids: string[],
  activo: boolean
) {
  const sesion = await obtenerSesionActual();
  if (!sesion.puedeOperar) {
    return { error: "No tienes permisos para archivar o restaurar artículos." };
  }
  if (!ids.length) {
    return { error: "No se seleccionó ningún artículo." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("articulos")
    .update({ activo })
    .in("id", ids);

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/");
  for (const id of ids.slice(0, 10)) {
    revalidatePath(`/inventario/${id}`);
  }
  return { actualizados: ids.length };
}

export async function eliminarArticulosAction(ids: string[]) {
  const sesion = await obtenerSesionActual();
  if (!sesion.esAdmin) {
    return { error: "Solo un Administrador puede eliminar artículos definitivamente." };
  }
  if (!ids.length) {
    return { error: "No se seleccionó ningún artículo." };
  }

  const supabase = await createClient();

  const [{ data: conMovs }, { data: conSols }] = await Promise.all([
    supabase
      .from("movimientos_detalle")
      .select("articulo_id")
      .in("articulo_id", ids),
    supabase
      .from("solicitudes_detalle")
      .select("articulo_id")
      .in("articulo_id", ids),
  ]);

  const protegidos = new Set<string>([
    ...(conMovs ?? []).map((r) => r.articulo_id),
    ...(conSols ?? []).map((r) => r.articulo_id),
  ]);

  const paraEliminar = ids.filter((id) => !protegidos.has(id));
  const paraArchivar = ids.filter((id) => protegidos.has(id));

  if (paraEliminar.length > 0) {
    const { error } = await supabase
      .from("articulos")
      .delete()
      .in("id", paraEliminar);
    if (error) {
      return { error: error.message };
    }
  }

  if (paraArchivar.length > 0) {
    const { error } = await supabase
      .from("articulos")
      .update({ activo: false })
      .in("id", paraArchivar);
    if (error) {
      return { error: error.message };
    }
  }

  revalidatePath("/");
  return {
    eliminados: paraEliminar.length,
    archivadosPorHistorial: paraArchivar.length,
  };
}

export async function guardarStockAlmacenAction(datos: {
  articulo_id: string;
  almacen_id: string;
  ubicacion: string;
  stock_minimo: number;
  cantidad?: number;
}) {
  const sesion = await obtenerSesionActual();
  if (!sesion.puedeOperar) {
    return { error: "No tienes permisos para editar ubicaciones o mínimos." };
  }

  const supabase = await createClient();
  const { data: actual } = await supabase
    .from("stock_almacen")
    .select("cantidad")
    .eq("articulo_id", datos.articulo_id)
    .eq("almacen_id", datos.almacen_id)
    .maybeSingle();

  const cantidadFinal =
    datos.cantidad !== undefined && sesion.esAdmin
      ? Math.round(Number(datos.cantidad))
      : actual?.cantidad ?? 0;

  const { error } = await supabase.from("stock_almacen").upsert(
    {
      articulo_id: datos.articulo_id,
      almacen_id: datos.almacen_id,
      cantidad: cantidadFinal,
      ubicacion: datos.ubicacion.trim(),
      stock_minimo: Math.max(0, Math.round(Number(datos.stock_minimo ?? 0))),
      actualizado_en: new Date().toISOString(),
    },
    { onConflict: "articulo_id,almacen_id" }
  );

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/");
  revalidatePath(`/inventario/${datos.articulo_id}`);
  return { ok: true };
}

export async function importarLoteAction(datos: {
  almacen_id: string;
  items: FilaImportacion[];
  actualizar_stock: boolean;
}) {
  const sesion = await obtenerSesionActual();
  if (!sesion.puedeOperar) {
    return { error: "No tienes permisos para importar catálogos." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("importar_catalogo_lote", {
    p_almacen_id: datos.almacen_id,
    p_items: datos.items as unknown as never,
    p_actualizar_stock: datos.actualizar_stock,
  });

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/");
  return { resultado: data as { creados: number; actualizados: number } };
}

export async function importarLibroHistoricoLoteAction(datos: {
  almacenes?: AlmacenLibro[];
  articulos?: ArticuloLibro[];
  movimientos?: MovimientoLibro[];
  actualizar_stock: boolean;
}) {
  const sesion = await obtenerSesionActual();
  if (!sesion.puedeOperar) {
    return { error: "No tienes permisos para importar datos del libro." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("importar_libro_historico", {
    p_almacenes: (datos.almacenes ?? []) as unknown as never,
    p_articulos: (datos.articulos ?? []) as unknown as never,
    p_movimientos: (datos.movimientos ?? []) as unknown as never,
    p_actualizar_stock: datos.actualizar_stock,
  });

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/");
  return {
    resultado: data as {
      almacenes: number;
      articulos_creados: number;
      articulos_actualizados: number;
      fotos_procesadas: number;
      movimientos_creados: number;
      movimientos_omitidos: number;
      detalles_creados: number;
    },
  };
}
