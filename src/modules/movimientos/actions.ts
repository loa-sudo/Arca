"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { obtenerSesionActual } from "@/lib/auth";
import type { TipoDocumentoMovimiento, TipoMovimiento } from "./types";

export async function registrarMovimientoCarritoAction(datos: {
  tipo: TipoMovimiento;
  tipo_documento?: TipoDocumentoMovimiento;
  almacen_origen_id: string;
  almacen_destino_id?: string | null;
  cliente_id?: string | null;
  correlativo_profit: string;
  nota: string;
  items: { articulo_id: string; cantidad: number }[];
}) {
  const sesion = await obtenerSesionActual();
  if (!sesion.puedeOperar) {
    return { error: "Tu rol actual no tiene permisos para mover inventario." };
  }

  if (!datos.items.length) {
    return { error: "El carrito está vacío. Agrega al menos un artículo." };
  }

  const supabase = await createClient();

  const { data: almOrigen } = await supabase
    .from("almacenes")
    .select("codigo, sede")
    .eq("id", datos.almacen_origen_id)
    .maybeSingle();

  if (
    !sesion.esAdmin &&
    sesion.sedeAsignada !== "TODAS" &&
    almOrigen?.sede &&
    almOrigen.sede !== sesion.sedeAsignada
  ) {
    return {
      error: `Tu usuario está asignado a la sede ${sesion.sedeAsignada} y no puede registrar movimientos desde ${almOrigen.codigo} (${almOrigen.sede}).`,
    };
  }

  const tipoDocPorDefecto: TipoDocumentoMovimiento =
    datos.tipo_documento ??
    (datos.tipo === "traslado"
      ? "traslado"
      : datos.tipo === "ajuste"
      ? "ajuste"
      : datos.tipo === "salida"
      ? "factura"
      : "otro");

  const { data, error } = await supabase.rpc("registrar_movimiento_carrito_v2", {
    p_tipo: datos.tipo,
    p_almacen_origen_id: datos.almacen_origen_id,
    p_almacen_destino_id:
      datos.tipo === "traslado" && datos.almacen_destino_id
        ? datos.almacen_destino_id
        : undefined,
    p_cliente_id: datos.cliente_id || undefined,
    p_correlativo_profit: datos.correlativo_profit.trim(),
    p_nota: datos.nota.trim(),
    p_items: datos.items as unknown as never,
    p_tipo_documento: tipoDocPorDefecto,
  });

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/");
  revalidatePath("/movimientos");
  revalidatePath("/auditoria");
  for (const it of datos.items.slice(0, 15)) {
    revalidatePath(`/inventario/${it.articulo_id}`);
  }

  return {
    resultado: data as {
      movimiento_id: string;
      total_items: number;
      total_unidades: number;
    },
  };
}

export async function cambiarDocumentoMovimientoAction(datos: {
  movimiento_id: string;
  nuevo_tipo_documento: TipoDocumentoMovimiento;
  nuevo_correlativo: string;
  motivo: string;
}) {
  const sesion = await obtenerSesionActual();
  if (!sesion.esAdmin) {
    return {
      error:
        "Solo los administradores pueden cambiar el tipo de documento o correlativo.",
    };
  }

  const motivo = datos.motivo.trim();
  if (motivo.length < 3) {
    return { error: "Debes indicar un motivo claro (mínimo 3 caracteres)." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("cambiar_documento_movimiento", {
    p_movimiento_id: datos.movimiento_id,
    p_nuevo_tipo_documento: datos.nuevo_tipo_documento,
    p_nuevo_correlativo: datos.nuevo_correlativo.trim(),
    p_motivo: motivo,
  });

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/movimientos");
  revalidatePath("/auditoria");

  return {
    resultado: data as {
      movimiento_id: string;
      tipo_documento: TipoDocumentoMovimiento;
      correlativo_profit: string;
      documento_anterior: string;
    },
  };
}

export async function anularMovimientoAdminAction(datos: {
  movimiento_id: string;
  motivo: string;
}) {
  const sesion = await obtenerSesionActual();
  if (!sesion.esAdmin) {
    return {
      error: "Solo los administradores pueden anular movimientos de inventario.",
    };
  }

  const motivo = datos.motivo.trim();
  if (motivo.length < 5) {
    return {
      error: "Debes indicar un motivo detallado para anular (mínimo 5 caracteres).",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("anular_movimiento_admin", {
    p_movimiento_id: datos.movimiento_id,
    p_motivo: motivo,
  });

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/");
  revalidatePath("/movimientos");
  revalidatePath("/reportes");
  revalidatePath("/auditoria");

  return {
    resultado: data as {
      movimiento_id: string;
      total_items: number;
      total_unidades: number;
      etiquetas_vinculadas: number;
    },
  };
}
