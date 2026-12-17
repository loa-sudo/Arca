import type {
  CategoriaConciliacion,
  EstadoConciliacion,
  FilaConciliacion,
  InfoArchivoProfit,
  ItemStockEntrada,
  ResultadoConciliacion,
  ResumenConciliacion,
} from "./types";

const SUFIJO = "-F";
const REGLA_SUELTA = /^(.*?)(\d+)$/;

export function normalizarCodigo(codigo: string): string {
  let base = String(codigo).trim().toUpperCase().replace(/\s+/g, "");
  if (base.endsWith(SUFIJO)) {
    base = base.slice(0, -SUFIJO.length);
  }
  return base;
}

export function claveSuelta(codigo: string): string | null {
  const m = REGLA_SUELTA.exec(codigo);
  if (!m) return null;
  const [, prefijo, numeros] = m;
  return `${prefijo}${parseInt(numeros, 10)}`;
}

function redondearCantidad(n: number): number {
  const r = Math.round(n * 100) / 100;
  return Math.abs(r - Math.round(r)) < 1e-6 ? Math.round(r) : r;
}

interface Agrupado {
  cantidad: number;
  cantidad_fiscal: number;
  cantidad_no_fiscal: number;
  tiene_fiscal: boolean;
  tiene_no_fiscal: boolean;
  descripcion: string;
  articulo_id: string | null;
  minimo: number | null;
  codigos: Set<string>;
  ubicaciones: Set<string>;
}

function agrupar(
  items: ItemStockEntrada[],
  ignorados: Set<string>,
  ignoradosEncontrados: Set<string>
): Map<string, Agrupado> {
  const mapa = new Map<string, Agrupado>();

  for (const item of items) {
    const limpio = String(item.codigo).trim().toUpperCase().replace(/\s+/g, "");
    if (!limpio) continue;
    const base = normalizarCodigo(limpio);
    if (ignorados.has(base) || ignorados.has(limpio)) {
      ignoradosEncontrados.add(limpio);
      continue;
    }

    let g = mapa.get(base);
    if (!g) {
      g = {
        cantidad: 0,
        cantidad_fiscal: 0,
        cantidad_no_fiscal: 0,
        tiene_fiscal: false,
        tiene_no_fiscal: false,
        descripcion: "",
        articulo_id: null,
        minimo: null,
        codigos: new Set(),
        ubicaciones: new Set(),
      };
      mapa.set(base, g);
    }

    g.cantidad += item.cantidad;
    if (limpio.endsWith(SUFIJO)) {
      g.cantidad_no_fiscal += item.cantidad;
      g.tiene_no_fiscal = true;
    } else {
      g.cantidad_fiscal += item.cantidad;
      g.tiene_fiscal = true;
    }

    if ((item.descripcion?.length ?? 0) > g.descripcion.length) {
      g.descripcion = item.descripcion.trim();
    }
    if (item.articulo_id && !g.articulo_id) {
      g.articulo_id = item.articulo_id;
    }
    if (
      typeof item.stock_minimo === "number" &&
      item.stock_minimo > 0 &&
      (g.minimo === null || item.stock_minimo > g.minimo)
    ) {
      g.minimo = item.stock_minimo;
    }
    g.codigos.add(limpio);
    if (item.ubicacion?.trim()) {
      g.ubicaciones.add(item.ubicacion.trim());
    }
  }

  return mapa;
}

function construirAlerta(
  profit: number,
  sistema: number,
  profitFiscal: number | null,
  profitNoFiscal: number | null
): string {
  const negFiscal = profitFiscal !== null && profitFiscal < 0;
  if (profit < 0 && sistema < 0) {
    return negFiscal
      ? `Negativo en Profit (fiscal: ${redondearCantidad(profitFiscal)}) y sistema`
      : "Stock negativo en Profit y en el sistema";
  }
  if (profit < 0) {
    if (negFiscal) {
      return `Negativo en Profit (fiscal: ${redondearCantidad(profitFiscal)})`;
    }
    if (profitNoFiscal !== null && profitNoFiscal < 0) {
      return "Stock negativo en Profit (en -F)";
    }
    return "Stock negativo en Profit";
  }
  if (negFiscal) {
    if (sistema < 0) {
      return `Negativo fiscal (${redondearCantidad(profitFiscal)}) y negativo en el sistema`;
    }
    return `Negativo fiscal (${redondearCantidad(profitFiscal)})`;
  }
  if (sistema < 0) {
    return "Stock negativo en el sistema";
  }
  return "";
}

