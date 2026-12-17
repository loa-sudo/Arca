import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import ExcelJS from "exceljs";
import { EMPRESA } from "@/lib/empresa";

export interface FilaConteoSemanal {
  articulo_id: string;
  codigo_base: string;
  descripcion: string;
  unidad: string;
  ubicacion: string;
  control_interno: number;
  movimientos_semana: number;
  unidades_salidas: number;
  unidades_entradas: number;
  tiene_pendiente: boolean;
  pendientes_detalle: string;
  es_negativo: boolean;
  motivo_inclusion: string;
}

export interface EntradaConteoManual {
  fisico: string;
  profit: string;
  observacion: string;
}

interface ExportarConteoParams {
  filas: FilaConteoSemanal[];
  entradas: Record<string, EntradaConteoManual>;
  sedeTexto: string;
  almacenTexto: string;
  desde: string;
  hasta: string;
}

function formatFechaCorta(iso: string): string {
  if (!iso) return "";
  const p = iso.slice(0, 10).split("-");
  return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : iso;
}

async function cargarLogoBase64(): Promise<string | null> {
  try {
    const resp = await fetch("/logo.png");
    if (!resp.ok) return null;
    const blob = await resp.blob();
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

export async function exportarConteoSemanalPdf({
  filas,
  entradas,
  sedeTexto,
  almacenTexto,
  desde,
  hasta,
}: ExportarConteoParams): Promise<void> {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const logo = await cargarLogoBase64();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  // Encabezado corporativo
  if (logo) {
    doc.addImage(logo, "PNG", 12, 10, 16, 16);
  }
  const textX = logo ? 31 : 12;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13.5);
  doc.setTextColor(17, 17, 17);
  doc.text("CONTEO FÍSICO SEMANAL DE ARTÍCULOS", textX, 16);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(82, 82, 91);
  doc.text(
    `Sede: ${sedeTexto} · Almacén: ${almacenTexto} · Período auditado: ${formatFechaCorta(
      desde
    )} al ${formatFechaCorta(hasta)}`,
    textX,
    21.5
  );
  doc.text(
    `Artículos incluidos automáticamente (movimientos o pendientes): ${filas.length} · Generado: ${new Date().toLocaleString(
      "es-VE"
    )}`,
    textX,
    25.8
  );

  doc.setDrawColor(224, 0, 16);
  doc.setLineWidth(0.75);
  doc.line(12, 28.5, pageW - 12, 28.5);

  const body = filas.map((f) => {
    const man = entradas[f.articulo_id];
    const fisicoTxt = man?.fisico?.trim() || "";
    const profitTxt = man?.profit?.trim() || "";
    const obsUsuario = man?.observacion?.trim() || "";
    const obsAuto =
      obsUsuario ||
      (f.tiene_pendiente
        ? `Pend.: ${f.pendientes_detalle}`
        : "");

    const sub = [
      f.ubicacion ? `Ubic: ${f.ubicacion}` : "",
      f.tiene_pendiente ? "Con solicitud pendiente" : "",
    ]
      .filter(Boolean)
      .join(" · ");

    return [
      f.codigo_base,
      sub ? `${f.descripcion}\n(${sub})` : f.descripcion,
      String(f.control_interno),
      fisicoTxt,
      profitTxt,
      obsAuto,
    ];
  });

  autoTable(doc, {
    startY: 31,
    margin: { left: 12, right: 12, bottom: 26 },
    head: [
      [
        "CÓDIGO",
        "ARTÍCULO",
        "Control\ninterno",
        "Conteo\nFísico",
        "Conteo del\nsistema (Profit)",
        "Observaciones",
      ],
    ],
    body,
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 8.2,
      cellPadding: { top: 2.4, bottom: 2.4, left: 2.2, right: 2.2 },
      textColor: [24, 24, 27],
      lineColor: [212, 212, 216],
      lineWidth: 0.25,
      valign: "middle",
    },
    headStyles: {
      fillColor: [224, 0, 16], // Rojo primario
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8.3,
      halign: "center",
      valign: "middle",
      lineColor: [184, 0, 13],
      lineWidth: 0.3,
    },
    alternateRowStyles: {
      fillColor: [244, 244, 245],
    },
    columnStyles: {
      0: { cellWidth: 22, fontStyle: "bold", halign: "left" },
      1: { cellWidth: 67, halign: "left" },
      2: { cellWidth: 20, halign: "center", fontStyle: "bold" },
      3: { cellWidth: 22, halign: "center" },
      4: { cellWidth: 25, halign: "center" },
      5: { cellWidth: 30, halign: "left" },
    },
    didDrawCell: (data) => {
      // Líneas divisorias verticales rojas nítidas alrededor de Conteo Físico y Profit (fiel a la planilla de referencia)
      if (data.column.index === 3 || data.column.index === 4 || data.column.index === 5) {
        doc.setDrawColor(224, 0, 16);
        doc.setLineWidth(0.35);
        doc.line(
          data.cell.x,
          data.cell.y,
          data.cell.x,
          data.cell.y + data.cell.height
        );
      }
      if (data.column.index === 5) {
        doc.setDrawColor(224, 0, 16);
        doc.setLineWidth(0.35);
        doc.line(
          data.cell.x + data.cell.width,
          data.cell.y,
          data.cell.x + data.cell.width,
          data.cell.y + data.cell.height
        );
      }
    },
    didDrawPage: () => {
      const pag = doc.getNumberOfPages();
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(113, 113, 122);
      doc.text(
        `${EMPRESA.nombreLegal} — Planilla de Conteo Físico Semanal (${sedeTexto})`,
        12,
        pageH - 7
      );
      doc.text(`Página ${pag}`, pageW - 12, pageH - 7, { align: "right" });
    },
  });

  // Bloque de firmas al final del documento
  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? 60;
  let firmaY = finalY + 12;
  if (firmaY > pageH - 28) {
    doc.addPage();
    firmaY = 28;
  }

  doc.setDrawColor(82, 82, 91);
  doc.setLineWidth(0.3);
  doc.line(18, firmaY + 10, 74, firmaY + 10);
  doc.line(82, firmaY + 10, 138, firmaY + 10);
  doc.line(146, firmaY + 10, 196, firmaY + 10);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(39, 39, 42);
  doc.text("Almacenista / Conteo Físico", 46, firmaY + 14.5, { align: "center" });
  doc.text("Revisión / Profit Sistema", 110, firmaY + 14.5, { align: "center" });
  doc.text("Supervisión / Fecha", 171, firmaY + 14.5, { align: "center" });

  doc.save(`Conteo_Semanal_${desde}_a_${hasta}.pdf`);
}

