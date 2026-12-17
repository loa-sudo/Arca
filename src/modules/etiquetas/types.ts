export type TipoEnvio =
  | "Envío regular"
  | "Cobro a destino"
  | "Envío gratis"
  | "Casillero";

export type TipoCodigo = "EvR" | "CoD" | "EnG" | "CaS";

export type FormatoEtiquetaId = "16:9" | "4:3" | "1:1" | "4x6";

export type EstadoEnvio =
  | "En preparación"
  | "Enviado"
  | "Entregado"
  | "Devuelto"
  | "Cancelado";

export interface DefinicionFormato {
  id: FormatoEtiquetaId;
  nombre: string;
  anchoMm: number;
  altoMm: number;
  porHoja: number;
  margenXMm: number;
  margenYMm: number;
  gapXMm: number;
  gapYMm: number;
  descripcion: string;
}

export const FORMATOS_ETIQUETA: Record<FormatoEtiquetaId, DefinicionFormato> = {
  "16:9": {
    id: "16:9",
    nombre: "16:9 Panorámica",
    anchoMm: 160,
    altoMm: 90,
    porHoja: 2,
    margenXMm: 5,
    margenYMm: 5,
    gapXMm: 4,
    gapYMm: 4,
    descripcion: "160 × 90 mm · 2 por hoja A4",
  },
  "4:3": {
    id: "4:3",
    nombre: "4:3 Clásica",
    anchoMm: 120,
    altoMm: 90,
    porHoja: 2,
    margenXMm: 5,
    margenYMm: 5,
    gapXMm: 4,
    gapYMm: 4,
    descripcion: "120 × 90 mm · 2 por hoja A4",
  },
  "1:1": {
    id: "1:1",
    nombre: "1:1 Cuadrada",
    anchoMm: 90,
    altoMm: 90,
    porHoja: 4,
    margenXMm: 5,
    margenYMm: 5,
    gapXMm: 4,
    gapYMm: 4,
    descripcion: "90 × 90 mm · 4 por hoja A4",
  },
  "4x6": {
    id: "4x6",
    nombre: "4×6 Térmica",
    anchoMm: 100,
    altoMm: 150,
    porHoja: 1,
    margenXMm: 5,
    margenYMm: 5,
    gapXMm: 4,
    gapYMm: 4,
    descripcion: "100 × 150 mm · Impresora térmica",
  },
};

export const TIPOS_ENVIO: {
  valor: TipoEnvio;
  codigo: TipoCodigo;
  descripcion: string;
}[] = [
  {
    valor: "Envío regular",
    codigo: "EvR",
    descripcion: "Envío estándar pagado",
  },
  {
    valor: "Cobro a destino",
    codigo: "CoD",
    descripcion: "El destinatario cancela el flete al retirar",
  },
  {
    valor: "Envío gratis",
    codigo: "EnG",
    descripcion: "Flete asumido por la empresa",
  },
  {
    valor: "Casillero",
    codigo: "CaS",
    descripcion: "Entrega en casillero o agencia designada",
  },
];

export const ESTADOS_ENVIO: EstadoEnvio[] = [
  "En preparación",
  "Enviado",
  "Entregado",
  "Devuelto",
  "Cancelado",
];

export const AGENCIAS_SUGERIDAS = [
  "TEALCA",
  "MRW",
  "ZOOM",
  "DOMESA",
  "Liberty Express",
  "Transporte / Encomienda",
  "Retiro en Tienda",
];

export interface PerfilRemitenteRow {
  id: string;
  etiqueta: string;
  nombre: string;
  rif: string;
  telefono: string;
  direccion: string;
  qr_url: string;
  sede?: string;
  es_default: boolean;
  activo: boolean;
}

