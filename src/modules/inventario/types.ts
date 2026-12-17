export type EstadoStock = "ok" | "bajo" | "agotado" | "negativo";

export interface AlmacenBasico {
  id: string;
  codigo: string;
  nombre: string;
  sede?: string;
}

export interface StockEnAlmacen {
  almacen_id: string;
  codigo: string;
  nombre: string;
  cantidad: number;
  ubicacion: string;
  stock_minimo: number;
}

export interface ArticuloBusqueda {
  id: string;
  codigo_base: string;
  descripcion: string;
  nombres_alternos: string;
  caracteristicas: string;
  observaciones: string;
  precio_ref: number;
  aplica_iva?: boolean;
  imagen_url: string | null;
  unidad: string;
  activo?: boolean;
  stock_total: number;
  stock_visible: number;
  ubicacion_visible: string;
  stock_minimo_visible: number;
  estado_stock: EstadoStock;
  almacenes: StockEnAlmacen[];
  frecuencia_salidas?: number;
  unidades_salidas?: number;
  relevancia: number;
}

export interface FilaImportacion {
  codigo_base: string;
  descripcion: string;
  cantidad: number;
  ubicacion: string;
  precio_ref: number;
  nombres_alternos: string;
  stock_minimo: number;
}

export interface ResultadoParseoExcel {
  filas: FilaImportacion[];
  fechaDetectada: string;
  almacenDetectado: string;
  totalUnidades: number;
  columnasDetectadas: string[];
  advertencias: string[];
}
