import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import {
  generarContenidoQrArticulo,
  type ModoContenidoQr,
} from "@/lib/qr-articulo";

export type FormatoEstanteId = "estandar" | "compacta" | "grande";

export interface DefinicionFormatoEstante {
  id: FormatoEstanteId;
  nombre: string;
  anchoMm: number;
  altoMm: number;
  colsA4: number;
  rowsA4: number;
  descripcion: string;
}

export const FORMATOS_ESTANTE: Record<
  FormatoEstanteId,
  DefinicionFormatoEstante
> = {
  estandar: {
    id: "estandar",
    nombre: "Estándar Estante",
    anchoMm: 95,
    altoMm: 26,
    colsA4: 2,
    rowsA4: 10,
    descripcion: "95 × 26 mm · 20 por hoja A4",
  },
  compacta: {
    id: "compacta",
    nombre: "Compacta / Gaveta",
    anchoMm: 75,
    altoMm: 22,
    colsA4: 2,
    rowsA4: 12,
    descripcion: "75 × 22 mm · 24 por hoja A4",
  },
  grande: {
    id: "grande",
    nombre: "Grande / Rack Alto",
    anchoMm: 125,
    altoMm: 34,
    colsA4: 1,
    rowsA4: 8,
    descripcion: "125 × 34 mm · 8 por hoja A4",
  },
};

export type ColorQrEstante = "#111111" | "#004C97" | "#B8000D";

export interface ItemCalcomaniaEstante {
  articuloId: string;
  codigo: string;
  descripcion: string;
  ubicacionCompleta: string;
  letraUbicacion: string;
  copias: number;
}

export interface OpcionesEstantePdf {
  modo: "a4" | "termica";
  formato: FormatoEstanteId;
  modoQr: ModoContenidoQr;
  baseUrl: string;
  colorQr: ColorQrEstante;
  mostrarUbicacionCompleta: boolean;
  guiasCorte: boolean;
}

const RED_RGB: [number, number, number] = [224, 0, 16];
const INK_RGB: [number, number, number] = [17, 17, 17];
const MUTED_RGB: [number, number, number] = [113, 113, 122];
const DIVIDER_RGB: [number, number, number] = [212, 212, 216];
const CUT_RGB: [number, number, number] = [175, 175, 175];

let airstrikeCacheB64: string | null = null;

async function cargarAirstrikeB64(): Promise<string | null> {
  if (airstrikeCacheB64) return airstrikeCacheB64;
  try {
    const resp = await fetch("/fonts/airstrike.ttf");
    if (!resp.ok) return null;
    const buf = await resp.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    airstrikeCacheB64 = btoa(binary);
    return airstrikeCacheB64;
  } catch {
    return null;
  }
}

async function generarQrEstanteDataUrl(
  texto: string,
  colorHex: ColorQrEstante
): Promise<string | null> {
  try {
    return await QRCode.toDataURL(texto, {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 340,
      color: { dark: colorHex, light: "#FFFFFF" },
    });
  } catch {
    return null;
  }
}

function fitPdfPt(
  doc: jsPDF,
  text: string,
  maxWidthMm: number,
  idealPt: number,
  minPt: number,
  fontName: string,
  style: "normal" | "bold" = "normal"
): number {
  doc.setFont(fontName, style);
  let pt = idealPt;
  while (pt > minPt) {
    doc.setFontSize(pt);
    if (doc.getTextWidth(text) <= maxWidthMm) return pt;
    pt -= 0.4;
  }
  return minPt;
}

/**
 * Dibuja una calcomanía de estante individual en PDF:
 * [ Letra AirStrike ] | [ Código AirStrike rojo + Descripción legible a distancia ] | [ QR ]
 * con línea superior roja corporativa y estética coherente con todo el ecosistema.
 */
