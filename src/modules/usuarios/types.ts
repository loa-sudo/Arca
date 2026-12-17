import type { RolUsuario } from "@/lib/permisos";
import type { CodigoSede, SedeAsignada } from "@/lib/sedes";

export interface UsuarioPerfilRow {
  id: string;
  nombre: string;
  email: string;
  rol: RolUsuario;
  sede_asignada: SedeAsignada;
  activo: boolean;
  modulos_permitidos: string[] | null;
  creado_en: string;
}

export interface AlmacenAdminRow {
  id: string;
  codigo: string;
  nombre: string;
  sede: CodigoSede;
  activo: boolean;
  creado_en: string;
}
