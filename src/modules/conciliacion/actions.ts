"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { obtenerSesionActual } from "@/lib/auth";
import type { ResumenConciliacion } from "./types";

export async function guardarConciliacionAction(datos: {
  almacen_id: string | null;
  fecha_reporte: string;
  archivo_nombre: string;
  resumen: ResumenConciliacion;
  negativos_fiscales: {
    codigo: string;
    descripcion: string;
    profit_fiscal: number;
    profit_no_fiscal: number | null;
    profit: number;
    sistema: number;
  }[];
}) {
  const sesion = await obtenerSesionActual();
  if (!sesion.puedeOperar) {
    return { error: "Tu rol actual no tiene permisos para guardar conciliaciones." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("conciliaciones_profit")
    .insert({
      almacen_id: datos.almacen_id,
      usuario_id: sesion.id,
      fecha_reporte: datos.fecha_reporte,
      archivo_nombre: datos.archivo_nombre,
      resumen: datos.resumen as unknown as never,
      negativos_fiscales: datos.negativos_fiscales as unknown as never,
    })
    .select("id")
    .single();

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/conciliacion");
  return { id: data.id };
}