export async function exportarConteoSemanalExcel({
  filas,
  entradas,
  sedeTexto,
  almacenTexto,
  desde,
  hasta,
}: ExportarConteoParams): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = `${EMPRESA.nombre} Stock`;
  wb.created = new Date();

  const ws = wb.addWorksheet("CONTEO DE ARTICULOS", {
    views: [{ state: "frozen", ySplit: 4 }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: "portrait",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  ws.mergeCells("A1:G1");
  const title = ws.getCell("A1");
  title.value = `${EMPRESA.nombreLegal} — CONTEO FÍSICO SEMANAL DE ARTÍCULOS`;
  title.font = {
    name: "Calibri",
    size: 13,
    bold: true,
    color: { argb: "FFFFFFFF" },
  };
  title.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF18181B" },
  };
  title.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  ws.getRow(1).height = 26;

  ws.mergeCells("A2:G2");
  const meta = ws.getCell("A2");
  meta.value = `Sede: ${sedeTexto} | Almacén: ${almacenTexto} | Período: ${formatFechaCorta(
    desde
  )} al ${formatFechaCorta(hasta)} | Artículos: ${filas.length}`;
  meta.font = { name: "Calibri", size: 10, italic: true, color: { argb: "FF52525B" } };
  ws.getRow(2).height = 18;

  const headers = [
    "CÓDIGO",
    "ARTÍCULO",
    "Control interno",
    "Conteo Físico",
    "Conteo del sistema (Profit)",
    "Diferencia",
    "Observaciones",
  ];

  const headerRow = ws.getRow(4);
  headerRow.height = 28;
  headers.forEach((h, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = h;
    cell.font = {
      name: "Calibri",
      size: 10,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFE00010" },
    };
    cell.alignment = {
      vertical: "middle",
      horizontal: idx >= 2 && idx <= 5 ? "center" : "left",
      wrapText: true,
    };
    cell.border = {
      top: { style: "thin", color: { argb: "FFB8000D" } },
      bottom: { style: "medium", color: { argb: "FFB8000D" } },
      left: { style: "thin", color: { argb: "FFB8000D" } },
      right: { style: "thin", color: { argb: "FFB8000D" } },
    };
  });

  filas.forEach((f, i) => {
    const rowIdx = 5 + i;
    const r = ws.getRow(rowIdx);
    const man = entradas[f.articulo_id];
    const fisicoNum =
      man?.fisico?.trim() !== "" && !Number.isNaN(Number(man?.fisico))
        ? Number(man.fisico)
        : null;
    const profitNum =
      man?.profit?.trim() !== "" && !Number.isNaN(Number(man?.profit))
        ? Number(man.profit)
        : null;
    const obsTxt =
      man?.observacion?.trim() ||
      (f.tiene_pendiente ? `Pendiente: ${f.pendientes_detalle}` : "");

    const bgHex = i % 2 === 0 ? "FFD4D4D8" : "FFFFFFFF";

    r.getCell(1).value = f.codigo_base;
    r.getCell(2).value = f.descripcion;
    r.getCell(3).value = f.control_interno;
    r.getCell(4).value = fisicoNum;
    r.getCell(5).value = profitNum;
    r.getCell(6).value = {
      formula: `IF(D${rowIdx}="","",D${rowIdx}-C${rowIdx})`,
    };
    r.getCell(7).value = obsTxt;

    for (let col = 1; col <= 7; col++) {
      const cell = r.getCell(col);
      cell.font = {
        name: "Calibri",
        size: 10,
        bold: col === 1 || col === 3,
      };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: bgHex },
      };
      cell.alignment = {
        vertical: "middle",
        horizontal: col >= 3 && col <= 6 ? "center" : "left",
      };
      cell.border = {
        top: { style: "thin", color: { argb: "FFA1A1AA" } },
        bottom: { style: "thin", color: { argb: "FFA1A1AA" } },
        left: {
          style: col >= 4 && col <= 7 ? "double" : "thin",
          color: { argb: col >= 4 && col <= 7 ? "FFE00010" : "FFA1A1AA" },
        },
        right: {
          style: col === 7 ? "double" : "thin",
          color: { argb: col === 7 ? "FFE00010" : "FFA1A1AA" },
        },
      };
    }
  });

  ws.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: 4 + filas.length, column: headers.length },
  };

  [14, 46, 15, 15, 22, 13, 30].forEach((w, idx) => {
    ws.getColumn(idx + 1).width = w;
  });

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Conteo_Semanal_${desde}_a_${hasta}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}
