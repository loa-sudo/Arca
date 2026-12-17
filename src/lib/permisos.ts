export type RolUsuario = "admin" | "almacenista" | "consulta";

export type ModuloId =
  | "inventario"
  | "movimientos"
  | "etiquetas"
  | "clientes"
  | "presupuestos"
  | "solicitudes"
  | "reportes"
  | "conciliacion"
  | "importar"
  | "usuarios"
  | "auditoria";

export interface DefinicionModulo {
  id: ModuloId;
  nombre: string;
  ruta: string;
  descripcion: string;
  soloAdmin?: boolean;
  requiereOperar?: boolean;
}

export const MODULOS_SISTEMA: DefinicionModulo[] = [
  {
    id: "inventario",
    nombre: "Inventario y Búsqueda",
    ruta: "/",
    descripcion: "Buscar repuestos, ver ubicaciones, fotos, stock por almacén y ficha individual.",
  },
  {
    id: "movimientos",
    nombre: "Movimientos / Carrito",
    ruta: "/movimientos",
    descripcion: "Registrar entradas, salidas/despachos con Profit y consultar bitácora global.",
  },
  {
    id: "etiquetas",
    nombre: "Etiquetas de Envío",
    ruta: "/etiquetas",
    descripcion: "Generar guías con QR, código de barras Code128, formatos térmicos/A4 e historial de envíos.",
  },
  {
    id: "clientes",
    nombre: "Clientes",
    ruta: "/clientes",
    descripcion: "Consultar, crear o importar el catálogo compartido de clientes.",
  },
  {
    id: "presupuestos",
    nombre: "Presupuestos y Precios",
    ruta: "/presupuestos",
    descripcion: "Armar cotizaciones (USD/Bs), exportar en imagen/PDF/Excel y gestionar precios.",
  },
  {
    id: "solicitudes",
    nombre: "Solicitudes (Traslados / Ajustes)",
    ruta: "/solicitudes",
    descripcion: "Crear solicitudes de traslado o cambio de producto y generar comprobantes PDF.",
  },
  {
    id: "reportes",
    nombre: "Reportes Gerenciales",
    ruta: "/reportes",
    descripcion: "Panel de control interactivo, gráfica de pastel, alertas y exportación Excel/PDF.",
  },
  {
    id: "conciliacion",
    nombre: "Conciliación Profit",
    ruta: "/conciliacion",
    descripcion: "Cruzar PDFs de Profit Plus 2K8 contra el stock y detectar negativos fiscales (-F).",
  },
  {
    id: "importar",
    nombre: "Importar / Google Sheets",
    ruta: "/inventario/importar",
    descripcion: "Carga masiva de catálogos/históricos Excel y respaldo hacia Google Sheets.",
    requiereOperar: true,
  },
  {
    id: "usuarios",
    nombre: "Usuarios y Roles",
    ruta: "/usuarios",
    descripcion: "Aprobar cuentas nuevas, asignar roles, personalizar menús y suspender accesos.",
    soloAdmin: true,
  },
  {
    id: "auditoria",
    nombre: "Auditoría Inalterable",
    ruta: "/auditoria",
    descripcion: "Bitácora de solo lectura protegida en PostgreSQL con toda la trazabilidad del sistema.",
    soloAdmin: true,
  },
];

export const MODULOS_DEFAULT_POR_ROL: Record<RolUsuario, ModuloId[]> = {
  admin: [
    "inventario",
    "movimientos",
    "etiquetas",
    "clientes",
    "presupuestos",
    "solicitudes",
    "reportes",
    "conciliacion",
    "importar",
    "usuarios",
    "auditoria",
  ],
  almacenista: [
    "inventario",
    "movimientos",
    "etiquetas",
    "clientes",
    "presupuestos",
    "solicitudes",
    "reportes",
    "conciliacion",
    "importar",
  ],
  consulta: [
    "inventario",
    "clientes",
    "presupuestos",
    "reportes",
  ],
};

export interface CapacidadMatriz {
  nombre: string;
  detalle: string;
  admin: boolean;
  almacenista: boolean;
  consulta: boolean;
}