async function drawCalcomaniaMm(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  item: ItemCalcomaniaEstante,
  opts: {
    tieneAirstrike: boolean;
    modoQr: ModoContenidoQr;
    baseUrl: string;
    colorQr: ColorQrEstante;
    mostrarUbicacionCompleta: boolean;
    guiasCorte: boolean;
  }
) {
  const airFont = opts.tieneAirstrike ? "Airstrike" : "helvetica";
  const airStyle: "normal" | "bold" = opts.tieneAirstrike ? "normal" : "bold";

  const accentH = Math.max(0.9, h * 0.045);
  const innerTop = y + accentH;
  const innerH = h - accentH;

  // Fondo blanco
  doc.setFillColor(255, 255, 255);
  doc.rect(x, y, w, h, "F");

  // Banda superior fina rojo corporativa (identidad coherente)
  doc.setFillColor(...RED_RGB);
  doc.rect(x, y, w, accentH, "F");

  // 3 compartimentos proporcionales (20% letra | 56% código+descripción | 24% QR)
  const leftW = w * 0.2;
  const rightW = Math.min(w * 0.26, innerH * 1.08);
  const centerX = x + leftW;
  const centerW = w - leftW - rightW;
  const rightX = x + w - rightW;

  // Divisores verticales suaves
  doc.setDrawColor(...DIVIDER_RGB);
  doc.setLineWidth(0.22);
  doc.line(centerX, innerTop + 0.8, centerX, y + h - 0.8);
  doc.line(rightX, innerTop + 0.8, rightX, y + h - 0.8);

  // ---------- 1. LETRA DE UBICACIÓN (AirStrike gigante) ----------
  const letra = (item.letraUbicacion || "-").trim().toUpperCase();
  const mostrarSub =
    opts.mostrarUbicacionCompleta &&
    item.ubicacionCompleta.trim().length > 0 &&
    item.ubicacionCompleta.trim().toUpperCase() !== letra;

  const idealLetraPt = Math.min(innerH * 1.45, 34);
  const letraPt = fitPdfPt(
    doc,
    letra,
    leftW - 2.4,
    idealLetraPt,
    10,
    airFont,
    airStyle
  );
  doc.setFont(airFont, airStyle);
  doc.setFontSize(letraPt);
  doc.setTextColor(...INK_RGB);

  const letraCenterY = mostrarSub
    ? innerTop + innerH * 0.52 + letraPt * 0.11
    : innerTop + innerH * 0.54 + letraPt * 0.12;
  doc.text(letra, x + leftW / 2, letraCenterY, { align: "center" });

  if (mostrarSub) {
    const subTxt = item.ubicacionCompleta.trim().toUpperCase();
    const subPt = fitPdfPt(doc, subTxt, leftW - 1.8, 5.8, 4.2, "helvetica", "bold");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(subPt);
    doc.setTextColor(...MUTED_RGB);
    doc.text(subTxt, x + leftW / 2, y + h - 1.5, { align: "center" });
  }

  // ---------- 2. CENTRO: CÓDIGO (AirStrike rojo) + DESCRIPCIÓN (Courier legible a distancia) ----------
  const padC = 2.0;
  const availCenterW = Math.max(12, centerW - padC * 2);
  const codigo = item.codigo.trim().toUpperCase();
  const idealCodPt = Math.min(innerH * 0.56, 15.5);
  const codPt = fitPdfPt(
    doc,
    codigo,
    availCenterW,
    idealCodPt,
    8.5,
    airFont,
    airStyle
  );

  const descTxt = item.descripcion.trim().toUpperCase();
  const descAvailH = innerH * 0.55;

  let descPt = Math.min(innerH * 0.34, 9.6);
  let descLines: string[] = [];
  for (let pt = descPt; pt >= 5.2; pt -= 0.35) {
    doc.setFont("courier", "bold");
    doc.setFontSize(pt);
    const wrapped = doc.splitTextToSize(descTxt, availCenterW) as string[];
    const lineH = pt * 0.42;
    descPt = pt;
    descLines = wrapped;
    if (wrapped.length <= 3 && wrapped.length * lineH <= descAvailH) {
      break;
    }
  }
  const maxDescLines = Math.max(
    1,
    Math.min(3, Math.floor(descAvailH / (descPt * 0.41)))
  );
  const visLines = descLines.slice(0, maxDescLines);
  const recortada = descLines.length > visLines.length;

  const lineH = descPt * 0.42;
  const gapCodDesc = Math.max(1.6, innerH * 0.08);
  const totalCenterH = codPt * 0.35 + gapCodDesc + visLines.length * lineH;
  const startCenterY =
    innerTop + Math.max(2.0, (innerH - totalCenterH) / 2) + codPt * 0.32;

  doc.setFont(airFont, airStyle);
  doc.setFontSize(codPt);
  doc.setTextColor(...RED_RGB);
  doc.text(codigo, centerX + centerW / 2, startCenterY, { align: "center" });

  doc.setFont("courier", "bold");
  doc.setFontSize(descPt);
  doc.setTextColor(...INK_RGB);
  let dy = startCenterY + gapCodDesc + descPt * 0.22;
  visLines.forEach((ln, idx) => {
    let txt = ln;
    if (recortada && idx === visLines.length - 1) {
      txt = ln.length > 3 ? `${ln.slice(0, -2).trimEnd()}…` : `${ln}…`;
    }
    doc.text(txt, centerX + centerW / 2, dy, { align: "center" });
    dy += lineH;
  });

  // ---------- 3. CÓDIGO QR ----------
  const qrPayload = generarContenidoQrArticulo({
    id: item.articuloId,
    codigo: item.codigo,
    descripcion: item.descripcion,
    modo: opts.modoQr,
    baseUrl: opts.baseUrl,
  });
  const qrDataUrl = await generarQrEstanteDataUrl(qrPayload, opts.colorQr);
  if (qrDataUrl) {
    const qrSide = Math.min(rightW - 2.6, innerH - 2.4);
    const qx = rightX + (rightW - qrSide) / 2;
    const qy = innerTop + (innerH - qrSide) / 2;
    doc.addImage(qrDataUrl, "PNG", qx, qy, qrSide, qrSide);
  }

  // Borde exterior nítido
  doc.setDrawColor(...INK_RGB);
  doc.setLineWidth(0.28);
  doc.rect(x, y, w, h, "S");

  if (opts.guiasCorte) {
    doc.setDrawColor(...CUT_RGB);
    doc.setLineWidth(0.14);
    doc.setLineDashPattern([1.0, 1.0], 0);
    doc.rect(x - 0.6, y - 0.6, w + 1.2, h + 1.2, "S");
    doc.setLineDashPattern([], 0);
  }
}