export interface EtiquetaEnvioRow {
  id: string;
  tracking: string;
  correlativo: number;
  tipo_envio: TipoEnvio;
  tipo_codigo: TipoCodigo;
  agencia: string;
  pedido: string;
  movimiento_id: string | null;
  cliente_id: string | null;
  fecha: string;
  peso: string;
  bultos: number;
  rem_nombre: string;
  rem_rif: string;
  rem_telefono: string;
  rem_direccion: string;
  dest_nombre: string;
  dest_cedula: string;
  dest_telefono: string;
  dest_ciudad: string;
  dest_direccion: string;
  nota: string;
  formato: FormatoEtiquetaId;
  fragil: boolean;
  lado_arriba: boolean;
  mostrar_qr: boolean;
  qr_url: string;
  mostrar_barcode: boolean;
  estado: EstadoEnvio;
  eliminado: boolean;
  usuario_id: string | null;
  creado_en: string;
  actualizado_en: string;
}

export interface EtiquetaDraft {
  trackingPreview: string;
  tipo_envio: TipoEnvio;
  agencia: string;
  pedido: string;
  movimiento_id: string | null;
  cliente_id: string | null;
  fecha: string;
  peso: string;
  bultos: number;
  rem_nombre: string;
  rem_rif: string;
  rem_telefono: string;
  rem_direccion: string;
  dest_nombre: string;
  dest_cedula: string;
  dest_telefono: string;
  dest_ciudad: string;
  dest_direccion: string;
  nota: string;
  formato: FormatoEtiquetaId;
  fragil: boolean;
  lado_arriba: boolean;
  mostrar_qr: boolean;
  qr_url: string;
  mostrar_barcode: boolean;
}

export interface PrellenadoMovimiento {
  movimiento_id: string;
  correlativo_profit: string;
  nota: string;
  fecha: string;
  cliente_id: string | null;
  dest_nombre: string;
  dest_cedula: string;
  dest_telefono: string;
  dest_ciudad: string;
  dest_direccion: string;
  resumen_articulos: string;
}

export function codigoPorTipoEnvio(tipo: TipoEnvio): TipoCodigo {
  switch (tipo) {
    case "Cobro a destino":
      return "CoD";
    case "Envío gratis":
      return "EnG";
    case "Casillero":
      return "CaS";
    default:
      return "EvR";
  }
}

export function textoResumenWhatsApp(e: {
  tracking: string;
  tipo_envio: string;
  agencia: string;
  pedido: string;
  fecha: string;
  peso: string;
  bultos: number;
  dest_nombre: string;
  dest_cedula: string;
  dest_telefono: string;
  dest_ciudad: string;
  dest_direccion: string;
  nota: string;
  rem_nombre: string;
}): string {
  const lineas = [
    `*GUÍA DE ENVÍO — ${e.rem_nombre || "MI EMPRESA, C.A."}*`,
    `• *Tracking:* ${e.tracking}`,
    `• *Tipo:* ${e.tipo_envio}${e.agencia ? ` (${e.agencia})` : ""}`,
  ];
  if (e.pedido) lineas.push(`• *Pedido / Profit:* #${e.pedido}`);
  lineas.push(`• *Destinatario:* ${e.dest_nombre}`);
  if (e.dest_cedula) lineas.push(`• *C.I. / RIF:* ${e.dest_cedula}`);
  if (e.dest_telefono) lineas.push(`• *Teléfono:* ${e.dest_telefono}`);
  if (e.dest_ciudad) lineas.push(`• *Destino:* ${e.dest_ciudad}`);
  if (e.dest_direccion) lineas.push(`• *Dirección:* ${e.dest_direccion}`);
  const extras: string[] = [];
  if (e.bultos > 1) extras.push(`${e.bultos} bultos`);
  if (e.peso) extras.push(`${e.peso} kg`);
  if (e.fecha) extras.push(e.fecha);
  if (extras.length) lineas.push(`• *Detalle:* ${extras.join(" · ")}`);
  if (e.nota) lineas.push(`• *Nota:* ${e.nota}`);
  return lineas.join("\n");
}
