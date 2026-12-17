import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { EMPRESA } from "@/lib/empresa";
import type { SolicitudItemListado } from "./types";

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

const ETIQUETA_ESTADO: Record<string, string> = {
  pendiente: "PENDIENTE DE APROBACIÓN",
  aprobada: "APROBADA",
  aplicada: "APROBADA Y APLICADA AL STOCK",
  rechazada: "RECHAZADA",
};

export async function exportarSolicitudPdf(
  sol: SolicitudItemListado
): Promise<void> {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const logo = await cargarLogoDataUrl();
  const ancho = doc.internal.pageSize.getWidth();
  const alto = doc.internal.pageSize.getHeight();
  const margen = 14;

  // Encabezado corporativo
  if (logo) {
    doc.addImage(logo, "PNG", margen, 11, 15, 15);
  }

  const titulo =
    sol.tipo === "traslado"
      ? "SOLICITUD DE TRASLADO ENTRE ALMACENES"
      : "SOLICITUD DE AJUSTE / CAMBIO DE PRODUCTO";

  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(17, 17, 17);
  doc.text(EMPRESA.nombre.toUpperCase(), logo ? margen + 18 : margen, 17);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(82, 82, 91);
  doc.text(titulo, logo ? margen + 18 : margen, 22.5);

  // Correlativo interno + Correlativo Profit
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(224, 0, 16);
  doc.text(sol.correlativo, ancho - margen, 15.5, { align: "right" });

  if (sol.correlativo_profit) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(17, 17, 17);
    doc.text(`Profit: ${sol.correlativo_profit}`, ancho - margen, 20.5, {
      align: "right",
    });
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(82, 82, 91);
  doc.text(
    `Fecha: ${new Date(sol.fecha).toLocaleString("es-VE")}`,
    ancho - margen,
    25.2,
    { align: "right" }
  );

  // Línea roja corporativa
  doc.setDrawColor(224, 0, 16);
  doc.setLineWidth(0.8);
  doc.line(margen, 29, ancho - margen, 29);

  // Bloque de metadatos
  doc.setFillColor(248, 248, 250);
  doc.setDrawColor(228, 228, 231);
  doc.setLineWidth(0.3);
  doc.roundedRect(margen, 33, ancho - margen * 2, 38, 2.5, 2.5, "FD");

  const col1 = margen + 4;
  const col2 = ancho / 2 + 2;

  doc.setFontSize(8.2);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(113, 113, 122);
  doc.text("ESTADO:", col1, 39.5);
  doc.text(
    sol.tipo === "traslado" ? "DESDE (ORIGEN):" : "ALMACÉN:",
    col1,
    46
  );
  doc.text("CLIENTE / SOL.:", col1, 52.5);
  doc.text("DETALLE:", col1, 59.5);

  doc.setFont("helvetica", "bold");
  if (sol.estado === "aplicada" || sol.estado === "aprobada") {
    doc.setTextColor(5, 150, 105);
  } else if (sol.estado === "rechazada") {
    doc.setTextColor(220, 38, 38);
  } else {
    doc.setTextColor(180, 83, 9);
  }
  doc.text(
    ETIQUETA_ESTADO[sol.estado] ?? sol.estado.toUpperCase(),
    col1 + 29,
    39.5
  );

  doc.setFont("helvetica", "bold");
  doc.setTextColor(24, 24, 27);
  const origenTxt = sol.almacen_origen
    ? `${sol.almacen_origen.codigo} · ${sol.almacen_origen.nombre}`
    : "—";
  doc.text(origenTxt, col1 + 29, 46);

  doc.setFont("helvetica", "normal");
  doc.text(
    sol.cliente_referencia || sol.solicitante?.nombre || "—",
    col1 + 29,
    52.5
  );

  // Columna 2
  doc.setFont("helvetica", "bold");
  doc.setTextColor(113, 113, 122);
  doc.text("CORR. PROFIT:", col2, 39.5);
  doc.text(
    sol.tipo === "traslado" ? "AL (DESTINO):" : "DOC. ORIGEN:",
    col2,
    46
  );
  doc.text("RESUELTO POR:", col2, 52.5);

  doc.setFont("helvetica", "bold");
  doc.setTextColor(sol.correlativo_profit ? 17 : 113, 24, 27);
  doc.text(sol.correlativo_profit || "Pendiente de asignar", col2 + 28, 39.5);

  doc.setFont("helvetica", sol.tipo === "traslado" ? "bold" : "normal");
  doc.setTextColor(sol.tipo === "traslado" ? 5 : 24, sol.tipo === "traslado" ? 150 : 24, sol.tipo === "traslado" ? 105 : 27);
  const col2Fila2 =
    sol.tipo === "traslado"
      ? sol.almacen_destino
        ? `${sol.almacen_destino.codigo} · ${sol.almacen_destino.nombre}`
        : "—"
      : sol.documento_origen || "—";
  doc.text(col2Fila2, col2 + 28, 46);

  doc.setFont("helvetica", "normal");
  doc.setTextColor(24, 24, 27);
  const resueltoTxt = sol.aprobador?.nombre
    ? `${sol.aprobador.nombre}${
        sol.resuelto_en
          ? ` (${new Date(sol.resuelto_en).toLocaleDateString("es-VE")})`
          : ""
      }`
    : "Pendiente";
  doc.text(resueltoTxt, col2 + 28, 52.5);

  // Detalle / Motivo (hasta 2 líneas)
  const motivoLineas = doc.splitTextToSize(sol.motivo, ancho - margen * 2 - 25);
  doc.text(motivoLineas.slice(0, 2), col1 + 19, 59.5);

  // Tabla diferenciada según tipo
  if (sol.tipo === "traslado") {
    const totalUnidades = sol.detalles.reduce(
      (acc, d) => acc + Math.abs(d.cantidad),
      0
    );

    autoTable(doc, {
      startY: 77,
      margin: { left: margen, right: margen },
      head: [["#", "Código", "Descripción del Artículo", "DESDE", "AL", "Cant."]],
      body: sol.detalles.map((d, idx) => [
        String(idx + 1),
        d.articulo?.codigo_base ?? "—",
        d.articulo?.descripcion ?? "Artículo",
        sol.almacen_origen?.codigo ?? "—",
        sol.almacen_destino?.codigo ?? "—",
        String(Math.abs(d.cantidad)),
      ]),
      foot: [
        [
          "",
          "",
          `TOTAL (${sol.detalles.length} renglón${sol.detalles.length === 1 ? "" : "es"})`,
          "",
          "",
          `${totalUnidades} u.`,
        ],
      ],
      headStyles: {
        fillColor: [24, 24, 27],
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 8.5,
      },
      footStyles: {
        fillColor: [244, 244, 245],
        textColor: [17, 17, 17],
        fontStyle: "bold",
        fontSize: 8.5,
      },
      bodyStyles: { fontSize: 8.5, textColor: [24, 24, 27] },
      columnStyles: {
        0: { cellWidth: 9, halign: "center" },
        1: { cellWidth: 25, fontStyle: "bold" },
        3: { cellWidth: 18, halign: "center", fontStyle: "bold", textColor: [224, 0, 16] },
        4: { cellWidth: 18, halign: "center", fontStyle: "bold", textColor: [5, 150, 105] },
        5: { cellWidth: 18, halign: "right", fontStyle: "bold" },
      },
      alternateRowStyles: { fillColor: [250, 250, 250] },
    });
  } else {
    const totalEntra = sol.detalles
      .filter((d) => d.cantidad > 0)
      .reduce((acc, d) => acc + d.cantidad, 0);
    const totalSale = sol.detalles
      .filter((d) => d.cantidad < 0)
      .reduce((acc, d) => acc + Math.abs(d.cantidad), 0);

    autoTable(doc, {
      startY: 77,
      margin: { left: margen, right: margen },
      head: [["#", "Código", "Descripción del Artículo", "ENTRA", "SALE"]],
      body: sol.detalles.map((d, idx) => [
        String(idx + 1),
        d.articulo?.codigo_base ?? "—",
        d.articulo?.descripcion ?? "Artículo",
        d.cantidad > 0 ? String(d.cantidad) : "",
        d.cantidad < 0 ? String(Math.abs(d.cantidad)) : "",
      ]),
      foot: [
        [
          "",
          "",
          `TOTALES (${sol.detalles.length} renglón${sol.detalles.length === 1 ? "" : "es"})`,
          totalEntra > 0 ? `${totalEntra} u.` : "0",
          totalSale > 0 ? `${totalSale} u.` : "0",
        ],
      ],
      headStyles: {
        fillColor: [24, 24, 27],
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 8.5,
      },
      footStyles: {
        fillColor: [244, 244, 245],
        textColor: [17, 17, 17],
        fontStyle: "bold",
        fontSize: 8.5,
      },
      bodyStyles: { fontSize: 8.5, textColor: [24, 24, 27] },
      columnStyles: {
        0: { cellWidth: 9, halign: "center" },
        1: { cellWidth: 26, fontStyle: "bold" },
        3: { cellWidth: 22, halign: "right", fontStyle: "bold", textColor: [22, 101, 52] },
        4: { cellWidth: 22, halign: "right", fontStyle: "bold", textColor: [224, 0, 16] },
      },
      alternateRowStyles: { fillColor: [250, 250, 250] },
    });
  }

  // Firmas al pie
  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? 150;
  let firmaY = Math.max(finalY + 26, alto - 45);
  if (firmaY > alto - 28) {
    doc.addPage();
    firmaY = 50;
  }

  const anchoFirma = (ancho - margen * 2 - 16) / 3;
  const etiquetasFirma = [
    { titulo: "Solicitado por", sub: sol.solicitante?.nombre ?? "Almacenista" },
    {
      titulo: "Autorizado por",
      sub: sol.aprobador?.nombre ?? "Gerencia / Admin",
    },
    { titulo: "Recibido / Ejecutado por", sub: "Almacén Principal" },
  ];

  doc.setDrawColor(113, 113, 122);
  doc.setLineWidth(0.35);

  etiquetasFirma.forEach((f, idx) => {
    const x = margen + idx * (anchoFirma + 8);
    doc.line(x, firmaY, x + anchoFirma, firmaY);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(24, 24, 27);
    doc.text(f.titulo, x + anchoFirma / 2, firmaY + 4.5, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(113, 113, 122);
    doc.text(f.sub, x + anchoFirma / 2, firmaY + 8.5, { align: "center" });
  });

  doc.setFontSize(7.5);
  doc.setTextColor(161, 161, 170);
  doc.text(
    `Documento generado por Sistema de Inventario · ${new Date().toLocaleString("es-VE")}`,
    ancho / 2,
    alto - 8,
    { align: "center" }
  );

  doc.save(`${sol.correlativo}.pdf`);
}
