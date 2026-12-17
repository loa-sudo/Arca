import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { EMPRESA } from "@/lib/empresa";
import type { ResultadoConciliacion } from "./types";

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

export async function exportarConciliacionExcel(
  res: ResultadoConciliacion
): Promise<void> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = `${EMPRESA.nombre} Stock`;
  wb.created = new Date();

  const borde = {
    top: { style: "thin" as const, color: { argb: "FFD4D4D8" } },
    left: { style: "thin" as const, color: { argb: "FFD4D4D8" } },
    bottom: { style: "thin" as const, color: { argb: "FFD4D4D8" } },
    right: { style: "thin" as const, color: { argb: "FFD4D4D8" } },
  };

  const r = res.resumen;

  // 1. Resumen
  const wsRes = wb.addWorksheet("Resumen");
  wsRes.columns = [{ width: 32 }, { width: 22 }, { width: 36 }];
  wsRes.mergeCells("A1:C1");
  wsRes.getCell("A1").value = `${EMPRESA.nombre.toUpperCase()} — CONCILIACIÓN PROFIT PLUS 2K8 VS SISTEMA`;
  wsRes.getCell("A1").font = { name: "Calibri", size: 13, bold: true, color: { argb: "FFFFFFFF" } };
  wsRes.getCell("A1").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE00010" } };
  wsRes.getRow(1).height = 26;

  wsRes.mergeCells("A2:C2");
  wsRes.getCell("A2").value = `Archivo: ${res.profit_info.nombre} · Almacén: ${res.almacen_codigo} · Fecha Profit: ${res.profit_info.fecha || "—"}`;
  wsRes.getCell("A2").font = { name: "Calibri", size: 9.5, italic: true };
  wsRes.getRow(2).height = 19;

  wsRes.addRow([]);
  const rowsRes: [string, number | string, string][] = [
    ["Códigos en Profit (agrupados)", r.profit_codigos, `${r.profit_filas} líneas (fiscal + -F)`],
    ["Códigos en Sistema", r.sistema_codigos, `${r.sistema_filas} registros en ${res.almacen_codigo}`],
    ["Total unidades Profit", r.total_profit, "Suma fiscal + -F"],
    ["Total unidades Sistema", r.total_sistema, "Stock actual en BD"],
    ["Diferencia total (Sistema - Profit)", r.diferencia_total, "Positivo = sobra · Negativo = falta"],
    ["Coinciden exacto", r.coinciden, "Sin diferencia"],
    ["Con diferencia", r.diferencias, `${r.faltantes} faltantes · ${r.sobrantes} sobrantes`],
    ["NEGATIVOS FISCALES (sin -F)", r.negativos_fiscal, "Stock fiscal < 0 en Profit"],
    ["Agotados (0 en ambos)", r.agotados, "Sin existencia"],
  ];

  rowsRes.forEach(([k, v, nota], idx) => {
    const row = wsRes.addRow([k, v, nota]);
    row.getCell(1).font = { name: "Calibri", size: 10, bold: idx === 7 };
    row.getCell(2).numFmt = "#,##0";
    row.getCell(2).alignment = { horizontal: "right" };
    row.getCell(2).font = {
      name: "Calibri",
      size: 10.5,
      bold: true,
      color: { argb: idx === 7 && Number(v) > 0 ? "FFE00010" : "FF111111" },
    };
    row.eachCell((c) => {
      c.border = borde;
    });
  });

  // 2. Negativos Fiscales (si existen)
  const negs = res.filas.filter((f) => f.negativo_fiscal);
  if (negs.length > 0) {
    const wsNeg = wb.addWorksheet("Negativos Fiscales", {
      views: [{ state: "frozen", ySplit: 3 }],
    });
    wsNeg.columns = [
      { width: 16 },
      { width: 42 },
      { width: 14 },
      { width: 14 },
      { width: 14 },
      { width: 14 },
      { width: 14 },
      { width: 28 },
    ];
    wsNeg.mergeCells("A1:H1");
    wsNeg.getCell("A1").value = `ALERTA CRÍTICA: STOCK NEGATIVO EN PARTE FISCAL (SIN -F) — ${negs.length} ARTÍCULO(S)`;
    wsNeg.getCell("A1").font = { name: "Calibri", size: 12, bold: true, color: { argb: "FFFFFFFF" } };
    wsNeg.getCell("A1").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE00010" } };
    wsNeg.getRow(1).height = 24;
    wsNeg.addRow([]);
    const hNeg = wsNeg.addRow([
      "Código",
      "Descripción",
      "Stock Fiscal",
      "Stock (-F)",
      "Profit Total",
      "Sistema",
      "Diferencia",
      "Alerta",
    ]);
    hNeg.eachCell((c) => {
      c.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF18181B" } };
      c.border = borde;
    });
    negs.forEach((f) => {
      const row = wsNeg.addRow([
        f.codigo,
        f.descripcion,
        f.profit_fiscal ?? 0,
        f.profit_no_fiscal ?? 0,
        f.profit,
        f.sistema,
        f.diferencia,
        f.alerta,
      ]);
      row.getCell(3).font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFE00010" } };
      row.getCell(3).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEE2E2" } };
      for (let c = 3; c <= 7; c++) {
        row.getCell(c).numFmt = "#,##0";
        row.getCell(c).alignment = { horizontal: "right" };
      }
      row.eachCell((c) => {
        c.border = borde;
      });
    });
    wsNeg.autoFilter = { from: "A3", to: `H${negs.length + 3}` };
  }

  // 3. Comparación Completa (filtrable)
  const wsAll = wb.addWorksheet("Comparacion Completa", {
    views: [{ state: "frozen", ySplit: 3 }],
  });
  wsAll.columns = [
    { width: 17 },
    { width: 15 },
    { width: 42 },
    { width: 13 },
    { width: 13 },
    { width: 13 },
    { width: 13 },
    { width: 13 },
    { width: 16 },
    { width: 30 },
  ];
  wsAll.mergeCells("A1:J1");
  wsAll.getCell("A1").value = `COMPARACIÓN COMPLETA PROFIT VS SISTEMA (${res.almacen_codigo}) — ${res.filas.length} ARTÍCULOS`;
  wsAll.getCell("A1").font = { name: "Calibri", size: 12, bold: true, color: { argb: "FFFFFFFF" } };
  wsAll.getCell("A1").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF18181B" } };
  wsAll.getRow(1).height = 24;
  wsAll.addRow([]);

  const hAll = wsAll.addRow([
    "Categoría",
    "Código",
    "Descripción",
    "Profit Fiscal",
    "Profit (-F)",
    "Profit Total",
    "Sistema",
    "Diferencia",
    "Ubicación",
    "Alerta",
  ]);
  hAll.eachCell((c) => {
    c.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE00010" } };
    c.border = borde;
  });

  res.filas.forEach((f, idx) => {
    const row = wsAll.addRow([
      f.categoria,
      f.codigo,
      f.descripcion,
      f.profit_fiscal ?? "",
      f.profit_no_fiscal ?? "",
      f.profit,
      f.sistema,
      f.diferencia,
      f.ubicaciones || "—",
      f.alerta,
    ]);
    row.eachCell((c, col) => {
      c.font = { name: "Calibri", size: 9.5 };
      c.border = borde;
      if (idx % 2 === 1) {
        c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFAFAFA" } };
      }
      if (col === 2) c.font = { name: "Calibri", size: 9.5, bold: true };
      if (col >= 4 && col <= 8 && typeof c.value === "number") {
        c.numFmt = "#,##0";
        c.alignment = { horizontal: "right" };
      }
    });
    if (f.negativo_fiscal) {
      row.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEE2E2" } };
      row.getCell(1).font = { name: "Calibri", size: 9.5, bold: true, color: { argb: "FFB91C1C" } };
    }
  });

  wsAll.autoFilter = { from: "A3", to: `J${res.filas.length + 3}` };

  const buffer = await wb.xlsx.writeBuffer();
  descargarBlob(
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    `Conciliacion_${res.almacen_codigo}_${fechaArchivo()}.xlsx`
  );
}

