"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { obtenerSesionActual } from "@/lib/auth";
import { calcularTotales, type DatosPresupuesto } from "./types";

export async function guardarPresupuestoAction(datos: DatosPresupuesto) {
  const sesion = await obtenerSesionActual();
  if (!datos.items.length) {
    return { error: "Agrega al menos un artículo al presupuesto antes de guardarlo." };
  }

  const numero = datos.numero.trim().toUpperCase();
  if (!numero) {
    return { error: "El número de presupuesto es obligatorio." };
  }

  const totales = calcularTotales(datos);
  const supabase = await createClient();

  let presupuestoId = datos.id ?? null;

  if (presupuestoId) {
    const { error: updErr } = await supabase
      .from("presupuestos")
      .update({
        numero,
        cliente_id: datos.cliente_id || null,
        cliente_nombre: datos.cliente_nombre.trim(),
        cliente_rif: datos.cliente_rif.trim(),
        cliente_telefono: datos.cliente_telefono.trim(),
        moneda: datos.moneda,
        tasa_cambio: Math.max(0, Number(datos.tasa_cambio) || 0),
        iva_porcentaje: Math.min(100, Math.max(0, Number(datos.iva_porcentaje) || 0)),
        descuento_porcentaje: Math.min(
          100,
          Math.max(0, Number(datos.descuento_porcentaje) || 0)
        ),
        validez_dias: Math.max(0, Math.round(Number(datos.validez_dias) || 0)),
        condiciones: datos.condiciones.trim(),
        subtotal: totales.subtotal,
        descuento_monto: totales.descuento_monto,
        monto_exento: totales.monto_exento,
        base_imponible: totales.baseImponible,
        iva_monto: totales.iva_monto,
        aplicar_igtf: Boolean(datos.aplicar_igtf),
        igtf_porcentaje: Math.min(
          100,
          Math.max(0, Number(datos.igtf_porcentaje ?? 3) || 0)
        ),
        igtf_monto: totales.igtf_monto,
        total: totales.total,
        actualizado_en: new Date().toISOString(),
      })
      .eq("id", presupuestoId);

    if (updErr) {
      if (updErr.code === "23505") {
        return { error: `Ya existe otro presupuesto con el número ${numero}.` };
      }
      return { error: updErr.message };
    }

    await supabase
      .from("presupuestos_detalle")
      .delete()
      .eq("presupuesto_id", presupuestoId);
  } else {
    const { data: creado, error: insErr } = await supabase
      .from("presupuestos")
      .insert({
        numero,
        cliente_id: datos.cliente_id || null,
        cliente_nombre: datos.cliente_nombre.trim(),
        cliente_rif: datos.cliente_rif.trim(),
        cliente_telefono: datos.cliente_telefono.trim(),
        moneda: datos.moneda,
        tasa_cambio: Math.max(0, Number(datos.tasa_cambio) || 0),
        iva_porcentaje: Math.min(100, Math.max(0, Number(datos.iva_porcentaje) || 0)),
        descuento_porcentaje: Math.min(
          100,
          Math.max(0, Number(datos.descuento_porcentaje) || 0)
        ),
        validez_dias: Math.max(0, Math.round(Number(datos.validez_dias) || 0)),
        condiciones: datos.condiciones.trim(),
        subtotal: totales.subtotal,
        descuento_monto: totales.descuento_monto,
        monto_exento: totales.monto_exento,
        base_imponible: totales.baseImponible,
        iva_monto: totales.iva_monto,
        aplicar_igtf: Boolean(datos.aplicar_igtf),
        igtf_porcentaje: Math.min(
          100,
          Math.max(0, Number(datos.igtf_porcentaje ?? 3) || 0)
        ),
        igtf_monto: totales.igtf_monto,
        total: totales.total,
        usuario_id: sesion.id,
      })
      .select("id")
      .single();

    if (insErr) {
      if (insErr.code === "23505") {
        return { error: `Ya existe un presupuesto con el número ${numero}. Cambia el correlativo.` };
      }
      return { error: insErr.message };
    }
    presupuestoId = creado.id;
  }

  const detalles = datos.items.map((it, idx) => {
    const cant = Math.max(0.01, Number(it.cantidad) || 1);
    const precio = Math.max(0, Number(it.precio_unitario) || 0);
    return {
      presupuesto_id: presupuestoId!,
      articulo_id: it.articulo_id || null,
      orden: idx,
      codigo: it.codigo.trim().toUpperCase(),
      descripcion: it.descripcion.trim() || it.codigo.trim(),
      unidad: (it.unidad || "UNI").trim().toUpperCase(),
      cantidad: cant,
      precio_unitario: precio,
      aplica_iva: Boolean(it.aplica_iva),
      subtotal: Number((cant * precio).toFixed(2)),
    };
  });

  const { error: detErr } = await supabase
    .from("presupuestos_detalle")
    .insert(detalles);

  if (detErr) {
    return { error: detErr.message };
  }

  revalidatePath("/presupuestos");
  return { id: presupuestoId };
}