function crearFila(params: {
  codigo: string;
  articulo_id: string | null;
  profit: number;
  sistema: number;
  descripcion: string;
  codigosProfit: Set<string>;
  codigosSistema: Set<string>;
  ubicaciones: Set<string>;
  origen: FilaConciliacion["origen"];
  profitFiscal: number | null;
  profitNoFiscal: number | null;
  minimo: number | null;
}): FilaConciliacion {
  const profit = redondearCantidad(params.profit);
  const sistema = redondearCantidad(params.sistema);
  const diferencia = redondearCantidad(sistema - profit);
  const pf =
    params.profitFiscal !== null
      ? redondearCantidad(params.profitFiscal)
      : null;
  const pnf =
    params.profitNoFiscal !== null
      ? redondearCantidad(params.profitNoFiscal)
      : null;

  let estado: EstadoConciliacion;
  if (diferencia !== 0) {
    if (profit < 0 || sistema < 0) {
      estado = "DIFERENCIA";
    } else {
      estado = diferencia < 0 ? "FALTANTE" : "SOBRANTE";
    }
  } else if (profit === 0 && sistema === 0) {
    estado = "AGOTADO";
  } else {
    estado = "COINCIDE";
  }

  if (params.codigosProfit.size === 0) {
    estado =
      sistema < 0 ? "DIFERENCIA" : sistema === 0 ? "AGOTADO" : "SOBRANTE";
  }
  if (params.codigosSistema.size === 0) {
    estado = profit < 0 ? "DIFERENCIA" : profit === 0 ? "AGOTADO" : "FALTANTE";
  }

  const negativoFiscal = pf !== null && pf < 0;
  const alerta = construirAlerta(profit, sistema, pf, pnf);
  const stockRef = params.codigosSistema.size > 0 ? sistema : profit;

  let categoria: CategoriaConciliacion;
  if (negativoFiscal) {
    categoria = "NEGATIVO FISCAL";
  } else if (alerta) {
    categoria = "NEGATIVO";
  } else if (diferencia !== 0) {
    categoria = diferencia < 0 ? "FALTANTE" : "SOBRANTE";
  } else if (stockRef === 0) {
    categoria = "AGOTADO";
  } else if (params.minimo !== null && stockRef <= params.minimo) {
    categoria = "BAJO";
  } else if (params.origen === "solo_profit") {
    categoria = "SOLO PROFIT";
  } else if (params.origen === "solo_sistema") {
    categoria = "SOLO SISTEMA";
  } else {
    categoria = "COINCIDE";
  }

  return {
    codigo: params.codigo,
    articulo_id: params.articulo_id,
    descripcion: params.descripcion,
    profit,
    sistema,
    diferencia,
    estado,
    categoria,
    alerta,
    profit_fiscal: pf,
    profit_no_fiscal: pnf,
    negativo_fiscal: negativoFiscal,
    codigo_profit: [...params.codigosProfit].sort().join(", "),
    codigo_sistema: [...params.codigosSistema].sort().join(", "),
    ubicaciones: [...params.ubicaciones].sort().join(", "),
    origen: params.origen,
    minimo: params.minimo,
  };
}

export function cumpleCategoria(
  fila: FilaConciliacion,
  categoria: CategoriaConciliacion
): boolean {
  switch (categoria) {
    case "NEGATIVO FISCAL":
      return fila.negativo_fiscal;
    case "NEGATIVO":
      return Boolean(fila.alerta);
    case "FALTANTE":
      return fila.diferencia < 0;
    case "SOBRANTE":
      return fila.diferencia > 0;
    case "BAJO": {
      const ref = fila.codigo_sistema ? fila.sistema : fila.profit;
      return fila.minimo !== null && ref > 0 && ref <= fila.minimo;
    }
    case "AGOTADO":
      return fila.estado === "AGOTADO";
    case "SOLO PROFIT":
      return fila.origen === "solo_profit";
    case "SOLO SISTEMA":
      return fila.origen === "solo_sistema";
    case "COINCIDE":
      return fila.estado === "COINCIDE";
  }
}