export async function exportarConciliacionPdf(
  res: ResultadoConciliacion
): Promise<void> {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const M = 14;
  const r = res.resumen;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13.5);
  doc.setTextColor(17, 17, 17);
  doc.text(`${EMPRESA.nombre.toUpperCase()} — CONCILIACIÓN PROFIT PLUS 2K8`, M, 16);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Almacén: ${res.almacen_codigo} · Archivo: ${res.profit_info.nombre} · Fecha Profit: ${res.profit_info.fecha || "—"}`,
    M,
    22
  );
  doc.setDrawColor(224, 0, 16);
  doc.setLineWidth(0.7);
  doc.line(M, 25, W - M, 25);

  autoTable(doc, {
    startY: 29,
    margin: { left: M, right: M },
    head: [
      [
        "Profit (u.)",
        "Sistema (u.)",
        "Dif. Total",
        "Coinciden",
        "Diferencias",
        "Neg. Fiscales",
      ],
    ],
    body: [
      [
        String(r.total_profit),
        String(r.total_sistema),
        String(r.diferencia_total),
        String(r.coinciden),
        String(r.diferencias),
        String(r.negativos_fiscal),
      ],
    ],
    theme: "grid",
    headStyles: { fillColor: [24, 24, 27], textColor: [255, 255, 255], fontSize: 8 },
    bodyStyles: { fontSize: 9.5, fontStyle: "bold", halign: "center" },
  });

  let y =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? 48) + 8;

  const negs = res.filas.filter((f) => f.negativo_fiscal);
  if (negs.length > 0) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(224, 0, 16);
    doc.text(
      `ALERTA CRÍTICA: Stock Negativo en Parte Fiscal sin -F (${negs.length})`,
      M,
      y
    );
    y += 3;
    autoTable(doc, {
      startY: y,
      margin: { left: M, right: M },
      head: [["Código", "Descripción", "Fiscal", "(-F)", "Profit Tot.", "Sistema"]],
      body: negs.map((f) => [
        f.codigo,
        f.descripcion.slice(0, 44),
        String(f.profit_fiscal ?? 0),
        String(f.profit_no_fiscal ?? 0),
        String(f.profit),
        String(f.sistema),
      ]),
      theme: "grid",
      headStyles: { fillColor: [224, 0, 16], textColor: [255, 255, 255], fontSize: 8 },
      bodyStyles: { fontSize: 8 },
      columnStyles: {
        0: { fontStyle: "bold", cellWidth: 24 },
        2: { halign: "right", fontStyle: "bold", textColor: [224, 0, 16], cellWidth: 16 },
        3: { halign: "right", cellWidth: 15 },
        4: { halign: "right", cellWidth: 18 },
        5: { halign: "right", cellWidth: 16 },
      },
    });
    y =
      ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
        ?.finalY ?? y + 30) + 8;
  }

  const difs = res.filas.filter((f) => f.diferencia !== 0).slice(0, 60);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(24, 24, 27);
  doc.text(
    `Diferencias Detectadas (${r.diferencias} total, mostrando ${difs.length})`,
    M,
    y
  );
  y += 3;

  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M },
    head: [["Estado", "Código", "Descripción", "Profit", "Sistema", "Dif."]],
    body:
      difs.length > 0
        ? difs.map((f) => [
            f.estado,
            f.codigo,
            f.descripcion.slice(0, 45),
            String(f.profit),
            String(f.sistema),
            f.diferencia > 0 ? `+${f.diferencia}` : String(f.diferencia),
          ])
        : [["OK", "—", "Sin diferencias entre Profit y el sistema", "0", "0", "0"]],
    theme: "striped",
    headStyles: { fillColor: [24, 24, 27], textColor: [255, 255, 255], fontSize: 7.5 },
    bodyStyles: { fontSize: 7.5 },
    columnStyles: {
      0: { cellWidth: 22, fontStyle: "bold" },
      1: { cellWidth: 22, fontStyle: "bold" },
      3: { cellWidth: 15, halign: "right" },
      4: { cellWidth: 16, halign: "right" },
      5: { cellWidth: 14, halign: "right", fontStyle: "bold" },
    },
  });

  doc.save(`Conciliacion_${res.almacen_codigo}_${fechaArchivo()}.pdf`);
}