export async function generarPdfEstantes(
  items: ItemCalcomaniaEstante[],
  opciones: OpcionesEstantePdf
): Promise<{
  doc: jsPDF;
  blobUrl: string;
  totalCalcomanias: number;
  totalPaginas: number;
}> {
  const fmt = FORMATOS_ESTANTE[opciones.formato];
  const airstrikeB64 = await cargarAirstrikeB64();

  const expandidos: ItemCalcomaniaEstante[] = [];
  for (const it of items) {
    const n = Math.max(1, Math.min(50, Math.round(it.copias) || 1));
    for (let i = 0; i < n; i++) expandidos.push(it);
  }

  let doc: jsPDF;
  let totalPaginas = 1;

  const registrar = (d: jsPDF) => {
    if (!airstrikeB64) return false;
    try {
      d.addFileToVFS("airstrike.ttf", airstrikeB64);
      d.addFont("airstrike.ttf", "Airstrike", "normal");
      return true;
    } catch {
      return false;
    }
  };

  if (opciones.modo === "termica") {
    doc = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: [fmt.anchoMm, fmt.altoMm],
    });
    const tieneAirstrike = registrar(doc);
    totalPaginas = Math.max(1, expandidos.length);

    for (let i = 0; i < expandidos.length; i++) {
      if (i > 0 && i % 40 === 0) {
        await new Promise((r) => setTimeout(r, 0));
      }
      if (i > 0) doc.addPage([fmt.anchoMm, fmt.altoMm], "landscape");
      await drawCalcomaniaMm(doc, 0, 0, fmt.anchoMm, fmt.altoMm, expandidos[i], {
        tieneAirstrike,
        modoQr: opciones.modoQr,
        baseUrl: opciones.baseUrl,
        colorQr: opciones.colorQr,
        mostrarUbicacionCompleta: opciones.mostrarUbicacionCompleta,
        guiasCorte: false,
      });
    }
  } else {
    doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    });
    const tieneAirstrike = registrar(doc);

    const aw = 210;
    const ah = 297;
    const gapX = 4;
    const gapY = 2.6;
    const cols = fmt.colsA4;
    const rows = fmt.rowsA4;
    const perPage = cols * rows;
    const usedW = cols * fmt.anchoMm + (cols - 1) * gapX;
    const usedH = rows * fmt.altoMm + (rows - 1) * gapY;
    const ox = (aw - usedW) / 2;
    const oy = (ah - usedH) / 2;
    totalPaginas = Math.max(1, Math.ceil(expandidos.length / perPage));

    for (let i = 0; i < expandidos.length; i++) {
      if (i > 0 && i % 40 === 0) {
        await new Promise((r) => setTimeout(r, 0));
      }
      if (i > 0 && i % perPage === 0) {
        doc.addPage("a4", "portrait");
      }
      const slot = i % perPage;
      const col = slot % cols;
      const row = Math.floor(slot / cols);
      const left = ox + col * (fmt.anchoMm + gapX);
      const top = oy + row * (fmt.altoMm + gapY);

      await drawCalcomaniaMm(doc, left, top, fmt.anchoMm, fmt.altoMm, expandidos[i], {
        tieneAirstrike,
        modoQr: opciones.modoQr,
        baseUrl: opciones.baseUrl,
        colorQr: opciones.colorQr,
        mostrarUbicacionCompleta: opciones.mostrarUbicacionCompleta,
        guiasCorte: opciones.guiasCorte,
      });
    }
  }

  const blob = doc.output("blob");
  const blobUrl = URL.createObjectURL(blob);
  return {
    doc,
    blobUrl,
    totalCalcomanias: expandidos.length,
    totalPaginas,
  };
}

