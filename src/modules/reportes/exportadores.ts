import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { EMPRESA } from "@/lib/empresa";
import {
  renderGraficaBarrasCantidad,
  renderGraficaBarrasFrecuencia,
  renderGraficaDonaDistribucion,
  renderGraficaEvolucionLinea,
} from "./graficas-pdf";
import type {
  CategoriaDistribucionId,
  EstadisticasInventario,
  MovimientoExportRow,
  SolicitudExportRow,
} from "./types";

function fechaArchivo(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function descargarBlob(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function cargarLogoDataUrl(): Promise<string | null> {
  try {
    const r = await fetch("/logo.png");
    if (!r.ok) return null;
    const blob = await r.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

const META_CATEGORIA: Record<
  CategoriaDistribucionId,
  {
    nombre: string;
    prioridad: string;
    accion: string;
    excelBg: string;
    excelFg: string;
    pdfBg: [number, number, number];
    pdfFg: [number, number, number];
  }
> = {
  rotacion_activa: {
    nombre: "Rotación Activa",
    prioridad: "Normal",
    accion: "Monitoreo continuo",
    excelBg: "FFD9EAD3",
    excelFg: "FF166534",
    pdfBg: [217, 234, 211],
    pdfFg: [22, 101, 52],
  },
  stock_estancado: {
    nombre: "Stock Estancado",
    prioridad: "Atención",
    accion: "Estrategia de liquidación / promoción",
    excelBg: "FFFFF2CC",
    excelFg: "FF854D0E",
    pdfBg: [255, 242, 204],
    pdfFg: [133, 77, 14],
  },
  agotados: {
    nombre: "Agotados (Stock Cero)",
    prioridad: "Alta",
    accion: "Reposición y orden de compra",
    excelBg: "FFFCE4D6",
    excelFg: "FFC2410C",
    pdfBg: [252, 228, 214],
    pdfFg: [194, 65, 12],
  },
  negativos: {
    nombre: "Stock en Negativo",
    prioridad: "Crítica",
    accion: "Auditoría física y ajuste inmediato",
    excelBg: "FFFECACA",
    excelFg: "FFB91C1C",
    pdfBg: [254, 202, 202],
    pdfFg: [185, 28, 28],
  },
};

function construirDiagnosticoLineas(stats: EstadisticasInventario): string[] {
  const r = stats.resumen;
  const total = Math.max(r.total_articulos, 1);
  const pctEstancado = ((r.stock_estancado / total) * 100).toFixed(1);
  const pctAgotado = ((r.agotados / total) * 100).toFixed(1);
  const negativos = stats.explorador
    .filter((e) => e.categoria_id === "negativos")
    .slice(0, 5);

  const l1 = `• ${pctEstancado}% del catálogo no ha registrado salidas en el período (${r.stock_estancado} artículos estancados).`;
  const l2 =
    r.agotados_con_demanda > 0
      ? `• Se detectan ${r.agotados} artículos agotados (${pctAgotado}%), ${r.agotados_con_demanda} con demanda histórica y riesgo de ventas perdidas.`
      : `• Se detectan ${r.agotados} artículos agotados (${pctAgotado}% del catálogo).`;
  const l3 =
    negativos.length > 0
      ? `• Alerta crítica inmediata en: ${negativos
          .map((n) => `${n.codigo_base} (${n.stock_actual} und)`)
          .join(", ")}${
          r.negativos > negativos.length
            ? ` y ${r.negativos - negativos.length} más.`
            : "."
        }`
      : "• Sin artículos en stock negativo. El saldo actual no presenta inconsistencias críticas.";

  return [l1, l2, l3];
}

function construirAnalisisFreqVol(stats: EstadisticasInventario): string[] {
  const f1 = stats.top_frecuencia[0];
  const f2 = stats.top_frecuencia[1];
  const c1 = stats.top_cantidad[0];
  if (!f1 || !c1) {
    return ["• No se registraron suficientes salidas en este período para el comparativo."];
  }

  const lineas: string[] = [];
  if (f2) {
    lineas.push(
      `• ${f1.codigo_base} y ${f2.codigo_base} lideran en transacciones de salida (${f1.frecuencia} y ${f2.frecuencia} despachos), marcando la mayor recurrencia en mostrador.`
    );
  } else {
    lineas.push(
      `• ${f1.codigo_base} lidera las transacciones con ${f1.frecuencia} despachos en el período.`
    );
  }

  const prom =
    c1.frecuencia > 0 ? (c1.unidades_salida / c1.frecuencia).toFixed(1) : "0";
  lineas.push(
    `• ${c1.codigo_base} encabeza el volumen con ${c1.unidades_salida} u. (${(
      c1.pct_total ?? 0
    ).toFixed(1)}%), promediando ${prom} u./despacho.`
  );
  lineas.push(
    "• Este cruce permite priorizar disponibilidad inmediata de mostrador para repuestos recurrentes y planificación de lotes para alto volumen."
  );
  return lineas;
}

/**
 * EXPORTADOR EXCEL CORPORATIVO (ExcelJS)
 * - Colores corporativos, bordes, encabezados congelados y AutoFilter nativo en todas las hojas.
 * - Catálogo Completo con TODOS los artículos (para que el equipo filtre libremente).
 * - Incluye estadísticas y detalle de Salidas, Entradas, Traslados y Ajustes + Solicitudes.
 */
export async function exportarReporteExcel(
  stats: EstadisticasInventario,
  etiquetaPeriodo: string,
  etiquetaAlmacen: string,
  movimientos: MovimientoExportRow[] = [],
  solicitudes: SolicitudExportRow[] = []
): Promise<void> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = `${EMPRESA.nombre} Stock`;
  wb.created = new Date();

  const bordeFino = {
    top: { style: "thin" as const, color: { argb: "FFD4D4D8" } },
    left: { style: "thin" as const, color: { argb: "FFD4D4D8" } },
    bottom: { style: "thin" as const, color: { argb: "FFD4D4D8" } },
    right: { style: "thin" as const, color: { argb: "FFD4D4D8" } },
  };

  const r = stats.resumen;
  const diagnostico = construirDiagnosticoLineas(stats);

  // =========================================================================
  // HOJA 1: PANEL GERENCIAL
  // =========================================================================
  const wsPanel = wb.addWorksheet("Panel Gerencial", {
    views: [{ showGridLines: true }],
  });
  wsPanel.columns = [
    { width: 32 },
    { width: 16 },
    { width: 14 },
    { width: 14 },
    { width: 42 },
  ];

  // Banner título
  wsPanel.mergeCells("A1:E1");
  const cTitulo = wsPanel.getCell("A1");
  cTitulo.value = `${EMPRESA.nombre.toUpperCase()} — PANEL DE CONTROL GERENCIAL DE INVENTARIO`;
  cTitulo.font = { name: "Calibri", size: 14, bold: true, color: { argb: "FFFFFFFF" } };
  cTitulo.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE00010" } };
  cTitulo.alignment = { vertical: "middle", horizontal: "center" };
  wsPanel.getRow(1).height = 28;

  wsPanel.mergeCells("A2:E2");
  const cSub = wsPanel.getCell("A2");
  cSub.value = `Período: ${etiquetaPeriodo}   |   Almacén: ${etiquetaAlmacen}   |   Generado: ${new Date().toLocaleString("es-VE")}`;
  cSub.font = { name: "Calibri", size: 10, italic: true, color: { argb: "FF3F3F46" } };
  cSub.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF4F4F5" } };
  cSub.alignment = { vertical: "middle", horizontal: "center" };
  wsPanel.getRow(2).height = 20;

  // Bloque KPIs
  wsPanel.addRow([]);
  const hdrKpi = wsPanel.addRow(["INDICADOR CLAVE", "VALOR", "", "DETALLE / ALCANCE", ""]);
  wsPanel.mergeCells(`D${hdrKpi.number}:E${hdrKpi.number}`);
  hdrKpi.eachCell((cell) => {
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF18181B" } };
    cell.alignment = { vertical: "middle" };
  });
  hdrKpi.height = 22;

  const kpis: [string, number, string][] = [
    ["Artículos activos evaluados", r.total_articulos, "100% del catálogo activo"],
    ["Unidades totales en stock", r.unidades_totales, "Existencia física/sistema actual"],
    ["Total movimientos en período", r.movimientos_periodo, "Salidas, entradas, traslados y ajustes"],
    ["Unidades salientes (despachos)", r.unidades_salidas, "Salidas registradas en el intervalo"],
    ["Unidades entrantes", r.unidades_entradas, "Recepciones / compras / devoluciones"],
    [
      "Traslados entre almacenes (unid.)",
      r.unidades_traslados ?? 0,
      `${r.count_traslados ?? 0} operación(es) de traslado`,
    ],
    [
      "Ajustes de inventario (saldo neto)",
      r.unidades_ajustes ?? 0,
      `${r.count_ajustes ?? 0} operación(es) de ajuste`,
    ],
    ["Artículos con rotación activa", r.rotacion_activa, "Con salidas en el período"],
    ["Artículos con stock estancado", r.stock_estancado, "Stock > 0 sin salidas en el período"],
    [
      "Artículos agotados (stock 0)",
      r.agotados,
      `${r.agotados_con_demanda} con demanda histórica`,
    ],
    ["Artículos bajo stock mínimo", r.bajo_minimo, "Por debajo del mínimo configurado"],
    ["Artículos en stock negativo", r.negativos, "Inconsistencias críticas por auditar"],
  ];

  kpis.forEach(([ind, val, det], idx) => {
    const row = wsPanel.addRow([ind, val, "", det, ""]);
    wsPanel.mergeCells(`D${row.number}:E${row.number}`);
    row.height = 19;
    row.getCell(1).font = { name: "Calibri", size: 10, bold: idx >= 10 };
    row.getCell(2).numFmt = "#,##0";
    row.getCell(2).font = {
      name: "Calibri",
      size: 10.5,
      bold: true,
      color: { argb: idx === 11 && val > 0 ? "FFE00010" : "FF111111" },
    };
    row.getCell(2).alignment = { horizontal: "right", vertical: "middle" };
    row.getCell(4).font = { name: "Calibri", size: 9.5, color: { argb: "FF52525B" } };
    for (let c = 1; c <= 5; c++) {
      row.getCell(c).border = bordeFino;
      if (idx % 2 === 1) {
        row.getCell(c).fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFFAFAFA" },
        };
      }
    }
  });

  // Distribución del Estado del Inventario
  wsPanel.addRow([]);
  const secDist = wsPanel.addRow(["DISTRIBUCIÓN DEL ESTADO DEL INVENTARIO"]);
  wsPanel.mergeCells(`A${secDist.number}:E${secDist.number}`);
  secDist.getCell(1).font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
  secDist.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE00010" } };
  secDist.getCell(1).alignment = { vertical: "middle", horizontal: "center" };
  secDist.height = 22;

  const hdrDist = wsPanel.addRow([
    "Categoría de Estado",
    "Prioridad",
    "Artículos",
    "% Catálogo",
    "Acción Recomendada",
  ]);
  hdrDist.height = 20;
  hdrDist.eachCell((cell, col) => {
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF18181B" } };
    cell.alignment = {
      horizontal: col === 2 ? "center" : col === 3 || col === 4 ? "right" : "left",
      vertical: "middle",
    };
    cell.border = bordeFino;
  });

  stats.distribucion.forEach((d) => {
    const meta = META_CATEGORIA[d.id];
    const row = wsPanel.addRow([
      d.categoria,
      d.prioridad,
      d.articulos,
      d.porcentaje / 100,
      d.accion,
    ]);
    row.height = 20;
    row.getCell(1).font = { name: "Calibri", size: 10, bold: true };
    row.getCell(2).alignment = { horizontal: "center", vertical: "middle" };
    row.getCell(2).font = { name: "Calibri", size: 10, bold: true, color: { argb: meta.excelFg } };
    row.getCell(2).fill = { type: "pattern", pattern: "solid", fgColor: { argb: meta.excelBg } };
    row.getCell(3).numFmt = "#,##0";
    row.getCell(3).font = { name: "Calibri", size: 10, bold: true };
    row.getCell(3).alignment = { horizontal: "right", vertical: "middle" };
    row.getCell(4).numFmt = "0.0%";
    row.getCell(4).alignment = { horizontal: "right", vertical: "middle" };
    row.getCell(5).font = { name: "Calibri", size: 9.5, color: { argb: "FF3F3F46" } };
    row.eachCell((cell) => {
      cell.border = bordeFino;
    });
  });

  const rowTotalDist = wsPanel.addRow([
    "Total Catálogo Evaluado",
    "—",
    r.total_articulos,
    1,
    "100% Cobertura",
  ]);
  rowTotalDist.height = 20;
  rowTotalDist.eachCell((cell, col) => {
    cell.font = { name: "Calibri", size: 10, bold: true };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE4E4E7" } };
    cell.border = bordeFino;
    if (col === 2) cell.alignment = { horizontal: "center" };
    if (col === 3) {
      cell.numFmt = "#,##0";
      cell.alignment = { horizontal: "right" };
    }
    if (col === 4) {
      cell.numFmt = "0.0%";
      cell.alignment = { horizontal: "right" };
    }
  });

  // Diagnóstico Estratégico
  wsPanel.addRow([]);
  const secDiag = wsPanel.addRow(["DIAGNÓSTICO ESTRATÉGICO GERENCIAL"]);
  wsPanel.mergeCells(`A${secDiag.number}:E${secDiag.number}`);
  secDiag.getCell(1).font = { name: "Calibri", size: 10.5, bold: true, color: { argb: "FFFFFFFF" } };
  secDiag.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF27272A" } };
  secDiag.getCell(1).alignment = { vertical: "middle", horizontal: "left" };
  secDiag.height = 21;

  diagnostico.forEach((linea) => {
    const row = wsPanel.addRow([linea]);
    wsPanel.mergeCells(`A${row.number}:E${row.number}`);
    row.getCell(1).font = { name: "Calibri", size: 10, color: { argb: "FF18181B" } };
    row.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
    row.getCell(1).alignment = { wrapText: true, vertical: "middle" };
    row.getCell(1).border = bordeFino;
    row.height = 22;
  });

  // =========================================================================
  // HOJA 2: CATÁLOGO COMPLETO (TODOS LOS ARTÍCULOS CON AUTOFILTER)
  // =========================================================================
  const wsCat = wb.addWorksheet("Catalogo Completo", {
    views: [{ state: "frozen", ySplit: 4, showGridLines: true }],
  });

  wsCat.columns = [
    { width: 15 }, // Código
    { width: 44 }, // Descripción
    { width: 9 },  // Unidad
    { width: 14 }, // Precio Ref
    { width: 16 }, // Ubicación
    { width: 24 }, // Almacenes
    { width: 13 }, // Stock Actual
    { width: 13 }, // Stock Mínimo
    { width: 22 }, // Estado Distribución
    { width: 12 }, // Prioridad
    { width: 15 }, // Salidas
    { width: 15 }, // Frecuencia
    { width: 15 }, // Entradas
    { width: 15 }, // Traslados
    { width: 16 }, // Ajustes Neto
    { width: 16 }, // Demanda Histórica
    { width: 34 }, // Acción Recomendada
  ];

  wsCat.mergeCells("A1:Q1");
  const catTit = wsCat.getCell("A1");
  catTit.value = `${EMPRESA.nombre.toUpperCase()} — CATÁLOGO COMPLETO Y ESTADÍSTICAS POR ARTÍCULO (${stats.explorador.length} artículos)`;
  catTit.font = { name: "Calibri", size: 13, bold: true, color: { argb: "FFFFFFFF" } };
  catTit.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE00010" } };
  catTit.alignment = { vertical: "middle", horizontal: "left" };
  wsCat.getRow(1).height = 26;

  wsCat.mergeCells("A2:Q2");
  const catSub = wsCat.getCell("A2");
  catSub.value = `Período: ${etiquetaPeriodo} · Almacén: ${etiquetaAlmacen} · Usa los filtros de la fila 4 para armar reportes personalizados.`;
  catSub.font = { name: "Calibri", size: 9.5, italic: true, color: { argb: "FF3F3F46" } };
  catSub.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF4F4F5" } };
  wsCat.getRow(2).height = 19;

  wsCat.addRow([]);

  const catHeaders = [
    "Código",
    "Descripción",
    "Unidad",
    "Precio Ref ($)",
    "Ubicación",
    "Stock por Almacén",
    "Stock Actual",
    "Stock Mínimo",
    "Estado Inventario",
    "Prioridad",
    "Salidas (u.)",
    "Frec. Salidas",
    "Entradas (u.)",
    "Traslados (u.)",
    "Ajustes Neto",
    "Demanda Hist.",
    "Acción Recomendada",
  ];
  const rowCatHdr = wsCat.addRow(catHeaders);
  rowCatHdr.height = 24;
  rowCatHdr.eachCell((cell) => {
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF18181B" } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = bordeFino;
  });

  // Ordenar alfabéticamente por código para comodidad del analista en Excel
  const catalogoOrdenado = [...stats.explorador].sort((a, b) =>
    a.codigo_base.localeCompare(b.codigo_base)
  );

  catalogoOrdenado.forEach((it, idx) => {
    const meta = META_CATEGORIA[it.categoria_id];
    const row = wsCat.addRow([
      it.codigo_base,
      it.descripcion,
      it.unidad,
      it.precio_ref ?? 0,
      it.ubicacion || "—",
      it.almacenes_texto || "—",
      it.stock_actual,
      it.stock_minimo ?? 0,
      meta.nombre,
      meta.prioridad,
      it.salidas_periodo,
      it.frecuencia_periodo,
      it.entradas_periodo ?? 0,
      it.traslados_periodo ?? 0,
      it.ajustes_periodo ?? 0,
      it.tiene_demanda_historica ? "Sí" : "No",
      meta.accion,
    ]);
    row.height = 19;

    row.eachCell((cell, col) => {
      cell.font = { name: "Calibri", size: 9.5, color: { argb: "FF18181B" } };
      cell.border = bordeFino;
      if (idx % 2 === 1) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFAFAFA" } };
      }
      if (col === 1) cell.font = { name: "Calibri", size: 9.5, bold: true };
      if (col === 3 || col === 16) cell.alignment = { horizontal: "center" };
      if (col === 4) {
        cell.numFmt = "$#,##0.00";
        cell.alignment = { horizontal: "right" };
      }
      if (col >= 7 && col <= 8) {
        cell.numFmt = "#,##0";
        cell.alignment = { horizontal: "right" };
      }
      if (col >= 11 && col <= 15) {
        cell.numFmt = "#,##0";
        cell.alignment = { horizontal: "right" };
      }
    });

    // Destacar estado y prioridad con color corporativo
    row.getCell(9).fill = { type: "pattern", pattern: "solid", fgColor: { argb: meta.excelBg } };
    row.getCell(9).font = { name: "Calibri", size: 9.5, bold: true, color: { argb: meta.excelFg } };
    row.getCell(10).fill = { type: "pattern", pattern: "solid", fgColor: { argb: meta.excelBg } };
    row.getCell(10).font = { name: "Calibri", size: 9.5, bold: true, color: { argb: meta.excelFg } };
    row.getCell(10).alignment = { horizontal: "center" };

    if (it.stock_actual < 0) {
      row.getCell(7).font = { name: "Calibri", size: 9.5, bold: true, color: { argb: "FFE00010" } };
    } else if (it.stock_actual === 0) {
      row.getCell(7).font = { name: "Calibri", size: 9.5, bold: true, color: { argb: "FFC2410C" } };
    }
  });

  wsCat.autoFilter = {
    from: "A4",
    to: `Q${Math.max(4, catalogoOrdenado.length + 4)}`,
  };

  // =========================================================================
  // HOJA 3: MOVIMIENTOS Y AUDITORÍA (SALIDAS, ENTRADAS, TRASLADOS Y AJUSTES)
  // =========================================================================
  const wsMov = wb.addWorksheet("Movimientos y Auditoria", {
    views: [{ state: "frozen", ySplit: 4, showGridLines: true }],
  });
  wsMov.columns = [
    { width: 19 }, // Fecha
    { width: 13 }, // Tipo
    { width: 20 }, // Correlativo
    { width: 15 }, // Origen
    { width: 15 }, // Destino
    { width: 26 }, // Cliente
    { width: 14 }, // Código
    { width: 38 }, // Descripción
    { width: 11 }, // Cantidad
    { width: 13 }, // Stock Ant
    { width: 13 }, // Stock Nuevo
    { width: 32 }, // Nota
  ];

  wsMov.mergeCells("A1:L1");
  wsMov.getCell("A1").value = `BITÁCORA DE MOVIMIENTOS — SALIDAS, ENTRADAS, TRASLADOS Y AJUSTES (${movimientos.length} líneas)`;
  wsMov.getCell("A1").font = { name: "Calibri", size: 12.5, bold: true, color: { argb: "FFFFFFFF" } };
  wsMov.getCell("A1").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF18181B" } };
  wsMov.getRow(1).height = 25;

  wsMov.mergeCells("A2:L2");
  wsMov.getCell("A2").value = `Período: ${etiquetaPeriodo} · Almacén: ${etiquetaAlmacen} · Filtra por la columna "Tipo" para aislar Traslados, Ajustes, Entradas o Salidas.`;
  wsMov.getCell("A2").font = { name: "Calibri", size: 9.5, italic: true, color: { argb: "FF52525B" } };
  wsMov.getCell("A2").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF4F4F5" } };
  wsMov.getRow(2).height = 19;

  wsMov.addRow([]);

  const hdrMov = wsMov.addRow([
    "Fecha",
    "Tipo",
    "Correlativo Profit",
    "Almacén Origen",
    "Almacén Destino",
    "Cliente",
    "Código",
    "Descripción",
    "Cantidad",
    "Stock Ant.",
    "Stock Nuevo",
    "Nota / Referencia",
  ]);
  hdrMov.height = 22;
  hdrMov.eachCell((cell) => {
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE00010" } };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.border = bordeFino;
  });

  const COLOR_TIPO: Record<string, { bg: string; fg: string }> = {
    salida: { bg: "FFFEE2E2", fg: "FFB91C1C" },
    entrada: { bg: "FFDCFCE7", fg: "FF166534" },
    traslado: { bg: "FFDBEAFE", fg: "FF1D4ED8" },
    ajuste: { bg: "FFFEF3C7", fg: "FF92400E" },
  };

  movimientos.forEach((m, idx) => {
    const row = wsMov.addRow([
      m.fecha,
      m.tipo.toUpperCase(),
      m.correlativo_profit || "—",
      m.almacen_origen || "—",
      m.almacen_destino || "—",
      m.cliente || "—",
      m.codigo_base,
      m.descripcion,
      m.cantidad,
      m.stock_anterior,
      m.stock_nuevo,
      m.nota || "",
    ]);
    row.height = 18.5;
    row.eachCell((cell, col) => {
      cell.font = { name: "Calibri", size: 9.5 };
      cell.border = bordeFino;
      if (idx % 2 === 1) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFAFAFA" } };
      }
      if (col === 7) cell.font = { name: "Calibri", size: 9.5, bold: true };
      if (col >= 9 && col <= 11) {
        cell.numFmt = "#,##0";
        cell.alignment = { horizontal: "right" };
      }
    });
    const ct = COLOR_TIPO[m.tipo.toLowerCase()];
    if (ct) {
      row.getCell(2).fill = { type: "pattern", pattern: "solid", fgColor: { argb: ct.bg } };
      row.getCell(2).font = { name: "Calibri", size: 9.5, bold: true, color: { argb: ct.fg } };
      row.getCell(2).alignment = { horizontal: "center" };
    }
  });

  wsMov.autoFilter = {
    from: "A4",
    to: `L${Math.max(4, movimientos.length + 4)}`,
  };

  // =========================================================================
  // HOJA 4: SOLICITUDES DE TRASLADOS Y AJUSTES
  // =========================================================================
  const wsSol = wb.addWorksheet("Solicitudes Trasl. y Ajust.", {
    views: [{ state: "frozen", ySplit: 4, showGridLines: true }],
  });
  wsSol.columns = [
    { width: 18 },
    { width: 22 },
    { width: 12 },
    { width: 14 },
    { width: 15 },
    { width: 15 },
    { width: 14 },
    { width: 38 },
    { width: 11 },
    { width: 34 },
    { width: 20 },
    { width: 20 },
  ];

  wsSol.mergeCells("A1:L1");
  wsSol.getCell("A1").value = `SOLICITUDES DE TRASLADOS Y AJUSTES (${solicitudes.length} líneas)`;
  wsSol.getCell("A1").font = { name: "Calibri", size: 12.5, bold: true, color: { argb: "FFFFFFFF" } };
  wsSol.getCell("A1").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF18181B" } };
  wsSol.getRow(1).height = 25;

  wsSol.mergeCells("A2:L2");
  wsSol.getCell("A2").value = "Registro auditable de solicitudes aprobadas, aplicadas, pendientes y rechazadas.";
  wsSol.getCell("A2").font = { name: "Calibri", size: 9.5, italic: true, color: { argb: "FF52525B" } };
  wsSol.getCell("A2").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF4F4F5" } };
  wsSol.getRow(2).height = 19;

  wsSol.addRow([]);

  const hdrSol = wsSol.addRow([
    "Fecha",
    "Correlativo",
    "Tipo",
    "Estado",
    "Almacén Origen",
    "Almacén Destino",
    "Código",
    "Descripción",
    "Cantidad",
    "Motivo",
    "Solicitado Por",
    "Resuelto Por",
  ]);
  hdrSol.height = 22;
  hdrSol.eachCell((cell) => {
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE00010" } };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.border = bordeFino;
  });

  solicitudes.forEach((s, idx) => {
    const row = wsSol.addRow([
      s.fecha,
      s.correlativo,
      s.tipo.toUpperCase(),
      s.estado.toUpperCase(),
      s.almacen_origen || "—",
      s.almacen_destino || "—",
      s.codigo_base,
      s.descripcion,
      s.cantidad,
      s.motivo,
      s.solicitado_por,
      s.resuelto_por,
    ]);
    row.height = 18.5;
    row.eachCell((cell, col) => {
      cell.font = { name: "Calibri", size: 9.5 };
      cell.border = bordeFino;
      if (idx % 2 === 1) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFAFAFA" } };
      }
      if (col === 2 || col === 7) cell.font = { name: "Calibri", size: 9.5, bold: true };
      if (col === 3 || col === 4) cell.alignment = { horizontal: "center" };
      if (col === 9) {
        cell.numFmt = "#,##0";
        cell.alignment = { horizontal: "right" };
      }
    });
  });

  wsSol.autoFilter = {
    from: "A4",
    to: `L${Math.max(4, solicitudes.length + 4)}`,
  };

  // =========================================================================
  // HOJA 5: RANKINGS Y EVOLUCIÓN
  // =========================================================================
  const wsRank = wb.addWorksheet("Rankings y Evolucion", {
    views: [{ showGridLines: true }],
  });
  wsRank.columns = [
    { width: 8 },
    { width: 16 },
    { width: 42 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
  ];

  // Top 15 Rotación
  const t1 = wsRank.addRow(["TOP 15 ARTÍCULOS CON MAYOR ROTACIÓN (UNIDADES)"]);
  wsRank.mergeCells(`A${t1.number}:G${t1.number}`);
  t1.getCell(1).font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
  t1.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE00010" } };
  t1.height = 22;

  const h1 = wsRank.addRow(["#", "Código", "Descripción", "Unidades", "% Total", "Frecuencia", "Stock Actual"]);
  h1.eachCell((c) => {
    c.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF18181B" } };
    c.border = bordeFino;
  });
  stats.top_cantidad.forEach((t, i) => {
    const row = wsRank.addRow([
      i + 1,
      t.codigo_base,
      t.descripcion,
      t.unidades_salida,
      (t.pct_total ?? 0) / 100,
      t.frecuencia,
      t.stock_actual,
    ]);
    row.getCell(4).numFmt = "#,##0";
    row.getCell(5).numFmt = "0.0%";
    row.getCell(6).numFmt = "#,##0";
    row.getCell(7).numFmt = "#,##0";
    row.eachCell((c) => {
      c.border = bordeFino;
      c.font = { name: "Calibri", size: 9.5 };
    });
  });

  wsRank.addRow([]);

  // Top 15 Frecuencia
  const t2 = wsRank.addRow(["TOP 15 ARTÍCULOS CON MAYOR FRECUENCIA DE SALIDAS"]);
  wsRank.mergeCells(`A${t2.number}:G${t2.number}`);
  t2.getCell(1).font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
  t2.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1D4ED8" } };
  t2.height = 22;

  const h2 = wsRank.addRow(["#", "Código", "Descripción", "Frecuencia", "% Salidas", "Unidades", "Stock Actual"]);
  h2.eachCell((c) => {
    c.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF18181B" } };
    c.border = bordeFino;
  });
  stats.top_frecuencia.forEach((t, i) => {
    const row = wsRank.addRow([
      i + 1,
      t.codigo_base,
      t.descripcion,
      t.frecuencia,
      (t.pct_salidas ?? 0) / 100,
      t.unidades_salida,
      t.stock_actual,
    ]);
    row.getCell(4).numFmt = "#,##0";
    row.getCell(5).numFmt = "0.0%";
    row.getCell(6).numFmt = "#,##0";
    row.getCell(7).numFmt = "#,##0";
    row.eachCell((c) => {
      c.border = bordeFino;
      c.font = { name: "Calibri", size: 9.5 };
    });
  });

  wsRank.addRow([]);

  // Evolución Semanal
  const t3 = wsRank.addRow(["EVOLUCIÓN SEMANAL DE MOVIMIENTOS"]);
  wsRank.mergeCells(`A${t3.number}:G${t3.number}`);
  t3.getCell(1).font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
  t3.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF27272A" } };
  t3.height = 22;

  const h3 = wsRank.addRow([
    "Semana",
    "Clave",
    "Total Movimientos",
    "Salidas (u.)",
    "Entradas (u.)",
    "Traslados (u.)",
    "Ajustes Neto",
  ]);
  h3.eachCell((c) => {
    c.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF18181B" } };
    c.border = bordeFino;
  });
  stats.serie_semanal.forEach((s) => {
    const row = wsRank.addRow([
      s.etiqueta,
      s.clave,
      s.movimientos,
      s.salidas,
      s.entradas,
      s.traslados ?? 0,
      s.ajustes ?? 0,
    ]);
    for (let col = 3; col <= 7; col++) row.getCell(col).numFmt = "#,##0";
    row.eachCell((c) => {
      c.border = bordeFino;
      c.font = { name: "Calibri", size: 9.5 };
    });
  });

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  descargarBlob(blob, `Panel_Gerencial_Completo_${fechaArchivo()}.xlsx`);
}

