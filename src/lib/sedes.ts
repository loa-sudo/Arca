import type { RolUsuario } from "./permisos";

export type CodigoSede = "S01" | "S02";
export type SedeAsignada = "S01" | "S02" | "TODAS";

export const SEDES_INFO: Record<
  CodigoSede,
  { codigo: CodigoSede; nombre: string; nombreCorto: string }
> = {
  S01: {
    codigo: "S01",
    nombre: "Sede Principal",
    nombreCorto: "Principal (S01)",
  },
  S02: {
    codigo: "S02",
    nombre: "Sucursal 2",
    nombreCorto: "Sucursal 2 (S02)",
  },
};

export const OPCIONES_SEDE_USUARIO: {
  id: SedeAsignada;
  etiqueta: string;
  detalle: string;
}[] = [
  {
    id: "S01",
    etiqueta: "S01 · Sede Principal",
    detalle: "Sede principal (almacenes S011, S013, S014, S016)",
  },
  {
    id: "S02",
    etiqueta: "S02 · Sucursal 2",
    detalle: "Sucursal secundaria (almacenes S021, S023, S024, S026)",
  },
  {
    id: "TODAS",
    etiqueta: "TODAS · Ambas sedes",
    detalle: "Acceso operativo compartido en S01 y S02",
  },
];

export function etiquetaSede(sede: string | null | undefined): string {
  if (sede === "S02") return "Sucursal 2 (S02)";
  if (sede === "S01") return "Sede Principal (S01)";
  return "Ambas sedes (S01 / S02)";
}

export function etiquetaSedeCorta(sede: string | null | undefined): string {
  if (sede === "S02") return "S02";
  if (sede === "S01") return "S01";
  return "S01/S02";
}

export function sedeDesdeCodigoAlmacen(codigo: string | null | undefined): CodigoSede {
  const norm = (codigo ?? "").trim().toUpperCase();
  return norm.startsWith("S02") || norm.startsWith("B") ? "S02" : "S01";
}

export function puedeOperarAlmacenUsuario(
  rol: RolUsuario,
  sedeAsignada: SedeAsignada,
  almacenSede: string | null | undefined
): boolean {
  if (rol === "admin") return true;
  if (rol !== "almacenista") return false;
  if (sedeAsignada === "TODAS") return true;
  return (almacenSede ?? "S01") === sedeAsignada;
}

export function agruparAlmacenesPorSede<
  T extends { codigo: string; sede?: string | null },
>(almacenes: T[]): { s01: T[]; s02: T[] } {
  const s01: T[] = [];
  const s02: T[] = [];
  for (const a of almacenes) {
    const s = a.sede ?? sedeDesdeCodigoAlmacen(a.codigo);
    if (s === "S02") s02.push(a);
    else s01.push(a);
  }
  return { s01, s02 };
}
