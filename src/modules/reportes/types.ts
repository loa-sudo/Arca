export type CategoriaDistribucionId =
  | "rotacion_activa"
  | "stock_estancado"
  | "agotados"
  | "negativos";

export interface ResumenEstadisticas {
  total_articulos: number;
  unidades_totales: number;
  rotacion_activa: number;
  stock_estancado: number;
  negativos: number;
  bajo_minimo: number;
  agotados: number;
  agotados_con_demanda: number;
  movimientos_periodo: number;
  unidades_salidas: number;
  unidades_entradas: number;
  unidades_traslados?: number;
  unidades_ajustes?: number;
  count_traslados?: number;
  count_ajustes?: number;
}

export interface DistribucionEstadoItem {
  id: CategoriaDistribucionId;
  categoria: string;
  prioridad: string;
  accion: string;
  articulos: number;
  porcentaje: number;
}

export interface ExploradorDistribucionItem {
  articulo_id: string;
  codigo_base: string;
  descripcion: string;
  unidad: string;
  precio_ref?: number;
  ubicacion: string;
  almacenes_texto?: string;
  stock_actual: number;
  stock_minimo?: number;
  salidas_periodo: number;
  frecuencia_periodo: number;
  entradas_periodo?: number;
  traslados_periodo?: number;
  ajustes_periodo?: number;
  tiene_demanda_historica: boolean;
  categoria_id: CategoriaDistribucionId;
}

export interface TopArticuloStat {
  articulo_id: string;
  codigo_base: string;
  descripcion: string;
  unidad: string;
  unidades_salida: number;
  frecuencia: number;
  stock_actual: number;
  pct_total?: number;
  pct_salidas?: number;
}

export interface TopClienteStat {
  cliente_id: string;
  nombre: string;
  rif_cedula: string;
  despachos: number;
  unidades: number;
}

export interface SerieTiempoItem {
  clave: string;
  etiqueta: string;
  mes?: string;
  salidas: number;
  entradas: number;
  traslados?: number;
  ajustes?: number;
  movimientos: number;
}

export interface AlertaStockItem {
  articulo_id: string;
  codigo_base: string;
  descripcion: string;
  unidad: string;
  almacen_codigo: string;
  ubicacion: string;
  cantidad: number;
  stock_minimo: number;
  tipo_alerta: "negativo" | "bajo" | "agotado";
}

export interface EstadisticasInventario {
  resumen: ResumenEstadisticas;
  distribucion: DistribucionEstadoItem[];
  explorador: ExploradorDistribucionItem[];
  top_cantidad: TopArticuloStat[];
  top_frecuencia: TopArticuloStat[];
  top_clientes: TopClienteStat[];
  serie_diaria: SerieTiempoItem[];
  serie_semanal: SerieTiempoItem[];
  serie_mensual: SerieTiempoItem[];
  alertas: AlertaStockItem[];
}

export interface MovimientoExportRow {
  fecha: string;
  tipo: string;
  correlativo_profit: string;
  almacen_origen: string;
  almacen_destino: string;
  cliente: string;
  codigo_base: string;
  descripcion: string;
  cantidad: number;
  stock_anterior: number;
  stock_nuevo: number;
  nota: string;
}

export interface SolicitudExportRow {
  fecha: string;
  correlativo: string;
  tipo: string;
  estado: string;
  almacen_origen: string;
  almacen_destino: string;
  codigo_base: string;
  descripcion: string;
  cantidad: number;
  motivo: string;
  solicitado_por: string;
  resuelto_por: string;
}