/**
 * EXPORTADOR PDF EJECUTIVO RESUMIDO (Estética moderna del sistema, A4 vertical en 2 páginas limpias)
 * - Página 1: KPIs ejecutivos, Gráfica de Pastel + Distribución, Diagnóstico Estratégico y Evolución de Salidas.
 * - Página 2: Gráficas Top 8 Rotación y Frecuencia, Top 5 Clientes y Alertas Prioritarias resumidas.
 */
export async function exportarReportePdf(
  stats: EstadisticasInventario,
  etiquetaPeriodo: string,
  etiquetaAlmacen: string,
  desdeIso?: string,
  hastaIso?: string
): Promise<void> {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth(); // 210mm
  const H = doc.internal.pageSize.getHeight(); // 297mm
  const M = 13;
  const innerW = W - M * 2; // 184mm
  const r = stats.resumen;

  const serieEvolucion =
    stats.serie_semanal.length > 0 ? stats.serie_semanal : stats.serie_mensual;

  const imgDona = renderGraficaDonaDistribucion(stats.distribucion);
  const imgEvolucion = renderGraficaEvolucionLinea(serieEvolucion);
  const imgBarrasCant = renderGraficaBarrasCantidad(stats.top_cantidad);
  const imgBarrasFreq = renderGraficaBarrasFrecuencia(stats.top_frecuencia);
  const logo = await cargarLogoDataUrl();

  const dibujarPie = (pagina: number, totalPaginas: number) => {
    doc.setDrawColor(228, 228, 231);
    doc.setLineWidth(0.25);
    doc.line(M, H - 11, W - M, H - 11);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.2);
    doc.setTextColor(113, 113, 122);
    doc.text(
      `${EMPRESA.nombre} Stock · Reporte Gerencial Resumido (${etiquetaPeriodo})`,
      M,
      H - 6.5
    );
    doc.text(`Página ${pagina} de ${totalPaginas}`, W - M, H - 6.5, {
      align: "right",
    });
  };

  // =========================================================================
  // PÁGINA 1: RESUMEN EJECUTIVO, DISTRIBUCIÓN Y EVOLUCIÓN
  // =========================================================================
  if (logo) {
    doc.addImage(logo, "PNG", M, 10, 13, 13);
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(17, 17, 17);
  doc.text(EMPRESA.nombre.toUpperCase(), logo ? M + 16 : M, 15.2);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(82, 82, 91);
  doc.text("Reporte Gerencial de Inventario y Rotación", logo ? M + 16 : M, 20.6);

  // Pill de periodo arriba a la derecha
  const textoRango =
    desdeIso || hastaIso
      ? `${desdeIso || "Inicio"} a ${hastaIso || "Hoy"}`
      : etiquetaPeriodo;
  doc.setFillColor(244, 244, 245);
  doc.setDrawColor(228, 228, 231);
  doc.setLineWidth(0.25);
  doc.roundedRect(W - M - 64, 10.5, 64, 11.5, 2, 2, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(24, 24, 27);
  doc.text(textoRango, W - M - 3, 15, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.8);
  doc.setTextColor(113, 113, 122);
  doc.text(
    `${etiquetaAlmacen} · ${new Date().toLocaleDateString("es-VE")}`,
    W - M - 3,
    19.8,
    { align: "right" }
  );

  // Línea sutil roja corporativa
  doc.setDrawColor(224, 0, 16);
  doc.setLineWidth(0.65);
  doc.line(M, 26, W - M, 26);

  // 4 Tarjetas KPI modernas (estilo web UI)
  const kpiY = 30;
  const kpiH = 22;
  const kpiGap = 3.5;
  const kpiW = (innerW - kpiGap * 3) / 4;

  const kpiCards = [
    {
      label: "UNIDADES SALIENTES",
      val: r.unidades_salidas.toLocaleString("es-VE"),
      sub: `Entradas: +${r.unidades_entradas.toLocaleString("es-VE")} u.`,
      acento: [224, 0, 16] as [number, number, number],
      bg: [255, 255, 255] as [number, number, number],
      borde: [228, 228, 231] as [number, number, number],
      valColor: [24, 24, 27] as [number, number, number],
    },
    {
      label: "TOTAL MOVIMIENTOS",
      val: r.movimientos_periodo.toLocaleString("es-VE"),
      sub: `Trasl.: ${r.count_traslados ?? 0} · Ajust.: ${r.count_ajustes ?? 0}`,
      acento: [37, 99, 235] as [number, number, number],
      bg: [255, 255, 255] as [number, number, number],
      borde: [228, 228, 231] as [number, number, number],
      valColor: [24, 24, 27] as [number, number, number],
    },
    {
      label: "ARTÍCULOS AGOTADOS",
      val: r.agotados.toLocaleString("es-VE"),
      sub: `${r.agotados_con_demanda} con demanda hist.`,
      acento: [249, 115, 22] as [number, number, number],
      bg: [255, 251, 235] as [number, number, number],
      borde: [253, 186, 116] as [number, number, number],
      valColor: [234, 88, 12] as [number, number, number],
    },
    {
      label: "STOCK EN NEGATIVO",
      val: r.negativos.toLocaleString("es-VE"),
      sub: r.negativos > 0 ? "Requiere auditoría" : "Sin inconsistencias",
      acento: [224, 0, 16] as [number, number, number],
      bg: (r.negativos > 0 ? [254, 242, 242] : [255, 255, 255]) as [number, number, number],
      borde: (r.negativos > 0 ? [252, 165, 165] : [228, 228, 231]) as [number, number, number],
      valColor: (r.negativos > 0 ? [224, 0, 16] : [22, 163, 74]) as [number, number, number],
    },
  ];

  kpiCards.forEach((k, i) => {
    const x = M + i * (kpiW + kpiGap);
    doc.setFillColor(...k.bg);
    doc.setDrawColor(...k.borde);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, kpiY, kpiW, kpiH, 2.5, 2.5, "FD");

    // Barra superior fina de color acento
    doc.setFillColor(...k.acento);
    doc.roundedRect(x + 3, kpiY + 2.2, 10, 1, 0.5, 0.5, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.4);
    doc.setTextColor(113, 113, 122);
    doc.text(k.label, x + 3, kpiY + 6.8);

    doc.setFontSize(14);
    doc.setTextColor(...k.valColor);
    doc.text(k.val, x + 3, kpiY + 14.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.5);
    doc.setTextColor(113, 113, 122);
    doc.text(k.sub, x + 3, kpiY + 19.5);
  });

  // Card: Distribución del Estado del Inventario (Gráfica de Pastel + Tarjetas de Categoría)
  const distY = 57;
  const distH = 74;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(228, 228, 231);
  doc.setLineWidth(0.3);
  doc.roundedRect(M, distY, innerW, distH, 3, 3, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(24, 24, 27);
  doc.text("Distribución del Estado del Inventario", M + 5, distY + 7);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(113, 113, 122);
  doc.text(
    `Cobertura 100% · ${r.total_articulos} artículos activos · ${r.unidades_totales.toLocaleString("es-VE")} unidades en stock`,
    M + 5,
    distY + 11.8
  );

  // Dona a la izquierda
  doc.addImage(imgDona, "PNG", M + 4, distY + 14, 68, 54);

  // Lista moderna de categorías a la derecha (matching GraficaPastelInventario)
  const listX = M + 76;
  const listW = innerW - 81;
  const colorPuntos: Record<CategoriaDistribucionId, [number, number, number]> = {
    rotacion_activa: [34, 197, 94],
    stock_estancado: [250, 204, 21],
    agotados: [249, 115, 22],
    negativos: [224, 0, 16],
  };

  stats.distribucion.forEach((d, idx) => {
    const ry = distY + 15.5 + idx * 13.5;
    const meta = META_CATEGORIA[d.id];
    const dot = colorPuntos[d.id];

    doc.setFillColor(250, 250, 250);
    doc.setDrawColor(228, 228, 231);
    doc.setLineWidth(0.2);
    doc.roundedRect(listX, ry, listW, 11.5, 2, 2, "FD");

    doc.setFillColor(...dot);
    doc.circle(listX + 4.5, ry + 5.75, 1.8, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.2);
    doc.setTextColor(24, 24, 27);
    doc.text(d.categoria, listX + 9, ry + 5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.8);
    doc.setTextColor(113, 113, 122);
    doc.text(`${d.prioridad} · ${d.accion}`, listX + 9, ry + 9.2);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(...meta.pdfFg);
    doc.text(String(d.articulos), listX + listW - 3.5, ry + 5.2, {
      align: "right",
    });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.2);
    doc.setTextColor(113, 113, 122);
    doc.text(`${d.porcentaje.toFixed(1)}%`, listX + listW - 3.5, ry + 9.2, {
      align: "right",
    });
  });

  // Card Oscura: Diagnóstico Estratégico Gerencial (estilo web UI zinc-900)
  const diagY = 136;
  const diagH = 42;
  doc.setFillColor(24, 24, 27);
  doc.roundedRect(M, diagY, innerW, diagH, 3, 3, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(248, 113, 113);
  doc.text("DIAGNÓSTICO ESTRATÉGICO GERENCIAL", M + 5, diagY + 7);

  const diagLineas = construirDiagnosticoLineas(stats);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  doc.setTextColor(244, 244, 245);
  let dy = diagY + 14;
  diagLineas.forEach((linea) => {
    const wrapped = doc.splitTextToSize(linea, innerW - 10);
    doc.text(wrapped.slice(0, 2), M + 5, dy);
    dy += wrapped.length > 1 ? 10 : 7.8;
  });

  // Card: Evolución de Salidas por Ventas (Línea Roja moderna)
  const evoY = 183;
  const evoH = 92;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(228, 228, 231);
  doc.setLineWidth(0.3);
  doc.roundedRect(M, evoY, innerW, evoH, 3, 3, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(24, 24, 27);
  doc.text("Evolución de Salidas por Ventas", M + 5, evoY + 7);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(113, 113, 122);
  doc.text(
    stats.serie_semanal.length > 0
      ? "Tendencia semanal de unidades despachadas"
      : "Tendencia mensual de unidades despachadas",
    M + 5,
    evoY + 11.8
  );

  doc.addImage(imgEvolucion, "PNG", M + 4, evoY + 15, innerW - 8, 72);

  dibujarPie(1, 2);

  // =========================================================================
  // PÁGINA 2: ROTACIÓN TOP 8, FRECUENCIA, CLIENTES Y ALERTAS CLAVE
  // =========================================================================
  doc.addPage();

  // Mini cabecera página 2
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(24, 24, 27);
  doc.text(`${EMPRESA.nombre.toUpperCase()} — Rotación, Frecuencia y Focos de Atención`, M, 14);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(113, 113, 122);
  doc.text(`${etiquetaPeriodo} · ${etiquetaAlmacen}`, W - M, 14, {
    align: "right",
  });
  doc.setDrawColor(224, 0, 16);
  doc.setLineWidth(0.5);
  doc.line(M, 17, W - M, 17);

  // Bloque 2 columnas: Gráfica Rotación (izq) + Gráfica Frecuencia (der)
  const gY = 22;
  const gH = 74;
  const halfW = (innerW - 4) / 2;

  // Card Izquierda: Top 8 Unidades
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(228, 228, 231);
  doc.setLineWidth(0.3);
  doc.roundedRect(M, gY, halfW, gH, 3, 3, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(24, 24, 27);
  doc.text("Top 8 Mayor Rotación (Unidades)", M + 4, gY + 6.5);
  doc.addImage(imgBarrasCant, "PNG", M + 2.5, gY + 9.5, halfW - 5, 61);

  // Card Derecha: Top 8 Frecuencia
  const rightX = M + halfW + 4;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(228, 228, 231);
  doc.roundedRect(rightX, gY, halfW, gH, 3, 3, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(24, 24, 27);
  doc.text("Top 8 Mayor Frecuencia (Despachos)", rightX + 4, gY + 6.5);
  doc.addImage(imgBarrasFreq, "PNG", rightX + 2.5, gY + 9.5, halfW - 5, 61);

  // Banda breve: Análisis Frecuencia vs Volumen
  const anY = 100;
  const analisisLineas = construirAnalisisFreqVol(stats).slice(0, 2);
  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(191, 219, 254);
  doc.setLineWidth(0.25);
  doc.roundedRect(M, anY, innerW, 20, 2.5, 2.5, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.4);
  doc.setTextColor(30, 64, 175);
  doc.text("ANÁLISIS FRECUENCIA VS VOLUMEN", M + 4, anY + 5.5);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.4);
  doc.setTextColor(30, 58, 138);
  let ay = anY + 10.5;
  analisisLineas.forEach((l) => {
    const wTxt = doc.splitTextToSize(l, innerW - 8);
    doc.text(wTxt[0] ?? "", M + 4, ay);
    ay += 4.8;
  });

  // Tabla compacta: Top 8 Artículos con Mayor Salida
  const tRotY = 126;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(24, 24, 27);
  doc.text("Detalle Resumido — Top 8 Rotación", M, tRotY);

  const top8 = stats.top_cantidad.slice(0, 8);
  autoTable(doc, {
    startY: tRotY + 2.5,
    margin: { left: M, right: M },
    head: [["#", "Código", "Descripción", "Unid.", "% Total", "Frec.", "Stock"]],
    body:
      top8.length > 0
        ? top8.map((t, i) => [
            String(i + 1),
            t.codigo_base,
            t.descripcion.slice(0, 48),
            String(t.unidades_salida),
            `${(t.pct_total ?? 0).toFixed(1)}%`,
            `${t.frecuencia}×`,
            String(t.stock_actual),
          ])
        : [["—", "—", "Sin salidas registradas en el período", "0", "0%", "0", "0"]],
    theme: "striped",
    headStyles: {
      fillColor: [24, 24, 27],
      textColor: [255, 255, 255],
      fontSize: 7.5,
      cellPadding: 1.8,
    },
    bodyStyles: { fontSize: 7.5, textColor: [39, 39, 42], cellPadding: 1.6 },
    columnStyles: {
      0: { cellWidth: 8, halign: "center", fontStyle: "bold" },
      1: { cellWidth: 22, fontStyle: "bold" },
      3: { cellWidth: 14, halign: "right", fontStyle: "bold", textColor: [224, 0, 16] },
      4: { cellWidth: 15, halign: "right" },
      5: { cellWidth: 13, halign: "right" },
      6: { cellWidth: 15, halign: "right", fontStyle: "bold" },
    },
  });

  const yAfterTop8 =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? 185) + 7;

  // Bloque inferior resumido: Top 5 Clientes (izq) + Alertas Prioritarias Top 6 (der)
  const top5Cli = stats.top_clientes.slice(0, 5);
  const top6Alertas = stats.alertas.slice(0, 6);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(24, 24, 27);
  doc.text("Top 5 Clientes del Período", M, yAfterTop8);
  doc.text(
    `Alertas Prioritarias (${stats.alertas.length} total)`,
    rightX,
    yAfterTop8
  );

  autoTable(doc, {
    startY: yAfterTop8 + 2.5,
    margin: { left: M, right: W - (M + halfW) },
    tableWidth: halfW,
    head: [["Cliente", "Desp.", "Unid."]],
    body:
      top5Cli.length > 0
        ? top5Cli.map((c) => [
            c.nombre.slice(0, 28),
            String(c.despachos),
            String(c.unidades),
          ])
        : [["Sin salidas con cliente", "—", "—"]],
    theme: "grid",
    headStyles: { fillColor: [244, 244, 245], textColor: [24, 24, 27], fontSize: 7.2, cellPadding: 1.5 },
    bodyStyles: { fontSize: 7.2, cellPadding: 1.5 },
    columnStyles: {
      1: { cellWidth: 13, halign: "right", fontStyle: "bold" },
      2: { cellWidth: 15, halign: "right" },
    },
  });

  autoTable(doc, {
    startY: yAfterTop8 + 2.5,
    margin: { left: rightX, right: M },
    tableWidth: halfW,
    head: [["Estado", "Código", "Descripción", "Stock"]],
    body:
      top6Alertas.length > 0
        ? top6Alertas.map((a) => [
            a.tipo_alerta.toUpperCase(),
            a.codigo_base,
            a.descripcion.slice(0, 22),
            String(a.cantidad),
          ])
        : [["OK", "—", "Sin alertas críticas", "—"]],
    theme: "grid",
    headStyles: { fillColor: [244, 244, 245], textColor: [24, 24, 27], fontSize: 7.2, cellPadding: 1.5 },
    bodyStyles: { fontSize: 7, cellPadding: 1.4 },
    columnStyles: {
      0: { cellWidth: 17, fontStyle: "bold" },
      1: { cellWidth: 18, fontStyle: "bold" },
      3: { cellWidth: 13, halign: "right", fontStyle: "bold" },
    },
    didParseCell(data) {
      if (data.section === "body" && data.column.index === 0) {
        const alerta = top6Alertas[data.row.index];
        if (alerta?.tipo_alerta === "negativo") {
          data.cell.styles.textColor = [224, 0, 16];
        } else if (alerta?.tipo_alerta === "agotado") {
          data.cell.styles.textColor = [234, 88, 12];
        } else {
          data.cell.styles.textColor = [161, 98, 7];
        }
      }
    },
  });

  // Nota al pie indicando que el detalle completo está en el Excel
  doc.setFont("helvetica", "italic");
  doc.setFontSize(7);
  doc.setTextColor(113, 113, 122);
  doc.text(
    "Nota: Este PDF presenta el resumen gerencial. Para filtrar los " +
      `${r.total_articulos} artículos, traslados y ajustes completos, utiliza "Exportar Excel".`,
    M,
    H - 14.5
  );

  dibujarPie(2, 2);

  doc.save(`Reporte_Gerencial_${fechaArchivo()}.pdf`);
}
