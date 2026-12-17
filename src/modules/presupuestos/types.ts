export interface ItemPresupuesto {
  localId: string;
  articulo_id: string | null;
  codigo: string;
  descripcion: string;
  unidad: string;
  cantidad: number;
  precio_unitario: number;
  aplica_iva: boolean;
  stock_disponible?: number | null;
}

export interface DatosPresupuesto {
  id?: string | null;
  numero: string;
  fecha: string;
  cliente_id?: string | null;
  cliente_nombre: string;
  cliente_rif: string;
  cliente_telefono: string;
  moneda: "USD" | "BS";
  tasa_cambio: number;
  iva_porcentaje: number;
  aplicar_igtf: boolean;
  igtf_porcentaje: number;
  descuento_porcentaje: number;
  validez_dias: number;
  condiciones: string;
  items: ItemPresupuesto[];
}

export interface PresupuestoResumenLista {
  id: string;
  numero: string;
  cliente_nombre: string;
  moneda: string;
  total: number;
  creado_en: string;
  usuario_id: string;
}

export function redondear(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function calcularTotales(datos: {
  items: { cantidad: number; precio_unitario: number; aplica_iva?: boolean }[];
  descuento_porcentaje: number;
  iva_porcentaje: number;
  aplicar_igtf?: boolean;
  igtf_porcentaje?: number;
}) {
  let subtotal_exento_bruto = 0;
  let subtotal_gravado_bruto = 0;
  let cantidad_exentos = 0;
  let cantidad_gravados = 0;

  for (const it of datos.items) {
    const linea =
      Math.max(0, Number(it.cantidad) || 0) *
      Math.max(0, Number(it.precio_unitario) || 0);
    if (it.aplica_iva) {
      subtotal_gravado_bruto += linea;
      cantidad_gravados++;
    } else {
      subtotal_exento_bruto += linea;
      cantidad_exentos++;
    }
  }

  subtotal_exento_bruto = redondear(subtotal_exento_bruto);
  subtotal_gravado_bruto = redondear(subtotal_gravado_bruto);
  const subtotal = redondear(subtotal_exento_bruto + subtotal_gravado_bruto);

  const descPct = Math.min(
    100,
    Math.max(0, Number(datos.descuento_porcentaje) || 0)
  );
  const ivaPct = Math.min(100, Math.max(0, Number(datos.iva_porcentaje) || 0));
  const igtfPct = Math.min(
    100,
    Math.max(0, Number(datos.igtf_porcentaje ?? 3) || 0)
  );

  const factorDesc = 1 - descPct / 100;
  const monto_exento = redondear(subtotal_exento_bruto * factorDesc);
  const baseImponible = redondear(subtotal_gravado_bruto * factorDesc);
  const descuento_monto = redondear(subtotal - (monto_exento + baseImponible));

  // El IVA 16% se calcula únicamente sobre los artículos gravados (Base Imponible)
  const iva_monto = redondear(baseImponible * (ivaPct / 100));
  const subtotal_con_iva = redondear(monto_exento + baseImponible + iva_monto);
  const igtf_monto = datos.aplicar_igtf
    ? redondear(subtotal_con_iva * (igtfPct / 100))
    : 0;
  const total = redondear(subtotal_con_iva + igtf_monto);

  return {
    subtotal,
    descuento_monto,
    monto_exento,
    baseImponible,
    iva_monto,
    subtotal_con_iva,
    igtf_monto,
    total,
    cantidad_exentos,
    cantidad_gravados,
  };
}

export function simboloMoneda(moneda: "USD" | "BS"): string {
  return moneda === "BS" ? "Bs." : "$";
}

export function formatearMonto(valor: number, moneda: "USD" | "BS"): string {
  const prefijo = moneda === "BS" ? "Bs. " : "$";
  return `${prefijo}${valor.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function generarNumeroPresupuesto(): string {
  const ahora = new Date();
  const y = ahora.getFullYear();
  const m = String(ahora.getMonth() + 1).padStart(2, "0");
  const d = String(ahora.getDate()).padStart(2, "0");
  const hh = String(ahora.getHours()).padStart(2, "0");
  const mm = String(ahora.getMinutes()).padStart(2, "0");
  return `PRES-${y}${m}${d}-${hh}${mm}`;
}
