export type TipoSolicitud = "traslado" | "ajuste";
export type EstadoSolicitud = "pendiente" | "aprobada" | "rechazada" | "aplicada";

export interface SolicitudDetalleItem {
  id: string;
  articulo_id: string;
  cantidad: number;
  articulo: {
    codigo_base: string;
    descripcion: string;
    unidad: string;
  } | null;
}

export interface SolicitudItemListado {
  id: string;
  correlativo: string;
  correlativo_profit: string;
  documento_origen: string;
  cliente_referencia: string;
  tipo: TipoSolicitud;
  estado: EstadoSolicitud;
  motivo: string;
  fecha: string;
  resuelto_en: string | null;
  almacen_origen: { id: string; codigo: string; nombre: string } | null;
  almacen_destino: { id: string; codigo: string; nombre: string } | null;
  solicitante: { id: string; nombre: string } | null;
  aprobador: { id: string; nombre: string } | null;
  detalles: SolicitudDetalleItem[];
}

export interface ItemCarritoSolicitud {
  articulo_id: string;
  codigo_base: string;
  descripcion: string;
  unidad: string;
  ubicacion: string;
  stock_actual: number;
  cantidad: number;
}
