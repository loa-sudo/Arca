import { toPng } from "html-to-image";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { EMPRESA } from "@/lib/empresa";
import {
  calcularTotales,
  formatearMonto,
  type DatosPresupuesto,
} from "./types";

function nombreSeguro(numero: string): string {
  return (numero || "presupuesto").replace(/[^A-Z0-9_-]/gi, "_");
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

export async function exportarPresupuestoImagen(
  elemento: HTMLElement,
  numero: string
): Promise<void> {
  const dataUrl = await toPng(elemento, {
    cacheBust: true,
    pixelRatio: 2,
    backgroundColor: "#ffffff",
  });
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = `Presupuesto_${nombreSeguro(numero)}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

async function cargarLogoDataUrl(): Promise<string | null> {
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

export async function exportarPresupuestoPdf(
  datos: DatosPresupuesto
): Promise<void> {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const ancho = doc.internal.pageSize.getWidth();
  const totales = calcularTotales(datos);

  const logo = await cargarLogoDataUrl();
  if (logo) {
    doc.addImage(logo, "PNG", 14, 11, 18, 18);
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(17, 17, 17);
  doc.text(EMPRESA.nombre.toUpperCase(), logo ? 36 : 14, 18);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(107, 114, 128);
  doc.text("PRESUPUESTO / COTIZACIÓN DE REPUESTOS", logo ? 36 : 14, 24);

  // Bloque número y fecha a la derecha
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(224, 0, 16);
  doc.text(datos.numero || "PRESUPUESTO", ancho - 14, 17, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(55, 65, 81);
  doc.text(`Fecha: ${datos.fecha}`, ancho - 14, 22, { align: "right" });
  if (datos.validez_dias > 0) {
    doc.text(`Validez: ${datos.validez_dias} días`, ancho - 14, 26.5, {
      align: "right",
    });
  }

  // Línea roja corporativa
  doc.setDrawColor(224, 0, 16);
  doc.setLineWidth(0.8);
  doc.line(14, 32, ancho - 14, 32);

  // Datos del cliente
  let y = 39;
  doc.setFillColor(248, 249, 250);
  doc.roundedRect(14, y - 4, ancho - 28, 18, 2, 2, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(17, 17, 17);
  doc.text("CLIENTE:", 18, y + 1);
  doc.setFont("helvetica", "normal");
  doc.text(datos.cliente_nombre || "Cliente general / Contado", 36, y + 1);

  doc.setFont("helvetica", "bold");
  doc.text("RIF / C.I.:", 18, y + 7);
  doc.setFont("helvetica", "normal");
  doc.text(datos.cliente_rif || "—", 36, y + 7);

  doc.setFont("helvetica", "bold");
  doc.text("TELÉFONO:", ancho / 2 + 5, y + 7);
  doc.setFont("helvetica", "normal");
  doc.text(datos.cliente_telefono || "—", ancho / 2 + 27, y + 7);

  y += 20;

  // Tabla de artículos con distintivo fiscal ([IVA 16%] vs (E) Exento)
  const filas = datos.items.map((it, idx) => {
    const sub =
      Math.max(0, Number(it.cantidad) || 0) *
      Math.max(0, Number(it.precio_unitario) || 0);
    const marca = it.aplica_iva ? "[IVA 16%]" : "(E)";
    return [
      String(idx + 1),
      it.codigo || "—",
      `${it.descripcion || "Sin descripción"}  ${marca}`,
      `${it.cantidad} ${it.unidad || "UNI"}`,
      formatearMonto(Number(it.precio_unitario) || 0, datos.moneda),
      formatearMonto(sub, datos.moneda),
    ];
  });

  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    head: [["#", "Código", "Descripción", "Cant.", "P. Unit.", "Subtotal"]],
    body: filas,
    theme: "grid",
    headStyles: {
      fillColor: [17, 17, 17],
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8.5,
    },
    bodyStyles: {
      fontSize: 8.5,
      textColor: [30, 30, 30],
      cellPadding: 2.5,
    },
    alternateRowStyles: {
      fillColor: [250, 250, 250],
    },
    columnStyles: {
      0: { cellWidth: 9, halign: "center" },
      1: { cellWidth: 25, fontStyle: "bold" },
      2: { cellWidth: "auto" },
      3: { cellWidth: 20, halign: "right" },
      4: { cellWidth: 26, halign: "right" },
      5: { cellWidth: 28, halign: "right", fontStyle: "bold" },
    },
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? y + 30;

  let ty = finalY + 8;
  const pageH = doc.internal.pageSize.getHeight();
  if (ty > pageH - 60) {
    doc.addPage();
    ty = 20;
  }

  // Caja de totales alineada a la derecha (Exento, Base Imponible USD/Bs, IVA USD/Bs, IGTF 3%)
  const xLabel = ancho - 92;
  const xVal = ancho - 14;
  const mostrarBs = datos.moneda === "USD" && datos.tasa_cambio > 0;
  const fmtConBs = (monto: number) =>
    mostrarBs
      ? `${formatearMonto(monto, "USD")} (${formatearMonto(
          monto * datos.tasa_cambio,
          "BS"
        )})`
      : formatearMonto(monto, datos.moneda);

  doc.setFontSize(8.5);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(75, 85, 99);
  doc.text("Exento (E):", xLabel, ty);
  doc.setTextColor(17, 17, 17);
  doc.text(formatearMonto(totales.monto_exento, datos.moneda), xVal, ty, {
    align: "right",
  });
  ty += 5;

  doc.setTextColor(75, 85, 99);
  doc.text("Base Imponible (IVA):", xLabel, ty);
  doc.setTextColor(17, 17, 17);
  doc.text(fmtConBs(totales.baseImponible), xVal, ty, {
    align: "right",
  });
  ty += 5;

  if (datos.descuento_porcentaje > 0) {
    doc.setTextColor(75, 85, 99);
    doc.text(`Descuento (${datos.descuento_porcentaje}%):`, xLabel, ty);
    doc.setTextColor(180, 83, 9);
    doc.text(
      `-${formatearMonto(totales.descuento_monto, datos.moneda)}`,
      xVal,
      ty,
      { align: "right" }
    );
    ty += 5;
  }

  if (datos.iva_porcentaje > 0) {
    doc.setTextColor(75, 85, 99);
    doc.text(`IVA (${datos.iva_porcentaje}% s/ Base):`, xLabel, ty);
    doc.setTextColor(17, 17, 17);
    doc.text(fmtConBs(totales.iva_monto), xVal, ty, {
      align: "right",
    });
    ty += 5;
  }

  if (datos.aplicar_igtf && totales.igtf_monto > 0) {
    doc.setTextColor(75, 85, 99);
    doc.text(`IGTF (${datos.igtf_porcentaje || 3}%):`, xLabel, ty);
    doc.setTextColor(17, 17, 17);
    doc.text(fmtConBs(totales.igtf_monto), xVal, ty, {
      align: "right",
    });
    ty += 5;
  }

  ty += 1.5;
  doc.setFillColor(17, 17, 17);
  doc.roundedRect(xLabel - 4, ty - 4.5, 82, 9, 1.5, 1.5, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(255, 255, 255);
  doc.text("TOTAL:", xLabel, ty + 1.5);
  doc.text(formatearMonto(totales.total, datos.moneda), xVal - 2, ty + 1.5, {
    align: "right",
  });
  ty += 10;

  if (mostrarBs) {
    const equivBs = totales.total * datos.tasa_cambio;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(75, 85, 99);
    doc.text(
      `Ref. Total Bs. (Tasa BCV ${datos.tasa_cambio}): ${formatearMonto(equivBs, "BS")}`,
      xVal,
      ty,
      { align: "right" }
    );
    ty += 6;
  }

  // Condiciones / observaciones + leyenda fiscal
  const notasPie = [
    datos.condiciones.trim(),
    "(E) Exento de IVA · [IVA 16%] Gravado con IVA sobre Base Imponible.",
  ]
    .filter(Boolean)
    .join("\n");
  if (notasPie) {
    const condY = Math.max(finalY + 8, ty + 2);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(17, 17, 17);
    doc.text("Condiciones y notas fiscales:", 14, condY);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(75, 85, 99);
    const lineas = doc.splitTextToSize(notasPie, ancho - 28);
    doc.text(lineas, 14, condY + 4.5);
  }

  doc.save(`Presupuesto_${nombreSeguro(datos.numero)}.pdf`);
}

export function exportarPresupuestoExcel(datos: DatosPresupuesto): void {
  const totales = calcularTotales(datos);

  const filas: unknown[][] = [
    [`${EMPRESA.nombre.toUpperCase()} — PRESUPUESTO / COTIZACIÓN`],
    ["Número:", datos.numero, "", "Fecha:", datos.fecha],
    [
      "Cliente:",
      datos.cliente_nombre || "Cliente general / Contado",
      "",
      "Validez:",
      datos.validez_dias > 0 ? `${datos.validez_dias} días` : "—",
    ],
    [
      "RIF / Cédula:",
      datos.cliente_rif || "—",
      "",
      "Teléfono:",
      datos.cliente_telefono || "—",
    ],
    [
      "Moneda:",
      datos.moneda,
      "",
      datos.tasa_cambio > 0 ? "Tasa de cambio:" : "",
      datos.tasa_cambio > 0 ? datos.tasa_cambio : "",
    ],
    [],
    ["#", "Código", "Descripción", "Impuesto", "Unidad", "Cantidad", "Precio Unit.", "Subtotal"],
    ...datos.items.map((it, idx) => [
      idx + 1,
      it.codigo,
      it.descripcion,
      it.aplica_iva ? "IVA 16%" : "Exento (E)",
      it.unidad || "UNI",
      Number(it.cantidad) || 0,
      Number(it.precio_unitario) || 0,
      Number(
        (
          (Number(it.cantidad) || 0) * (Number(it.precio_unitario) || 0)
        ).toFixed(2)
      ),
    ]),
    [],
    ["", "", "", "", "", "", "Subtotal", totales.subtotal],
    ["", "", "", "", "", "", "Exento (E)", totales.monto_exento],
    [
      "",
      "",
      "",
      "",
      "",
      "",
      "Base Imponible",
      totales.baseImponible,
      ...(datos.moneda === "USD" && datos.tasa_cambio > 0
        ? [`Bs. ${(totales.baseImponible * datos.tasa_cambio).toFixed(2)}`]
        : []),
    ],
  ];

  if (datos.descuento_porcentaje > 0) {
    filas.push([
      "",
      "",
      "",
      "",
      "",
      "",
      `Descuento (${datos.descuento_porcentaje}%)`,
      -totales.descuento_monto,
    ]);
  }
  if (datos.iva_porcentaje > 0) {
    filas.push([
      "",
      "",
      "",
      "",
      "",
      "",
      `IVA (${datos.iva_porcentaje}% s/ Base Imp.)`,
      totales.iva_monto,
      ...(datos.moneda === "USD" && datos.tasa_cambio > 0
        ? [`Bs. ${(totales.iva_monto * datos.tasa_cambio).toFixed(2)}`]
        : []),
    ]);
  }
  if (datos.aplicar_igtf && totales.igtf_monto > 0) {
    filas.push([
      "",
      "",
      "",
      "",
      "",
      "",
      `IGTF (${datos.igtf_porcentaje || 3}%)`,
      totales.igtf_monto,
      ...(datos.moneda === "USD" && datos.tasa_cambio > 0
        ? [`Bs. ${(totales.igtf_monto * datos.tasa_cambio).toFixed(2)}`]
        : []),
    ]);
  }
  filas.push(["", "", "", "", "", "", "TOTAL", totales.total]);

  if (datos.moneda === "USD" && datos.tasa_cambio > 0) {
    filas.push([
      "",
      "",
      "",
      "",
      "",
      "",
      `Equivalente Bs. (x${datos.tasa_cambio})`,
      Number((totales.total * datos.tasa_cambio).toFixed(2)),
    ]);
  }

  if (datos.condiciones.trim()) {
    filas.push([], ["Condiciones / Notas:", datos.condiciones.trim()]);
  }

  const hoja = XLSX.utils.aoa_to_sheet(filas);
  hoja["!cols"] = [
    { wch: 5 },
    { wch: 15 },
    { wch: 44 },
    { wch: 12 },
    { wch: 9 },
    { wch: 11 },
    { wch: 24 },
    { wch: 16 },
    { wch: 18 },
  ];

  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hoja, "Presupuesto");
  const buffer = XLSX.write(libro, { bookType: "xlsx", type: "array" });
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  descargarBlob(blob, `Presupuesto_${nombreSeguro(datos.numero)}.xlsx`);
}
