export type TipoMovimiento = "salida" | "entrada" | "traslado" | "ajuste";

export type TipoDocumentoMovimiento =
  | "factura"
  | "nota_entrega"
  | "traslado"
  | "ajuste"
  | "otro";

export type EstadoMovimiento = "activo" | "anulado";

export const TIPOS_DOCUMENTO_OPCIONES: {
  id: TipoDocumentoMovimiento;
  etiqueta: string;
  abrev: string;
}[] = [
  { id: "factura", etiqueta: "Factura", abrev: "FAC" },
  { id: "nota_entrega", etiqueta: "Nota de Entrega", abrev: "N/E" },
  { id: "traslado", etiqueta: "Traslado", abrev: "TRAS" },
  { id: "ajuste", etiqueta: "Ajuste", abrev: "AJU" },
  { id: "otro", etiqueta: "Otro / Sin doc.", abrev: "DOC" },
];

export function etiquetaTipoDocumento(tipo: string | null | undefined): string {
  switch (tipo) {
    case "factura":
      return "Factura";
    case "nota_entrega":
      return "Nota de Entrega";
    case "traslado":
      return "Traslado";
    case "ajuste":
      return "Ajuste";
    default:
      return "Otro";
  }
}

export interface ItemCarrito {
  articulo_id: string;
  codigo_base: string;
  descripcion: string;
  unidad: string;
  ubicacion: string;
  stock_actual: number;
  cantidad: number;
}

export interface MovimientoHistorialItem {
  id: string;
  tipo: string;
  tipo_documento: TipoDocumentoMovimiento;
  estado: EstadoMovimiento;
  correlativo_profit: string;
  documento_anterior: string;
  nota: string;
  fecha: string;
  anulado_en: string | null;
  motivo_anulacion: string;
  anulado_por_usuario: { nombre: string } | null;
  etiquetas_vinculadas_count: number;
  cliente: { id: string; nombre: string; rif_cedula: string } | null;
  usuario: { nombre: string } | null;
  almacen_origen: { codigo: string; nombre: string } | null;
  almacen_destino: { codigo: string; nombre: string } | null;
  detalles: {
    id: string;
    cantidad: number;
    stock_anterior: number;
    stock_nuevo: number;
    articulo: { id: string; codigo_base: string; descripcion: string } | null;
  }[];
}