const PRIORIDAD: Record<EstadoConciliacion, number> = {
  DIFERENCIA: 0,
  FALTANTE: 0,
  SOBRANTE: 0,
  AGOTADO: 2,
  COINCIDE: 3,
};

export function compararProfitConSistema(params: {
  itemsProfit: ItemStockEntrada[];
  itemsSistema: ItemStockEntrada[];
  profitInfo: InfoArchivoProfit;
  almacenCodigo: string;
  ignoradosLista?: string[];
}): ResultadoConciliacion {
  const ignorados = new Set(
    (params.ignoradosLista ?? [])
      .map((c) => normalizarCodigo(c))
      .filter(Boolean)
  );
  const ignoradosEncontrados = new Set<string>();

  const profit = agrupar(params.itemsProfit, ignorados, ignoradosEncontrados);
  const sistema = agrupar(params.itemsSistema, ignorados, ignoradosEncontrados);

  const filas: FilaConciliacion[] = [];
  const equivalenciasUsadas: [string, string][] = [];
  const usadosSistema = new Set<string>();

  // 1) Coincidencia exacta por código base
  for (const codigo of [...profit.keys()].sort()) {
    const s = sistema.get(codigo);
    if (!s) continue;
    const p = profit.get(codigo)!;
    const ubics = new Set([...p.ubicaciones, ...s.ubicaciones]);
    filas.push(
      crearFila({
        codigo,
        articulo_id: s.articulo_id,
        profit: p.cantidad,
        sistema: s.cantidad,
        descripcion: p.descripcion || s.descripcion,
        codigosProfit: p.codigos,
        codigosSistema: s.codigos,
        ubicaciones: ubics,
        origen: "exacto",
        profitFiscal: p.tiene_fiscal ? p.cantidad_fiscal : null,
        profitNoFiscal: p.tiene_no_fiscal ? p.cantidad_no_fiscal : null,
        minimo: s.minimo,
      })
    );
    usadosSistema.add(codigo);
  }

  const pendientesProfit = [...profit.keys()]
    .filter((c) => !sistema.has(c))
    .sort();
  const pendientesSistema = [...sistema.keys()]
    .filter((c) => !usadosSistema.has(c))
    .sort();

  // 2) Equivalencias seguras por ceros a la izquierda (solo si 1-a-1)
  const indiceSistema = new Map<string, string[]>();
  for (const cod of pendientesSistema) {
    const cl = claveSuelta(cod);
    if (!cl) continue;
    const arr = indiceSistema.get(cl) ?? [];
    arr.push(cod);
    indiceSistema.set(cl, arr);
  }

  const usadosProfitEq = new Set<string>();
  const usadosSistemaEq = new Set<string>();

  for (const codP of pendientesProfit) {
    const cl = claveSuelta(codP);
    if (!cl) continue;
    const cands = indiceSistema.get(cl) ?? [];
    if (cands.length !== 1) continue;
    const codS = cands[0];
    if (usadosSistemaEq.has(codS)) continue;

    const p = profit.get(codP)!;
    const s = sistema.get(codS)!;
    const ubics = new Set([...p.ubicaciones, ...s.ubicaciones]);

    filas.push(
      crearFila({
        codigo: codP,
        articulo_id: s.articulo_id,
        profit: p.cantidad,
        sistema: s.cantidad,
        descripcion: p.descripcion || s.descripcion,
        codigosProfit: p.codigos,
        codigosSistema: s.codigos,
        ubicaciones: ubics,
        origen: "equivalencia",
        profitFiscal: p.tiene_fiscal ? p.cantidad_fiscal : null,
        profitNoFiscal: p.tiene_no_fiscal ? p.cantidad_no_fiscal : null,
        minimo: s.minimo,
      })
    );
    equivalenciasUsadas.push([codP, codS]);
    usadosProfitEq.add(codP);
    usadosSistemaEq.add(codS);
  }

  // 3) Solo en Profit / Solo en Sistema
  for (const codP of pendientesProfit) {
    if (usadosProfitEq.has(codP)) continue;
    const p = profit.get(codP)!;
    filas.push(
      crearFila({
        codigo: codP,
        articulo_id: null,
        profit: p.cantidad,
        sistema: 0,
        descripcion: p.descripcion,
        codigosProfit: p.codigos,
        codigosSistema: new Set(),
        ubicaciones: p.ubicaciones,
        origen: "solo_profit",
        profitFiscal: p.tiene_fiscal ? p.cantidad_fiscal : null,
        profitNoFiscal: p.tiene_no_fiscal ? p.cantidad_no_fiscal : null,
        minimo: null,
      })
    );
  }

  for (const codS of pendientesSistema) {
    if (usadosSistemaEq.has(codS)) continue;
    const s = sistema.get(codS)!;
    filas.push(
      crearFila({
        codigo: codS,
        articulo_id: s.articulo_id,
        profit: 0,
        sistema: s.cantidad,
        descripcion: s.descripcion,
        codigosProfit: new Set(),
        codigosSistema: s.codigos,
        ubicaciones: s.ubicaciones,
        origen: "solo_sistema",
        profitFiscal: null,
        profitNoFiscal: null,
        minimo: s.minimo,
      })
    );
  }

  // Ordenar: negativos fiscales y diferencias primero
  filas.sort((a, b) => {
    if (a.negativo_fiscal !== b.negativo_fiscal) {
      return a.negativo_fiscal ? -1 : 1;
    }
    const pa = PRIORIDAD[a.estado] ?? 9;
    const pb = PRIORIDAD[b.estado] ?? 9;
    if (pa !== pb) return pa - pb;
    const da = Math.abs(a.diferencia);
    const db = Math.abs(b.diferencia);
    if (da !== db) return db - da;
    return a.codigo.localeCompare(b.codigo);
  });

  let totalProfit = 0;
  for (const p of profit.values()) totalProfit += p.cantidad;
  let totalSistema = 0;
  for (const s of sistema.values()) totalSistema += s.cantidad;

  const categoriasOrden: CategoriaConciliacion[] = [
    "NEGATIVO FISCAL",
    "NEGATIVO",
    "FALTANTE",
    "SOBRANTE",
    "BAJO",
    "AGOTADO",
    "SOLO PROFIT",
    "SOLO SISTEMA",
    "COINCIDE",
  ];

  const porCategoria = {} as Record<CategoriaConciliacion, number>;
  for (const cat of categoriasOrden) {
    porCategoria[cat] = filas.filter((f) => cumpleCategoria(f, cat)).length;
  }

  const resumen: ResumenConciliacion = {
    profit_filas: params.itemsProfit.length,
    profit_codigos: profit.size,
    sistema_filas: params.itemsSistema.length,
    sistema_codigos: sistema.size,
    total_profit: redondearCantidad(totalProfit),
    total_sistema: redondearCantidad(totalSistema),
    diferencia_total: redondearCantidad(totalSistema - totalProfit),
    coinciden: filas.filter((f) => f.estado === "COINCIDE").length,
    agotados: filas.filter((f) => f.estado === "AGOTADO").length,
    faltantes: filas.filter((f) => f.diferencia < 0).length,
    sobrantes: filas.filter((f) => f.diferencia > 0).length,
    diferencias: filas.filter((f) => f.diferencia !== 0).length,
    negativos: filas.filter((f) => Boolean(f.alerta)).length,
    negativos_fiscal: filas.filter((f) => f.negativo_fiscal).length,
    bajos: porCategoria["BAJO"],
    equivalencias: equivalenciasUsadas.length,
    ignorados_aplicados: ignoradosEncontrados.size,
    por_categoria: porCategoria,
  };

  return {
    filas,
    resumen,
    profit_info: params.profitInfo,
    almacen_codigo: params.almacenCodigo,
    equivalencias: equivalenciasUsadas,
    advertencias: [...params.profitInfo.advertencias],
  };
}