export async function cargarPresupuestoAction(id: string) {
  await obtenerSesionActual();
  const supabase = await createClient();

  const [{ data: cab, error: e1 }, { data: det, error: e2 }] = await Promise.all([
    supabase.from("presupuestos").select("*").eq("id", id).single(),
    supabase
      .from("presupuestos_detalle")
      .select("*")
      .eq("presupuesto_id", id)
      .order("orden", { ascending: true }),
  ]);

  if (e1 || !cab) return { error: e1?.message || "Presupuesto no encontrado." };
  if (e2) return { error: e2.message };

  const fecha = new Date(cab.creado_en).toLocaleDateString("es-VE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

  const datos: DatosPresupuesto = {
    id: cab.id,
    numero: cab.numero,
    fecha,
    cliente_id: cab.cliente_id,
    cliente_nombre: cab.cliente_nombre,
    cliente_rif: cab.cliente_rif,
    cliente_telefono: cab.cliente_telefono,
    moneda: (cab.moneda === "BS" ? "BS" : "USD"),
    tasa_cambio: Number(cab.tasa_cambio) || 0,
    iva_porcentaje: Number(cab.iva_porcentaje) || 0,
    aplicar_igtf: Boolean(cab.aplicar_igtf),
    igtf_porcentaje: Number(cab.igtf_porcentaje ?? 3) || 3,
    descuento_porcentaje: Number(cab.descuento_porcentaje) || 0,
    validez_dias: Number(cab.validez_dias) || 5,
    condiciones: cab.condiciones,
    items: (det ?? []).map((d) => ({
      localId: d.id,
      articulo_id: d.articulo_id,
      codigo: d.codigo,
      descripcion: d.descripcion,
      unidad: d.unidad,
      cantidad: Number(d.cantidad),
      precio_unitario: Number(d.precio_unitario),
      aplica_iva: Boolean(d.aplica_iva),
    })),
  };

  return { datos };
}

export async function eliminarPresupuestoAction(id: string) {
  await obtenerSesionActual();
  const supabase = await createClient();
  const { error } = await supabase.from("presupuestos").delete().eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/presupuestos");
  return { ok: true };
}

export async function actualizarPreciosLoteAction(datos: {
  items: { codigo_base: string; descripcion: string; precio_ref: number }[];
  crear_faltantes: boolean;
  tasa_bcv?: number;
  fecha_lista_precios?: string;
}) {
  const sesion = await obtenerSesionActual();
  if (!sesion.puedeOperar) {
    return { error: "No tienes permisos para actualizar precios del catálogo." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("actualizar_precios_lote", {
    p_items: datos.items as unknown as never,
    p_crear_faltantes: datos.crear_faltantes,
  });

  if (error) return { error: error.message };

  if (datos.tasa_bcv && Number(datos.tasa_bcv) > 0) {
    await supabase.from("configuracion_fiscal").upsert(
      {
        id: 1,
        tasa_bcv: Number(datos.tasa_bcv),
        fecha_lista_precios: (datos.fecha_lista_precios || "").trim(),
        actualizado_en: new Date().toISOString(),
      },
      { onConflict: "id" }
    );
  }

  revalidatePath("/");
  revalidatePath("/presupuestos");
  revalidatePath("/presupuestos/precios");
  return {
    resultado: data as {
      actualizados: number;
      creados: number;
      no_encontrados: number;
      muestra_no_encontrados: string[];
    },
  };
}

export async function actualizarIvaArticuloAction(
  articuloId: string,
  aplicaIva: boolean
) {
  const sesion = await obtenerSesionActual();
  if (!sesion.puedeOperar) {
    return { error: "No tienes permisos para cambiar la marca de IVA." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("articulos")
    .update({ aplica_iva: Boolean(aplicaIva) })
    .eq("id", articuloId);

  if (error) return { error: error.message };

  revalidatePath("/");
  revalidatePath("/presupuestos");
  revalidatePath("/presupuestos/precios");
  return { ok: true };
}

export async function actualizarPrecioIndividualAction(
  articuloId: string,
  precioRef: number
) {
  const sesion = await obtenerSesionActual();
  if (!sesion.puedeOperar) {
    return { error: "No tienes permisos para editar precios." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("articulos")
    .update({ precio_ref: Math.max(0, Number(precioRef) || 0) })
    .eq("id", articuloId);

  if (error) return { error: error.message };

  revalidatePath("/");
  revalidatePath("/presupuestos");
  revalidatePath("/presupuestos/precios");
  return { ok: true };
}
