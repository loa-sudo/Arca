export interface ItemStockEntrada {
  codigo: string;
  descripcion: string;
  cantidad: number;
  almacen?: string;
  ubicacion?: string;
  unidad?: string;
  articulo_id?: string;
  stock_minimo?: number;
}

export interface InfoArchivoProfit {
  nombre: string;
  tipo: string;
  fecha: string;
  almacen: string;
  filas: number;
  total: number;
  advertencias: string[];
}

export type CategoriaConciliacion =
  | "NEGATIVO FISCAL"
  | "NEGATIVO"
  | "FALTANTE"
  | "SOBRANTE"
  | "BAJO"
  | "AGOTADO"
  | "SOLO PROFIT"
  | "SOLO SISTEMA"
  | "COINCIDE";

export type EstadoConciliacion =
  | "COINCIDE"
  | "AGOTADO"
  | "FALTANTE"
  | "SOBRANTE"
  | "DIFERENCIA";

export interface FilaConciliacion {
  codigo: string;
  articulo_id: string | null;
  descripcion: string;
  profit: number;
  sistema: number;
  diferencia: number;
  estado: EstadoConciliacion;
  categoria: CategoriaConciliacion;
  alerta: string;
  profit_fiscal: number | null;
  profit_no_fiscal: number | null;
  negativo_fiscal: boolean;
  codigo_profit: string;
  codigo_sistema: string;
  ubicaciones: string;
  origen: "exacto" | "equivalencia" | "solo_profit" | "solo_sistema";
  minimo: number | null;
}

export interface ResumenConciliacion {
  profit_filas: number;
  profit_codigos: number;
  sistema_filas: number;
  sistema_codigos: number;
  total_profit: number;
  total_sistema: number;
  diferencia_total: number;
  coinciden: number;
  agotados: number;
  faltantes: number;
  sobrantes: number;
  diferencias: number;
  negativos: number;
  negativos_fiscal: number;
  bajos: number;
  equivalencias: number;
  ignorados_aplicados: number;
  por_categoria: Record<CategoriaConciliacion, number>;
}

export interface ResultadoConciliacion {
  filas: FilaConciliacion[];
  resumen: ResumenConciliacion;
  profit_info: InfoArchivoProfit;
  almacen_codigo: string;
  equivalencias: [string, string][];
  advertencias: string[];
}

export interface ConciliacionGuardadaRow {
  id: string;
  fecha_reporte: string;
  archivo_nombre: string;
  creado_en: string;
  almacen: { codigo: string; nombre: string } | null;
  usuario: { nombre: string } | null;
  resumen: Partial<ResumenConciliacion>;
  negativos_fiscales: {
    codigo: string;
    descripcion: string;
    profit_fiscal: number;
    profit_no_fiscal: number | null;
    profit: number;
    sistema: number;
  }[];
}
