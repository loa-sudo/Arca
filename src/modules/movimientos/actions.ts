"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { obtenerSesionActual } from "@/lib/auth";
import type { TipoMovimiento } from "./types";

export async function registrarMovimientoCarritoAction(datos: {
  tipo: TipoMovimiento;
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

  const { data, error } = await supabase.rpc("registrar_movimiento_carrito", {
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
  });

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/");
  revalidatePath("/movimientos");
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