/**
 * Renderiza una vista previa fiel 1:1 en <canvas> de una calcomanía de estante.
 */
export async function renderCalcomaniaEstanteCanvas(
  canvas: HTMLCanvasElement,
  item: ItemCalcomaniaEstante,
  opts: {
    formato: FormatoEstanteId;
    modoQr: ModoContenidoQr;
    baseUrl: string;
    colorQr: ColorQrEstante;
    mostrarUbicacionCompleta: boolean;
  }
): Promise<void> {
  const fmt = FORMATOS_ESTANTE[opts.formato];
  const SCALE = 7;
  const w = fmt.anchoMm;
  const h = fmt.altoMm;
  const px = (mmVal: number) => mmVal * SCALE;
  const ptToPx = (ptVal: number) => ptVal * 0.352778 * SCALE;

  canvas.width = Math.round(px(w));
  canvas.height = Math.round(px(h));
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  try {
    if (document.fonts) {
      await document.fonts.load('28px "Airstrike"');
    }
  } catch {
    // fallback silencioso
  }

  const qrPayload = generarContenidoQrArticulo({
    id: item.articuloId,
    codigo: item.codigo,
    descripcion: item.descripcion,
    modo: opts.modoQr,
    baseUrl: opts.baseUrl,
  });
  const qrUrl = await generarQrEstanteDataUrl(qrPayload, opts.colorQr);
  const qrImg = qrUrl
    ? await new Promise<HTMLImageElement | null>((resolve) => {
        const el = new window.Image();
        el.onload = () => resolve(el);
        el.onerror = () => resolve(null);
        el.src = qrUrl;
      })
    : null;

  const accentH = Math.max(0.9, h * 0.045);
  const innerTop = accentH;
  const innerH = h - accentH;

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, px(w), px(h));

  ctx.fillStyle = "#E00010";
  ctx.fillRect(0, 0, px(w), px(accentH));

  const leftW = w * 0.2;
  const rightW = Math.min(w * 0.26, innerH * 1.08);
  const centerX = leftW;
  const centerW = w - leftW - rightW;
  const rightX = w - rightW;

  ctx.strokeStyle = "#D4D4D8";
  ctx.lineWidth = px(0.24);
  ctx.beginPath();
  ctx.moveTo(px(centerX), px(innerTop + 0.8));
  ctx.lineTo(px(centerX), px(h - 0.8));
  ctx.moveTo(px(rightX), px(innerTop + 0.8));
  ctx.lineTo(px(rightX), px(h - 0.8));
  ctx.stroke();

  const airFont = '"Airstrike", Arial, Helvetica, sans-serif';
  const monoFont = 'Consolas, "Courier New", monospace';

  const fitCanvasPt = (
    text: string,
    maxW: number,
    idealPt: number,
    minPt: number,
    fontFamily: string,
    weight = "400"
  ) => {
    let pt = idealPt;
    while (pt > minPt) {
      ctx.font = `${weight} ${ptToPx(pt)}px ${fontFamily}`;
      if (ctx.measureText(text).width <= px(maxW)) return pt;
      pt -= 0.4;
    }
    return minPt;
  };

  const wrapCanvas = (
    text: string,
    maxW: number,
    pt: number,
    fontFamily: string,
    weight = "700"
  ): string[] => {
    ctx.font = `${weight} ${ptToPx(pt)}px ${fontFamily}`;
    const words = text.split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let current = "";
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width <= px(maxW)) {
        current = test;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
    return lines.length ? lines : ["-"];
  };

  // 1. Letra ubicación en AirStrike
  const letra = (item.letraUbicacion || "-").trim().toUpperCase();
  const mostrarSub =
    opts.mostrarUbicacionCompleta &&
    item.ubicacionCompleta.trim().length > 0 &&
    item.ubicacionCompleta.trim().toUpperCase() !== letra;

  const letraPt = fitCanvasPt(
    letra,
    leftW - 2.4,
    Math.min(innerH * 1.45, 34),
    10,
    airFont,
    "400"
  );
  ctx.font = `400 ${ptToPx(letraPt)}px ${airFont}`;
  ctx.fillStyle = "#111111";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(
    letra,
    px(leftW / 2),
    px(mostrarSub ? innerTop + innerH * 0.44 : innerTop + innerH * 0.51)
  );

  if (mostrarSub) {
    const subTxt = item.ubicacionCompleta.trim().toUpperCase();
    const subPt = fitCanvasPt(
      subTxt,
      leftW - 1.8,
      5.8,
      4.2,
      "Arial, Helvetica, sans-serif",
      "700"
    );
    ctx.font = `700 ${ptToPx(subPt)}px Arial, Helvetica, sans-serif`;
    ctx.fillStyle = "#71717A";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(subTxt, px(leftW / 2), px(h - 1.5));
  }

  // 2. Código en AirStrike rojo + Descripción monoespaciada
  const availCenterW = Math.max(12, centerW - 4.0);
  const codigo = item.codigo.trim().toUpperCase();
  const codPt = fitCanvasPt(
    codigo,
    availCenterW,
    Math.min(innerH * 0.56, 15.5),
    8.5,
    airFont,
    "400"
  );

  const descTxt = item.descripcion.trim().toUpperCase();
  const descAvailH = innerH * 0.55;
  let descPt = Math.min(innerH * 0.34, 9.6);
  let descLines: string[] = [];
  for (let pt = descPt; pt >= 5.2; pt -= 0.35) {
    const wrapped = wrapCanvas(descTxt, availCenterW, pt, monoFont, "700");
    descPt = pt;
    descLines = wrapped;
    if (wrapped.length <= 3 && wrapped.length * (pt * 0.42) <= descAvailH) break;
  }
  const maxDescLines = Math.max(
    1,
    Math.min(3, Math.floor(descAvailH / (descPt * 0.41)))
  );
  const visLines = descLines.slice(0, maxDescLines);
  const recortada = descLines.length > visLines.length;

  const lineH = descPt * 0.42;
  const gapCodDesc = Math.max(1.6, innerH * 0.08);
  const totalCenterH = codPt * 0.35 + gapCodDesc + visLines.length * lineH;
  const startY = innerTop + Math.max(2.0, (innerH - totalCenterH) / 2) + codPt * 0.32;

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.font = `400 ${ptToPx(codPt)}px ${airFont}`;
  ctx.fillStyle = "#E00010";
  ctx.fillText(codigo, px(centerX + centerW / 2), px(startY));

  ctx.font = `700 ${ptToPx(descPt)}px ${monoFont}`;
  ctx.fillStyle = "#111111";
  let dy = startY + gapCodDesc + descPt * 0.22;
  visLines.forEach((ln, idx) => {
    let txt = ln;
    if (recortada && idx === visLines.length - 1) {
      txt = ln.length > 3 ? `${ln.slice(0, -2).trimEnd()}…` : `${ln}…`;
    }
    ctx.fillText(txt, px(centerX + centerW / 2), px(dy));
    dy += lineH;
  });

  // 3. QR Code
  if (qrImg) {
    const qrSide = Math.min(rightW - 2.6, innerH - 2.4);
    const qx = rightX + (rightW - qrSide) / 2;
    const qy = innerTop + (innerH - qrSide) / 2;
    ctx.drawImage(qrImg, px(qx), px(qy), px(qrSide), px(qrSide));
  }

  ctx.strokeStyle = "#111111";
  ctx.lineWidth = px(0.35);
  ctx.strokeRect(px(0.18), px(0.18), px(w - 0.36), px(h - 0.36));
}
