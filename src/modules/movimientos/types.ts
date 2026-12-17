export type TipoMovimiento = "salida" | "entrada" | "traslado" | "ajuste";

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
  correlativo_profit: string;
  nota: string;
  fecha: string;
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
