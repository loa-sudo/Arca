import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  tieneAccesoModulo,
  type ModuloId,
  type RolUsuario,
} from "@/lib/permisos";
import type { SedeAsignada } from "@/lib/sedes";

export type { RolUsuario, SedeAsignada };

export interface SesionUsuario {
  id: string;
  email: string;
  nombre: string;
  rol: RolUsuario;
  sedeAsignada: SedeAsignada;
  puedeOperar: boolean;
  esAdmin: boolean;
  modulosPermitidos: string[] | null;
  tutorialCompletado: boolean;
  ultimoRespaldoEn: string | null;
}

export async function obtenerSesionActual(): Promise<SesionUsuario> {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  const userId = claims?.sub;

  if (!userId) {
    redirect("/login");
  }

  const { data: perfil } = await supabase
    .from("perfiles")
    .select(
      "nombre, rol, activo, modulos_permitidos, sede_asignada, tutorial_completado"
    )
    .eq("id", userId)
    .single();

  if (!perfil || perfil.activo !== true) {
    redirect("/pendiente");
  }

  const rol = (perfil.rol ?? "consulta") as RolUsuario;
  const sedeRaw = perfil.sede_asignada;
  const sedeAsignada: SedeAsignada =
    rol === "admin"
      ? "TODAS"
      : sedeRaw === "S01" || sedeRaw === "S02" || sedeRaw === "TODAS"
      ? sedeRaw
      : "TODAS";

  let ultimoRespaldoEn: string | null = null;
  if (rol === "admin") {
    const { data: cfg } = await supabase
      .from("configuracion_fiscal")
      .select("ultimo_respaldo_en")
      .eq("id", 1)
      .maybeSingle();
    ultimoRespaldoEn = cfg?.ultimo_respaldo_en ?? null;
  }

  return {
    id: userId,
    email: typeof claims?.email === "string" ? claims.email : "",
    nombre: perfil.nombre || "Usuario",
    rol,
    sedeAsignada,
    puedeOperar: rol === "admin" || rol === "almacenista",
    esAdmin: rol === "admin",
    modulosPermitidos: Array.isArray(perfil.modulos_permitidos)
      ? perfil.modulos_permitidos
      : null,
    tutorialCompletado: Boolean(perfil.tutorial_completado),
    ultimoRespaldoEn,
  };
}

export function verificarAccesoModulo(
  sesion: SesionUsuario,
  modulo: ModuloId
): void {
  if (!tieneAccesoModulo(sesion.rol, sesion.modulosPermitidos, modulo)) {
    redirect("/");
  }
}