export const MATRIZ_CAPACIDADES_BD: CapacidadMatriz[] = [
  {
    nombre: "Consultar stock, ubicaciones, fotos e historial",
    detalle: "Lectura en tiempo real del inventario y sus movimientos.",
    admin: true,
    almacenista: true,
    consulta: true,
  },
  {
    nombre: "Crear y exportar presupuestos (PNG / PDF / Excel)",
    detalle: "Cotizaciones para clientes desde el catálogo de precios.",
    admin: true,
    almacenista: true,
    consulta: true,
  },
  {
    nombre: "Crear / editar artículos, fotos y clientes",
    detalle: "Modificación de fichas, ubicaciones, mínimos y clientes.",
    admin: true,
    almacenista: true,
    consulta: false,
  },
  {
    nombre: "Registrar entradas y salidas en el Carrito",
    detalle: "Movimiento atómico del stock real en Supabase (RLS).",
    admin: true,
    almacenista: true,
    consulta: false,
  },
  {
    nombre: "Emitir etiquetas de envío (QR, Code128, PDF térmico/A4)",
    detalle: "Generación de correlativos, perfiles de remitente y control de estados.",
    admin: true,
    almacenista: true,
    consulta: false,
  },
  {
    nombre: "Crear solicitudes de traslado y ajuste/cambio",
    detalle: "Solicitudes en estado Pendiente con comprobante PDF.",
    admin: true,
    almacenista: true,
    consulta: false,
  },
  {
    nombre: "Cargar Excel masivo / Lista de Precios / Profit",
    detalle: "Importaciones masivas, precios y conciliaciones guardadas.",
    admin: true,
    almacenista: true,
    consulta: false,
  },
  {
    nombre: "Aprobar o rechazar solicitudes (con Correlativo Profit)",
    detalle: "Aplica traslados/ajustes al stock real exigiendo correlativo.",
    admin: true,
    almacenista: false,
    consulta: false,
  },
  {
    nombre: "Eliminar artículos, clientes o administrar almacenes",
    detalle: "Acciones destructivas restringidas en PostgreSQL RLS.",
    admin: true,
    almacenista: false,
    consulta: false,
  },
  {
    nombre: "Cambiar N/E → Factura, anular movimientos y ver Auditoría Inalterable",
    detalle: "Conversión documental sin alterar stock, anulación contable atómica y bitácora protegida contra borrado.",
    admin: true,
    almacenista: false,
    consulta: false,
  },
  {
    nombre: "Aprobar cuentas, cambiar roles y menús de usuarios",
    detalle: "Control total de seguridad desde el panel /usuarios.",
    admin: true,
    almacenista: false,
    consulta: false,
  },
];

export function modulosEfectivos(
  rol: RolUsuario,
  modulosPersonalizados: string[] | null | undefined
): ModuloId[] {
  if (rol === "admin") {
    return [...MODULOS_DEFAULT_POR_ROL.admin];
  }
  const permitidosPorRol = new Set<ModuloId>(
    rol === "almacenista"
      ? [
          "inventario",
          "movimientos",
          "etiquetas",
          "clientes",
          "presupuestos",
          "solicitudes",
          "reportes",
          "conciliacion",
          "importar",
        ]
      : [
          "inventario",
          "movimientos",
          "etiquetas",
          "clientes",
          "presupuestos",
          "solicitudes",
          "reportes",
          "conciliacion",
        ]
  );

  if (!modulosPersonalizados || modulosPersonalizados.length === 0) {
    return [...MODULOS_DEFAULT_POR_ROL[rol]];
  }

  const filtrados = modulosPersonalizados.filter((m): m is ModuloId =>
    permitidosPorRol.has(m as ModuloId)
  );
  // Inventario siempre accesible como pantalla base
  if (!filtrados.includes("inventario")) {
    filtrados.unshift("inventario");
  }
  return filtrados;
}

export function tieneAccesoModulo(
  rol: RolUsuario,
  modulosPersonalizados: string[] | null | undefined,
  modulo: ModuloId
): boolean {
  if (rol === "admin") return true;
  if (modulo === "usuarios" || modulo === "auditoria") return false;
  if (modulo === "importar" && rol === "consulta") return false;
  return modulosEfectivos(rol, modulosPersonalizados).includes(modulo);
}
