export type SeccionRespaldoId =
  | "almacenes"
  | "inventario"
  | "clientes"
  | "movimientos"
  | "presupuestos"
  | "solicitudes"
  | "etiquetas"
  | "conciliaciones"
  | "auditoria";

export interface DefinicionSeccionRespaldo {
  id: SeccionRespaldoId;
  nombre: string;
  descripcion: string;
  tablas: readonly string[];
  soloExportacion?: boolean;
}

export const SECCIONES_RESPALDO: DefinicionSeccionRespaldo[] = [
  {
    id: "almacenes",
    nombre: "Almacenes, Sedes y Remitentes",
    descripcion: "Almacenes activos/inactivos por sede y perfiles de remitente.",
    tablas: ["almacenes", "perfiles_remitente"],
  },
  {
    id: "inventario",
    nombre: "Catálogo, Precios, IVA y Stock",
    descripcion: "Artículos, apodos, precios de referencia, marca IVA 16% y existencias/ubicaciones.",
    tablas: ["articulos", "stock_almacen"],
  },
  {
    id: "clientes",
    nombre: "Cartera de Clientes",
    descripcion: "RIF/Cédula, teléfonos, ciudades y direcciones.",
    tablas: ["clientes"],
  },
  {
    id: "movimientos",
    nombre: "Movimientos, Documentos y Detalles",
    descripcion: "Entradas, salidas, traslados, ajustes, N/E→Factura y anulaciones.",
    tablas: ["movimientos", "movimientos_detalle"],
  },
  {
    id: "presupuestos",
    nombre: "Presupuestos y Configuración Fiscal",
    descripcion: "Cotizaciones emitidas (IVA/IGTF), detalle y última Tasa BCV.",
    tablas: ["configuracion_fiscal", "presupuestos", "presupuestos_detalle"],
  },
  {
    id: "solicitudes",
    nombre: "Solicitudes de Traslado y Ajuste",
    descripcion: "Solicitudes aprobadas, pendientes o rechazadas con su detalle.",
    tablas: ["solicitudes", "solicitudes_detalle"],
  },
  {
    id: "etiquetas",
    nombre: "Etiquetas de Envío",
    descripcion: "Guías con tracking, destinatarios y estados.",
    tablas: ["etiquetas_envio"],
  },
  {
    id: "conciliaciones",
    nombre: "Conciliaciones Profit Plus",
    descripcion: "Historial de cruces contra Profit y negativos fiscales (-F).",
    tablas: ["conciliaciones_profit"],
  },
  {
    id: "auditoria",
    nombre: "Auditoría Inalterable (Solo exportación)",
    descripcion: "Bitácora histórica protegida. Por seguridad nunca se sobrescribe al restaurar.",
    tablas: ["auditoria_eventos"],
    soloExportacion: true,
  },
];

/** Orden topológico seguro para restaurar respetando claves foráneas */
export const TABLAS_RESTAURACION_ORDEN = [
  "configuracion_fiscal",
  "almacenes",
  "perfiles_remitente",
  "clientes",
  "articulos",
  "stock_almacen",
  "movimientos",
  "movimientos_detalle",
  "solicitudes",
  "solicitudes_detalle",
  "presupuestos",
  "presupuestos_detalle",
  "etiquetas_envio",
  "conciliaciones_profit",
] as const;

export type TablaRestauracion = (typeof TABLAS_RESTAURACION_ORDEN)[number];

export interface PaqueteRespaldoJson {
  meta: {
    formato: "ARCA_BACKUP_V1";
    empresa: string;
    version_esquema: "1.2";
    generado_en: string;
    alcance: "completo" | "parcial";
    secciones: SeccionRespaldoId[];
    conteos: Record<string, number>;
    total_registros: number;
    sha256: string;
  };
  datos: Record<string, unknown[]>;
}

export interface DiagnosticoRespaldo {
  nombreArchivo: string;
  formatoArchivo: "json" | "xlsx";
  esValido: boolean;
  error?: string;
  empresaOrigen: string;
  generadoEn: string;
  integridadVerificada: boolean;
  hashEsperado: string | null;
  hashCalculado: string | null;
  hashModificado: boolean;
  conteos: Record<string, number>;
  totalRegistros: number;
  datos: Record<string, unknown[]>;
}

function ordenarObjetoRecursivo(valor: unknown): unknown {
  if (Array.isArray(valor)) {
    return valor.map(ordenarObjetoRecursivo);
  }
  if (valor !== null && typeof valor === "object") {
    const obj = valor as Record<string, unknown>;
    const ordenado: Record<string, unknown> = {};
    for (const k of Object.keys(obj).sort()) {
      ordenado[k] = ordenarObjetoRecursivo(obj[k]);
    }
    return ordenado;
  }
  return valor;
}

export async function calcularSha256Datos(
  datos: Record<string, unknown[]>
): Promise<string> {
  const textoCanonico = JSON.stringify(ordenarObjetoRecursivo(datos));
  const bytes = new TextEncoder().encode(textoCanonico);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
