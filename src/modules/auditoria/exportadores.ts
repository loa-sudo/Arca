"use client";

import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { EMPRESA } from "@/lib/empresa";
import {
  etiquetaAccion,
  etiquetaModulo,
  type EventoAuditoriaRow,
} from "./types";

function fmtFecha(iso: string): string {
  return new Date(iso).toLocaleString("es-VE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function resumirJson(obj: Record<string, unknown> | null): string {
  if (!obj) return "";
  return Object.entries(obj)
    .map(([k, v]) => {
      if (v === null || v === undefined || v === "") return null;
      if (typeof v === "object") return `${k}: ${JSON.stringify(v)}`;
      return `${k}: ${String(v)}`;
    })
    .filter(Boolean)
    .join(" | ");
}

export function exportarAuditoriaExcel(
  eventos: EventoAuditoriaRow[],
  nombreEmpresa: string = EMPRESA.nombre
) {
  const filas = eventos.map((e) => ({
    "Fecha y Hora": fmtFecha(e.fecha),
    Usuario: e.usuario_nombre || "Sistema",
    Rol: e.usuario_rol || "sistema",
    Módulo: etiquetaModulo(e.modulo),
    Acción: etiquetaAccion(e.accion),
    Referencia: e.entidad_ref || "",
    Resumen: e.resumen || "",
    Motivo: e.motivo || "",
    "Datos Anteriores": resumirJson(e.datos_anteriores),
    "Datos Nuevos": resumirJson(e.datos_nuevos),
  }));

  const ws = XLSX.utils.json_to_sheet(filas);
  ws["!cols"] = [
    { wch: 20 },
    { wch: 22 },
    { wch: 13 },
    { wch: 16 },
    { wch: 24 },
    { wch: 18 },
    { wch: 46 },
    { wch: 36 },
    { wch: 40 },
    { wch: 44 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Auditoria_Inalterable");
  const stamp = new Date().toISOString().slice(0, 10);
  const slug = nombreEmpresa.replace(/[^a-zA-Z0-9_-]/g, "_");
  XLSX.writeFile(wb, `${slug}_Auditoria_Inalterable_${stamp}.xlsx`);
}

export function exportarAuditoriaPdf(
  eventos: EventoAuditoriaRow[],
  filtroResumen: string,
  nombreEmpresa: string = EMPRESA.nombre
) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const ancho = doc.internal.pageSize.getWidth();

  doc.setFillColor(24, 24, 27);
  doc.rect(0, 0, ancho, 24, "F");
  doc.setFillColor(224, 0, 16);
  doc.rect(0, 24, ancho, 2, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(`${nombreEmpresa} · BITÁCORA DE AUDITORÍA INALTERABLE`, 14, 11);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(212, 212, 216);
  doc.text(
    `Registro de solo lectura protegido a nivel de PostgreSQL · Generado: ${fmtFecha(
      new Date().toISOString()
    )} · ${eventos.length} evento(s)`,
    14,
    18
  );

  doc.setTextColor(82, 82, 91);
  doc.setFontSize(8.5);
  doc.text(`Filtros aplicados: ${filtroResumen}`, 14, 32);

  autoTable(doc, {
    startY: 36,
    head: [
      [
        "Fecha / Hora",
        "Usuario (Rol)",
        "Módulo",
        "Acción",
        "Ref.",
        "Detalle y Motivo",
      ],
    ],
    body: eventos.slice(0, 400).map((e) => [
      fmtFecha(e.fecha),
      `${e.usuario_nombre || "Sistema"}\n(${e.usuario_rol || "sistema"})`,
      etiquetaModulo(e.modulo),
      etiquetaAccion(e.accion),
      e.entidad_ref || "—",
      [e.resumen, e.motivo ? `Motivo: ${e.motivo}` : ""]
        .filter(Boolean)
        .join("\n"),
    ]),
    styles: {
      fontSize: 7.5,
      cellPadding: 2.2,
      valign: "top",
      textColor: [24, 24, 27],
    },
    headStyles: {
      fillColor: [224, 0, 16],
      textColor: [255, 255, 255],
      fontStyle: "bold",
    },
    alternateRowStyles: {
      fillColor: [248, 248, 250],
    },
    columnStyles: {
      0: { cellWidth: 32 },
      1: { cellWidth: 36 },
      2: { cellWidth: 26 },
      3: { cellWidth: 36 },
      4: { cellWidth: 28 },
      5: { cellWidth: "auto" },
    },
  });

  const stamp = new Date().toISOString().slice(0, 10);
  const slug = nombreEmpresa.replace(/[^a-zA-Z0-9_-]/g, "_");
  doc.save(`${slug}_Auditoria_Inalterable_${stamp}.pdf`);
}
