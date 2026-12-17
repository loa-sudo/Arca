import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import JsBarcode from "jsbarcode";
import ExcelJS from "exceljs";
import { EMPRESA } from "@/lib/empresa";
import {
  FORMATOS_ETIQUETA,
  type DefinicionFormato,
  type EtiquetaDraft,
  type EtiquetaEnvioRow,
  type FormatoEtiquetaId,
} from "./types";

const RED_RGB: [number, number, number] = [224, 0, 16]; // Color primario
const INK_RGB: [number, number, number] = [17, 17, 17];
const LIGHT_RGB: [number, number, number] = [245, 245, 245];
const CUT_RGB: [number, number, number] = [170, 170, 170];
const WHITE_RGB: [number, number, number] = [255, 255, 255];

let logoCacheDataUrl: string | null = null;
let logoRatioCache = 1;
let logoImgCache: HTMLImageElement | null = null;
let airstrikeBase64Cache: string | null = null;

async function cargarLogoEmpresa(): Promise<{
  dataUrl: string;
  ratio: number;
  img: HTMLImageElement;
} | null> {
  if (logoCacheDataUrl && logoImgCache) {
    return {
      dataUrl: logoCacheDataUrl,
      ratio: logoRatioCache,
      img: logoImgCache,
    };
  }
  try {
    const resp = await fetch("/logo.png");
    if (!resp.ok) return null;
    const blob = await resp.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = dataUrl;
    });
    const ratio = img.width > 0 && img.height > 0 ? img.width / img.height : 1;
    logoCacheDataUrl = dataUrl;
    logoRatioCache = ratio;
    logoImgCache = img;
    return { dataUrl, ratio, img };
  } catch {
    return null;
  }
}

async function cargarFuenteAirstrikeBase64(): Promise<string | null> {
  if (airstrikeBase64Cache) return airstrikeBase64Cache;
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
    airstrikeBase64Cache = btoa(binary);
    return airstrikeBase64Cache;
  } catch {
    return null;
  }
}

function registrarFuenteAirstrike(doc: jsPDF, b64: string | null): boolean {
  if (!b64) return false;
  try {
    doc.addFileToVFS("airstrike.ttf", b64);
    doc.addFont("airstrike.ttf", "Airstrike", "normal");
    return true;
  } catch {
    return false;
  }
}

export async function generarQrDataUrl(texto: string): Promise<string | null> {
  const val = texto.trim();
  if (!val) return null;
  try {
    return await QRCode.toDataURL(val, {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 380,
      color: { dark: "#111111", light: "#FFFFFF" },
    });
  } catch {
    return null;
  }
}

export function generarCode128Canvas(texto: string): HTMLCanvasElement | null {
  const val = texto.trim();
  if (!val) return null;
  try {
    const canvas = document.createElement("canvas");
    JsBarcode(canvas, val, {
      format: "CODE128",
      displayValue: false,
      margin: 0,
      width: 3,
      height: 68,
      lineColor: "#111111",
      background: "#F5F5F5",
    });
    return canvas;
  } catch {
    return null;
  }
}

/**
 * Cartel de cuidado estrictamente cuadrado (1:1 — 600x600 px) en alta resolución.
 */
function generarCartelCuidadoCuadradoCanvas(
  fragil: boolean,
  ladoArriba: boolean
): HTMLCanvasElement | null {
  if (!fragil && !ladoArriba) return null;
  const S = 600;
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, S, S);

  ctx.strokeStyle = "#111111";
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, S - 10, S - 10);

  const topH = 142;
  ctx.fillStyle = "#111111";
  ctx.fillRect(10, 10, S - 20, topH);

  const drawUpArrow = (cx: number, topY: number, height: number) => {
    ctx.fillStyle = "#FFFFFF";
    const headH = height * 0.46;
    const headW = 48;
    const shaftW = 19;
    ctx.beginPath();
    ctx.moveTo(cx, topY);
    ctx.lineTo(cx - headW / 2, topY + headH);
    ctx.lineTo(cx - shaftW / 2, topY + headH);
    ctx.lineTo(cx - shaftW / 2, topY + height);
    ctx.lineTo(cx + shaftW / 2, topY + height);
    ctx.lineTo(cx + shaftW / 2, topY + headH);
    ctx.lineTo(cx + headW / 2, topY + headH);
    ctx.closePath();
    ctx.fill();
  };

  if (ladoArriba) {
    drawUpArrow(60, 28, 106);
    drawUpArrow(S - 60, 28, 106);
  }

  ctx.fillStyle = "#FFFFFF";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "900 37px Arial, Helvetica, sans-serif";
  if (ladoArriba) {
    ctx.fillText("ESTE LADO", S / 2, 54);
    ctx.fillText("HACIA ARRIBA", S / 2, 104);
  } else {
    ctx.fillText("ATENCIÓN", S / 2, 81);
  }

  const botH = 122;
  const midTop = 10 + topH;
  const midBot = S - 10 - botH;
  const midH = midBot - midTop;

  if (fragil) {
    const cx = S / 2;
    const cupTop = midTop + 18;
    const cupH = midH * 0.54;
    const cupW = 106;
    const bowlBot = cupTop + cupH * 0.62;

    ctx.fillStyle = "#E00010";
    ctx.beginPath();
    ctx.moveTo(cx - cupW / 2, cupTop);
    ctx.lineTo(cx + cupW / 2, cupTop);
    ctx.bezierCurveTo(
      cx + cupW / 2,
      cupTop + cupH * 0.34,
      cx + cupW * 0.28,
      bowlBot,
      cx,
      bowlBot
    );
    ctx.bezierCurveTo(
      cx - cupW * 0.28,
      bowlBot,
      cx - cupW / 2,
      cupTop + cupH * 0.34,
      cx - cupW / 2,
      cupTop
    );
    ctx.closePath();
    ctx.fill();

    ctx.fillRect(cx - 7.5, bowlBot - 2, 15, cupH * 0.3);
    ctx.beginPath();
    ctx.ellipse(cx, cupTop + cupH * 0.94, 42, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(cx + 11, cupTop - 2);
    ctx.lineTo(cx - 10, cupTop + 30);
    ctx.lineTo(cx + 12, cupTop + 52);
    ctx.lineTo(cx - 6, cupTop + 82);
    ctx.stroke();

    ctx.fillStyle = "#E00010";
    ctx.font = "900 88px Arial, Helvetica, sans-serif";
    ctx.fillText("FRÁGIL", S / 2, midBot - 52);
  } else {
    ctx.fillStyle = "#111111";
    const drawBigBlackArrow = (cx: number) => {
      ctx.beginPath();
      ctx.moveTo(cx, midTop + 26);
      ctx.lineTo(cx - 56, midTop + 124);
      ctx.lineTo(cx - 22, midTop + 124);
      ctx.lineTo(cx - 22, midBot - 44);
      ctx.lineTo(cx + 22, midBot - 44);
      ctx.lineTo(cx + 22, midTop + 124);
      ctx.lineTo(cx + 56, midTop + 124);
      ctx.closePath();
      ctx.fill();
    };
    drawBigBlackArrow(S * 0.32);
    drawBigBlackArrow(S * 0.68);
    ctx.fillRect(S * 0.16, midBot - 30, S * 0.68, 16);
  }

  ctx.fillStyle = "#111111";
  ctx.fillRect(10, S - botH - 10, S - 20, botH);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "900 36px Arial, Helvetica, sans-serif";
  ctx.fillText("MANEJE CON CUIDADO", S / 2, S - botH / 2 - 10);

  return canvas;
}

function fitFontPt(
  doc: jsPDF,
  text: string,
  maxWidthMm: number,
  idealPt: number,
  minPt: number,
  fontName = "helvetica",
  style: "normal" | "bold" = "normal"
): number {
  doc.setFont(fontName, style);
  let size = idealPt;
  while (size > minPt) {
    doc.setFontSize(size);
    if (doc.getTextWidth(text) <= maxWidthMm) return size;
    size -= 0.35;
  }
  return minPt;
}

function drawLabeledSingleLinePdf(
  doc: jsPDF,
  x: number,
  y: number,
  label: string,
  value: string,
  maxWidthMm: number,
  sizePt: number,
  opts?: {
    labelColor?: [number, number, number];
    valueColor?: [number, number, number];
    valueBold?: boolean;
  }
) {
  const val = value.trim() || "-";
  const labelColor = opts?.labelColor ?? INK_RGB;
  const valueColor = opts?.valueColor ?? INK_RGB;
  const valStyle = opts?.valueBold ? "bold" : "normal";

  doc.setFont("helvetica", "bold");
  doc.setFontSize(sizePt);
  doc.setTextColor(...labelColor);
  doc.text(label, x, y);

  const labelW = doc.getTextWidth(label) + 1.2;
  const avail = Math.max(8, maxWidthMm - labelW);
  const valPt = fitFontPt(
    doc,
    val,
    avail,
    sizePt,
    Math.max(5.4, sizePt * 0.62),
    "helvetica",
    valStyle
  );

  doc.setFont("helvetica", valStyle);
  doc.setFontSize(valPt);
  doc.setTextColor(...valueColor);
  const clipped = doc.splitTextToSize(val, avail)[0] ?? val;
  doc.text(clipped, x + labelW, y);
}

/**
 * Dibuja un campo "Etiqueta: Valor" que si no cabe cómodo en 1 línea
 * pasa suavemente a 2 líneas sin jamás cortar palabras (ej. Ciudad/Estado largo).
 * Devuelve el nuevo cursor Y después del campo.
 */
function drawSmartFieldPdf(
  doc: jsPDF,
  x: number,
  y: number,
  label: string,
  value: string,
  maxWidthMm: number,
  sizePt: number,
  stepY: number,
  opts?: {
    labelColor?: [number, number, number];
    valueColor?: [number, number, number];
    valueBold?: boolean;
    maxLines?: number;
  }
): number {
  const val = value.trim() || "-";
  const labelColor = opts?.labelColor ?? INK_RGB;
  const valueColor = opts?.valueColor ?? INK_RGB;
  const valStyle: "normal" | "bold" = opts?.valueBold ? "bold" : "normal";
  const maxLines = opts?.maxLines ?? 2;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(sizePt);
  doc.setTextColor(...labelColor);
  doc.text(label, x, y);

  const labelW = doc.getTextWidth(label) + 1.2;
  const avail = maxWidthMm - labelW;

  doc.setFont("helvetica", valStyle);
  doc.setFontSize(sizePt);
  doc.setTextColor(...valueColor);

  // 1) Cabe intacto en la misma línea al tamaño normal
  if (avail > 10 && doc.getTextWidth(val) <= avail) {
    doc.text(val, x + labelW, y);
    return y + stepY;
  }

  // 2) Cabe en la misma línea reduciendo suavemente hasta 80%
  if (avail > 12) {
    const gentlePt = fitFontPt(
      doc,
      val,
      avail,
      sizePt,
      sizePt * 0.78,
      "helvetica",
      valStyle
    );
    doc.setFontSize(gentlePt);
    if (doc.getTextWidth(val) <= avail) {
      doc.text(val, x + labelW, y);
      return y + stepY;
    }
  }

  // 3) Envuelve limpiamente a la siguiente línea usando todo el ancho
  doc.setFontSize(sizePt);
  const lineH = sizePt * 0.44;
  const lines = doc.splitTextToSize(val, maxWidthMm).slice(0, maxLines);
  let curY = y;
  for (const ln of lines) {
    curY += lineH;
    doc.text(ln, x, curY);
  }
  return curY + stepY * 0.92;
}

/**
 * Envuelve y ajusta automáticamente una dirección muy larga dentro del espacio vertical
 * restante [startY .. maxBottomY], encogiendo la fuente de forma gradual si hace falta
 * para que NUNCA desborde ni distorsione la etiqueta.
 */
function drawAutoFitAddressPdf(
  doc: jsPDF,
  x: number,
  startY: number,
  maxBottomY: number,
  maxWidthMm: number,
  label: string,
  direccion: string,
  idealPt: number
) {
  const dirText = (direccion || "-").trim();
  const minPt = 5.6;

  // Buscar el mayor tamaño de fuente en el que la dirección completa cabe en el alto disponible
  let chosenPt = idealPt;
  let chosenFirstLine = "";
  let chosenRestLines: string[] = [];

  for (let pt = idealPt; pt >= minPt; pt -= 0.4) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(pt);
    const lblW = doc.getTextWidth(label) + 1.1;
    const availFirst = maxWidthMm - lblW;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(pt);

    let firstLine = "";
    let restLines: string[] = [];
    if (availFirst >= 14) {
      const splitFirst = doc.splitTextToSize(dirText, availFirst);
      firstLine = splitFirst[0] ?? "";
      const remainder = dirText.slice(firstLine.length).trim();
      restLines = remainder ? doc.splitTextToSize(remainder, maxWidthMm) : [];
    } else {
      firstLine = "";
      restLines = doc.splitTextToSize(dirText, maxWidthMm);
    }

    const lineH = pt * 0.43;
    const neededEnd = startY + restLines.length * lineH;
    chosenPt = pt;
    chosenFirstLine = firstLine;
    chosenRestLines = restLines;

    if (neededEnd <= maxBottomY) {
      break;
    }
  }

  // Dibujar etiqueta + líneas respetando siempre el límite inferior maxBottomY
  doc.setFont("helvetica", "bold");
  doc.setFontSize(chosenPt);
  doc.setTextColor(...INK_RGB);
  doc.text(label, x, startY);
  const lblW = doc.getTextWidth(label) + 1.1;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(chosenPt);
  if (chosenFirstLine) {
    doc.text(chosenFirstLine, x + lblW, startY);
  }

  const lineH = chosenPt * 0.43;
  const maxAllowedRest = Math.max(0, Math.floor((maxBottomY - startY) / lineH));
  const visibleRest = chosenRestLines.slice(0, maxAllowedRest);
  const fueRecortada = chosenRestLines.length > visibleRest.length;

  let curY = startY;
  visibleRest.forEach((ln, idx) => {
    curY += lineH;
    let texto = ln;
    if (fueRecortada && idx === visibleRest.length - 1) {
      texto = ln.length > 3 ? `${ln.slice(0, -2).trimEnd()}…` : `${ln}…`;
    }
    doc.text(texto, x, curY);
  });
}

interface EtiquetaRenderItem {
  tracking: string;
  tipo_envio: string;
  agencia: string;
  fecha: string;
  peso: string;
  bultos: number;
  rem_nombre: string;
  rem_rif: string;
  rem_telefono: string;
  rem_direccion: string;
  dest_nombre: string;
  dest_cedula: string;
  dest_telefono: string;
  dest_ciudad: string;
  dest_direccion: string;
  nota: string;
  formato: FormatoEtiquetaId;
  fragil: boolean;
  lado_arriba: boolean;
  mostrar_qr: boolean;
  qr_url: string;
  mostrar_barcode: boolean;
  bultoActual: number;
  bultoTotal: number;
}

function expandirBultosYCopias(
  etiquetas: EtiquetaEnvioRow[],
  copias = 1,
  copiaEspejoHoja = false
): EtiquetaRenderItem[] {
  const lista: EtiquetaRenderItem[] = [];
  const baseCopias = Math.max(1, Math.min(20, Math.round(copias) || 1));
  const multiplicador = copiaEspejoHoja ? baseCopias * 2 : baseCopias;

  for (const e of etiquetas) {
    const total = Math.max(1, Math.min(99, e.bultos || 1));
    for (let i = 1; i <= total; i++) {
      for (let c = 0; c < multiplicador; c++) {
        lista.push({
          ...e,
          bultoActual: i,
          bultoTotal: total,
        });
      }
    }
  }
  return lista;
}

export function formatFechaCorta(iso: string): string {
  if (!iso) return "";
  const parts = iso.slice(0, 10).split("-");
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  return iso;
}

/**
 * Dibuja una etiqueta en milímetros sobre jsPDF:
 * - Cabecera con fuente AirStrike original (airstrike.ttf)
 * - Fecha centrada debajo del QR (sin Nº de pedido en la etiqueta)
 * - Layout nativo vertical para 4×6 térmica (destinatario ancho completo arriba + cartel 1:1 abajo)
 * - Protección automática de direcciones y ciudades muy largas sin distorsión
 * - Pie proporcional al cuerpo con código de barras Code128 bien encuadrado
 */
async function drawLabelMm(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  item: EtiquetaRenderItem,
  opts: {
    guide?: boolean;
    sinQr?: boolean;
    logo: { dataUrl: string; ratio: number } | null;
    tieneAirstrike: boolean;
  }
) {
  const esVertical = h > w * 1.15; // ej. 4×6 térmica (100×150 mm)
  const pad = Math.min(w, h) * 0.034;
  const headerH = esVertical ? Math.min(h * 0.215, 31) : h * 0.31;
  const noteH = esVertical ? Math.min(h * 0.155, 22) : h * 0.18;
  const middleTop = y + headerH;
  const middleBot = y + h - noteH;
  const middleH = middleBot - middleTop;

  const headerFont = opts.tieneAirstrike ? "Airstrike" : "helvetica";
  const headerStyle: "normal" | "bold" = opts.tieneAirstrike ? "normal" : "bold";

  // Fondo blanco
  doc.setFillColor(...WHITE_RGB);
  doc.rect(x, y, w, h, "F");

  // ---------- 1. CABECERA (Logo + AirStrike original + QR con Fecha debajo) ----------
  const showQr = item.mostrar_qr && !opts.sinQr;
  const qrPayload = (item.qr_url || "").trim() || item.tracking;
  const qrDataUrl = showQr ? await generarQrDataUrl(qrPayload) : null;
  const fechaTxt = formatFechaCorta(item.fecha);
  const fDate = Math.min(8.0, Math.max(5.8, headerH * 0.25));

  let textRight = x + w - pad;
  if (qrDataUrl) {
    const fechaSpace = fechaTxt ? fDate * 0.48 + 1.4 : 0;
    const qrSize = Math.min(
      headerH - pad * 1.35 - fechaSpace,
      w * (esVertical ? 0.185 : 0.155),
      19.5
    );
    const totalQrBlockH = qrSize + fechaSpace;
    const qrX = x + w - pad - qrSize;
    const qrY = y + Math.max(pad * 0.65, (headerH - totalQrBlockH) / 2);
    doc.addImage(qrDataUrl, "PNG", qrX, qrY, qrSize, qrSize);

    if (fechaTxt) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(fDate);
      doc.setTextColor(...INK_RGB);
      doc.text(fechaTxt, qrX + qrSize / 2, qrY + qrSize + fDate * 0.42 + 0.5, {
        align: "center",
      });
    }
    textRight = qrX - pad * 0.6;
  } else if (fechaTxt) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(fDate);
    doc.setTextColor(...INK_RGB);
    const fw = doc.getTextWidth(fechaTxt);
    doc.text(fechaTxt, x + w - pad, y + pad + fDate * 0.36, { align: "right" });
    textRight = x + w - pad - fw - pad * 0.8;
  }

  let textX = x + pad;
  if (opts.logo) {
    const maxLogoH = headerH - pad * 1.4;
    const maxLogoW = w * (esVertical ? 0.23 : 0.21);
    let lw = maxLogoH * opts.logo.ratio;
    let lh = maxLogoH;
    if (lw > maxLogoW) {
      lw = maxLogoW;
      lh = lw / opts.logo.ratio;
    }
    const ly = y + (headerH - lh) / 2;
    doc.addImage(opts.logo.dataUrl, "PNG", x + pad, ly, lw, lh);
    textX = x + pad + lw + pad * 0.65;
  }

  const textW = Math.max(20, textRight - textX);
  const fRemMain = Math.min(13.0, Math.max(7.4, headerH * 0.42, textW * 0.13));
  const telStr = `TELÉFONO: ${item.rem_telefono || "-"}`;
  const rifStr = `RIF: ${item.rem_rif || "-"}`;
  const addrStr = (item.rem_direccion || "-").toUpperCase();

  const fTel = fitFontPt(doc, telStr, textW, fRemMain, 6.2, headerFont, headerStyle);
  const fRif = fitFontPt(doc, rifStr, textW, fRemMain, 6.2, headerFont, headerStyle);
  const fHeaderMain = Math.min(fTel, fRif);

  // Dirección del remitente: ajusta tamaño suavemente para no desbordar líneas largas
  let fAddrReal = Math.min(9.0, Math.max(5.6, fHeaderMain * 0.68));
  doc.setFont(headerFont, headerStyle);
  doc.setFontSize(fAddrReal);
  let addrLines = doc.splitTextToSize(addrStr, textW);
  const maxHeaderAddrLines = esVertical ? 3 : 2;
  while (addrLines.length > maxHeaderAddrLines && fAddrReal > 4.9) {
    fAddrReal -= 0.35;
    doc.setFontSize(fAddrReal);
    addrLines = doc.splitTextToSize(addrStr, textW);
  }
  addrLines = addrLines.slice(0, maxHeaderAddrLines);

  const lineGapMain = fHeaderMain * 0.46;
  const lineGapAddr = fAddrReal * 0.45;
  const totalBlockH =
    fHeaderMain * 0.35 +
    lineGapMain +
    lineGapMain * 0.92 +
    addrLines.length * lineGapAddr;
  let curY =
    y +
    Math.max(
      pad * 0.75 + fHeaderMain * 0.34,
      (headerH - totalBlockH) / 2 + fHeaderMain * 0.34
    );

  doc.setFont(headerFont, headerStyle);
  doc.setTextColor(...INK_RGB);
  doc.setFontSize(fHeaderMain);
  doc.text(telStr, textX, curY);
  curY += lineGapMain;
  doc.text(rifStr, textX, curY);
  curY += lineGapMain * 0.92;

  doc.setFontSize(fAddrReal);
  for (const line of addrLines) {
    if (curY <= middleTop - pad * 0.2) {
      doc.text(line, textX, curY);
      curY += lineGapAddr;
    }
  }

  // Línea divisoria roja
  doc.setDrawColor(...RED_RGB);
  doc.setLineWidth(0.55);
  doc.line(x + pad, middleTop, x + w - pad, middleTop);

  // ---------- 2. ZONA CENTRAL (Vertical nativo para 4×6 vs Horizontal/Cuadrado) ----------
  const showWarning = item.fragil || item.lado_arriba;
  let dataX = x + pad;
  let dataW = w - pad * 2;
  const recipientTop = middleTop;
  let recipientBot = middleBot;

  if (showWarning && esVertical) {
    // 4×6 térmica: Destinatario a ANCHO COMPLETO arriba + Cartel 1:1 cuadrado abajo
    const warnZoneH = Math.min(middleH * 0.44, w * 0.48);
    const side = Math.min(warnZoneH - pad * 1.1, w * 0.44);
    const sepY = middleBot - warnZoneH;
    recipientBot = sepY;

    doc.setDrawColor(...INK_RGB);
    doc.setLineWidth(0.25);
    doc.line(x + pad, sepY, x + w - pad, sepY);

    const warnCanvas = generarCartelCuidadoCuadradoCanvas(
      item.fragil,
      item.lado_arriba
    );
    if (warnCanvas) {
      const dx = x + (w - side) / 2;
      const dy = sepY + (warnZoneH - side) / 2;
      doc.addImage(warnCanvas.toDataURL("image/png"), "PNG", dx, dy, side, side);
    }
  } else if (showWarning) {
    // 16:9, 4:3, 1:1: Cartel 1:1 cuadrado a la izquierda + Destinatario a la derecha
    const maxSide = Math.min(middleH - pad * 1.35, w * 0.33);
    const side = Math.max(18, maxSide);
    const dividerX = x + pad + side + pad * 0.65;

    const warnCanvas = generarCartelCuidadoCuadradoCanvas(
      item.fragil,
      item.lado_arriba
    );
    if (warnCanvas) {
      const dy = middleTop + (middleH - side) / 2;
      doc.addImage(warnCanvas.toDataURL("image/png"), "PNG", x + pad, dy, side, side);
    }

    doc.setDrawColor(...INK_RGB);
    doc.setLineWidth(0.28);
    doc.line(dividerX, middleTop + 1.2, dividerX, middleBot - 1.2);
    dataX = dividerX + pad * 0.75;
    dataW = Math.max(26, x + w - pad - dataX);
  }

  const recipientH = recipientBot - recipientTop;
  const fField = Math.max(
    7.2,
    Math.min(12.2, dataW * 0.145, recipientH * 0.235)
  );
  const stepY = Math.min(recipientH / 5.75, fField * 0.56);

  let my = recipientTop + pad * 0.95 + fField * 0.36;

  my = drawSmartFieldPdf(
    doc,
    dataX,
    my,
    "DESTINATARIO:",
    item.dest_nombre,
    dataW,
    fField,
    stepY,
    { labelColor: RED_RGB, valueColor: INK_RGB, valueBold: true, maxLines: 2 }
  );

  my = drawSmartFieldPdf(
    doc,
    dataX,
    my,
    "Cédula/RIF:",
    item.dest_cedula,
    dataW,
    fField,
    stepY,
    { maxLines: 1 }
  );

  my = drawSmartFieldPdf(
    doc,
    dataX,
    my,
    "Teléfono:",
    item.dest_telefono,
    dataW,
    fField,
    stepY,
    { maxLines: 1 }
  );

  my = drawSmartFieldPdf(
    doc,
    dataX,
    my,
    "Ciudad/Estado:",
    item.dest_ciudad,
    dataW,
    fField,
    stepY,
    { maxLines: 2 }
  );

  drawAutoFitAddressPdf(
    doc,
    dataX,
    my,
    recipientBot - pad * 0.55,
    dataW,
    "Dirección:",
    item.dest_direccion,
    fField
  );

  // ---------- 3. PIE PROPORCIONAL + TRACKING + CODE128 BIEN ENCUADRADO ----------
  doc.setFillColor(...LIGHT_RGB);
  doc.rect(x, middleBot, w, noteH, "F");
  doc.setDrawColor(...INK_RGB);
  doc.setLineWidth(0.32);
  doc.line(x, middleBot, x + w, middleBot);

  const isWide = w / Math.max(1, h) > 1.45;
  const rightW = Math.min(w * (isWide ? 0.38 : 0.40), isWide ? 56 : 44);
  const leftW = w - pad * 2 - rightW - 2.2;

  // Tamaño de letra inferior proporcional al cuerpo
  const fFooter = Math.min(
    11.2,
    Math.max(7.6, Math.min(fField * 0.92, noteH * 0.56))
  );

  const tipoLabel = item.agencia
    ? `${item.tipo_envio} · ${item.agencia}`
    : item.tipo_envio;

  const extrasNota: string[] = [];
  if (item.nota.trim()) extrasNota.push(item.nota.trim());
  if (item.peso.trim()) extrasNota.push(`${item.peso.trim()} kg`);
  if (item.bultoTotal > 1) {
    extrasNota.push(`Bulto ${item.bultoActual}/${item.bultoTotal}`);
  }
  const notaFinal = extrasNota.join(" · ") || "-";

  drawLabeledSingleLinePdf(
    doc,
    x + pad,
    middleBot + noteH * 0.39,
    "Tipo de envío:",
    tipoLabel,
    leftW,
    fFooter,
    { labelColor: RED_RGB, valueColor: RED_RGB, valueBold: true }
  );

  drawLabeledSingleLinePdf(
    doc,
    x + pad,
    middleBot + noteH * 0.78,
    "Nota:",
    notaFinal,
    leftW,
    fFooter,
    { labelColor: RED_RGB, valueColor: INK_RGB }
  );

  // Tracking + Code128 con margen inferior garantizado
  const centerX = x + w - pad - rightW / 2;
  const trPt = fitFontPt(
    doc,
    item.tracking,
    rightW * 0.94,
    Math.min(12.0, fFooter * 1.08),
    7.0,
    "helvetica",
    "bold"
  );
  const barcodeCanvas = item.mostrar_barcode
    ? generarCode128Canvas(item.tracking)
    : null;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(trPt);
  doc.setTextColor(...RED_RGB);

  if (barcodeCanvas) {
    doc.text(item.tracking, centerX, middleBot + noteH * 0.34, { align: "center" });
    const barW = rightW * 0.92;
    const barTop = middleBot + noteH * 0.42;
    const barH = Math.max(4, noteH * 0.46);
    doc.addImage(
      barcodeCanvas.toDataURL("image/png"),
      "PNG",
      centerX - barW / 2,
      barTop,
      barW,
      barH
    );
  } else {
    doc.text(item.tracking, centerX, middleBot + noteH * 0.58, { align: "center" });
  }

  // Borde exterior negro
  doc.setDrawColor(...INK_RGB);
  doc.setLineWidth(0.32);
  doc.rect(x, y, w, h, "S");

  // Guías de corte punteadas (solo en hoja A4)
  if (opts.guide) {
    doc.setDrawColor(...CUT_RGB);
    doc.setLineWidth(0.15);
    doc.setLineDashPattern([1.2, 1.2], 0);
    doc.rect(x + 0.5, y + 0.5, w - 1, h - 1, "S");
    doc.setLineDashPattern([], 0);
  }
}

export function calcularGridA4(fmt: DefinicionFormato) {
  const aw = 210;
  const ah = 297;
  const w = fmt.anchoMm;
  const h = fmt.altoMm;
  const mx = fmt.margenXMm;
  const my = fmt.margenYMm;
  const gx = fmt.gapXMm;
  const gy = fmt.gapYMm;

  const fitCols = Math.max(1, Math.floor((aw - 2 * mx + gx) / (w + gx)));
  const fitRows = Math.max(1, Math.floor((ah - 2 * my + gy) / (h + gy)));
  const n = Math.min(Math.max(1, fmt.porHoja), fitCols * fitRows);
  let cols = Math.min(fitCols, n);
  let rows = Math.ceil(n / cols);
  while (rows > fitRows && cols < n) {
    cols += 1;
    rows = Math.ceil(n / cols);
  }
  const usedW = cols * w + (cols - 1) * gx;
  const usedH = rows * h + (rows - 1) * gy;
  const ox = (aw - usedW) / 2;
  const oy = (ah - usedH) / 2;
  return { cols, rows, ox, oy, gx, gy, perPage: cols * rows };
}

export interface OpcionesDocumentoPdf {
  modo: "a4" | "termica";
  formato: FormatoEtiquetaId;
  copias?: number;
  copiaEspejoHoja?: boolean;
  sinQr?: boolean;
  guiasCorte?: boolean;
}

export async function generarDocumentoPdf(
  etiquetas: EtiquetaEnvioRow[],
  opciones: OpcionesDocumentoPdf
): Promise<{
  doc: jsPDF;
  blob: Blob;
  blobUrl: string;
  totalEtiquetas: number;
  totalPaginas: number;
}> {
  const fmt = FORMATOS_ETIQUETA[opciones.formato];
  const [logo, airstrikeB64] = await Promise.all([
    cargarLogoEmpresa(),
    cargarFuenteAirstrikeBase64(),
  ]);
  const usarEspejo = opciones.modo === "a4" && Boolean(opciones.copiaEspejoHoja);
  const items = expandirBultosYCopias(etiquetas, opciones.copias ?? 1, usarEspejo);

  let doc: jsPDF;
  let totalPaginas = 1;

  if (opciones.modo === "termica") {
    const orient = fmt.anchoMm > fmt.altoMm ? "landscape" : "portrait";
    doc = new jsPDF({
      orientation: orient,
      unit: "mm",
      format: [fmt.anchoMm, fmt.altoMm],
    });
    const tieneAirstrike = registrarFuenteAirstrike(doc, airstrikeB64);
    totalPaginas = Math.max(1, items.length);

    for (let i = 0; i < items.length; i++) {
      if (i > 0) doc.addPage([fmt.anchoMm, fmt.altoMm], orient);
      await drawLabelMm(doc, 0, 0, fmt.anchoMm, fmt.altoMm, items[i], {
        guide: false,
        sinQr: opciones.sinQr,
        logo,
        tieneAirstrike,
      });
    }
  } else {
    doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    });
    const tieneAirstrike = registrarFuenteAirstrike(doc, airstrikeB64);
    const { cols, ox, oy, gx, gy, perPage } = calcularGridA4(fmt);
    totalPaginas = Math.max(1, Math.ceil(items.length / perPage));

    for (let i = 0; i < items.length; i++) {
      if (i > 0 && i % perPage === 0) {
        doc.addPage("a4", "portrait");
      }
      const slot = i % perPage;
      const col = slot % cols;
      const row = Math.floor(slot / cols);
      const left = ox + col * (fmt.anchoMm + gx);
      const top = oy + row * (fmt.altoMm + gy);

      await drawLabelMm(doc, left, top, fmt.anchoMm, fmt.altoMm, items[i], {
        guide: opciones.guiasCorte ?? true,
        sinQr: opciones.sinQr,
        logo,
        tieneAirstrike,
      });
    }
  }

  const blob = doc.output("blob");
  const blobUrl = URL.createObjectURL(blob);
  return {
    doc,
    blob,
    blobUrl,
    totalEtiquetas: items.length,
    totalPaginas,
  };
}

export async function descargarEtiquetaPdfIndividual(
  etiqueta: EtiquetaEnvioRow,
  opciones?: { sinQr?: boolean; formatoOverride?: FormatoEtiquetaId; copias?: number }
) {
  const { doc, blobUrl } = await generarDocumentoPdf([etiqueta], {
    modo: "termica",
    formato: opciones?.formatoOverride ?? etiqueta.formato,
    sinQr: opciones?.sinQr,
    copias: opciones?.copias,
  });
  URL.revokeObjectURL(blobUrl);
  doc.save(`Etiqueta_${etiqueta.tracking}.pdf`);
}

export async function descargarHojaA4Pdf(
  etiquetas: EtiquetaEnvioRow[],
  formatoId: FormatoEtiquetaId,
  opciones?: {
    sinQr?: boolean;
    nombreArchivo?: string;
    copias?: number;
    copiaEspejoHoja?: boolean;
    guiasCorte?: boolean;
  }
) {
  if (!etiquetas.length) return;
  const { doc, blobUrl } = await generarDocumentoPdf(etiquetas, {
    modo: "a4",
    formato: formatoId,
    sinQr: opciones?.sinQr,
    copias: opciones?.copias,
    copiaEspejoHoja: opciones?.copiaEspejoHoja,
    guiasCorte: opciones?.guiasCorte ?? true,
  });
  URL.revokeObjectURL(blobUrl);
  const nombre =
    opciones?.nombreArchivo ||
    (etiquetas.length === 1
      ? `Etiqueta_A4_${etiquetas[0].tracking}.pdf`
      : `Lote_Etiquetas_A4_${etiquetas.length}.pdf`);
  doc.save(nombre);
}

export function descargarHojaCalibracionPdf(formatoId: FormatoEtiquetaId) {
  const fmt = FORMATOS_ETIQUETA[formatoId];
  const esTermica = formatoId === "4x6";
  const width = esTermica ? fmt.anchoMm : 210;
  const height = esTermica ? fmt.altoMm : 297;
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: esTermica ? [width, height] : "a4",
  });

  doc.setDrawColor(220, 220, 220);
  doc.setLineWidth(0.15);
  for (let x = 10; x < width; x += 10) doc.line(x, 0, x, height);
  for (let y = 10; y < height; y += 10) doc.line(0, y, width, y);

  doc.setDrawColor(...RED_RGB);
  doc.setLineWidth(0.45);
  doc.rect(1.5, 1.5, width - 3, height - 3, "S");

  doc.setTextColor(...INK_RGB);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(`PRUEBA DE IMPRESIÓN — ${EMPRESA.nombre.toUpperCase()} ETIQUETAS`, 5, 10);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(
    `Formato: ${fmt.nombre} (${width} × ${height} mm) · Cuadrícula de 10 × 10 mm`,
    5,
    15.5
  );
  doc.text(
    "Verifica con una regla que cada cuadro mida exactamente 10 mm (escala 100%).",
    5,
    20
  );

  doc.save(`Calibracion_${formatoId.replace(":", "x")}.pdf`);
}

/**
 * Vista previa exacta 1:1 en <canvas> usando la misma geometría en mm que drawLabelMm.
 */
export async function renderEtiquetaEnCanvas(
  canvas: HTMLCanvasElement,
  draft: EtiquetaDraft
): Promise<void> {
  const fmt = FORMATOS_ETIQUETA[draft.formato];
  const SCALE = 6;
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
      await document.fonts.load('24px "Airstrike"');
    }
  } catch {
    // fallback silencioso
  }

  const [logo, qrUrlImg] = await Promise.all([
    cargarLogoEmpresa(),
    draft.mostrar_qr
      ? generarQrDataUrl((draft.qr_url || "").trim() || draft.trackingPreview)
      : Promise.resolve(null),
  ]);

  const qrImg = qrUrlImg
    ? await new Promise<HTMLImageElement | null>((resolve) => {
        const el = new window.Image();
        el.onload = () => resolve(el);
        el.onerror = () => resolve(null);
        el.src = qrUrlImg;
      })
    : null;

  const esVertical = h > w * 1.15;
  const pad = Math.min(w, h) * 0.034;
  const headerH = esVertical ? Math.min(h * 0.215, 31) : h * 0.31;
  const noteH = esVertical ? Math.min(h * 0.155, 22) : h * 0.18;
  const middleTop = headerH;
  const middleBot = h - noteH;
  const middleH = middleBot - middleTop;

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, px(w), px(h));
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";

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
      pt -= 0.35;
    }
    return minPt;
  };

  const wrapCanvasLines = (
    text: string,
    maxW: number,
    pt: number,
    fontFamily: string,
    weight = "400"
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

  const drawSingleLabeledCanvas = (
    xMm: number,
    yMm: number,
    label: string,
    value: string,
    maxW: number,
    sizePt: number,
    labelColor = "#111111",
    valueColor = "#111111",
    valueBold = false
  ) => {
    const val = value.trim() || "-";
    ctx.font = `700 ${ptToPx(sizePt)}px Arial, Helvetica, sans-serif`;
    ctx.fillStyle = labelColor;
    ctx.fillText(label, px(xMm), px(yMm));

    const labelWmm = ctx.measureText(label).width / SCALE + 1.2;
    const avail = Math.max(8, maxW - labelWmm);
    const vWeight = valueBold ? "700" : "400";
    const vPt = fitCanvasPt(
      val,
      avail,
      sizePt,
      Math.max(5.4, sizePt * 0.62),
      "Arial, Helvetica, sans-serif",
      vWeight
    );
    ctx.font = `${vWeight} ${ptToPx(vPt)}px Arial, Helvetica, sans-serif`;
    ctx.fillStyle = valueColor;
    const first = wrapCanvasLines(
      val,
      avail,
      vPt,
      "Arial, Helvetica, sans-serif",
      vWeight
    )[0];
    ctx.fillText(first, px(xMm + labelWmm), px(yMm));
  };

  const drawSmartFieldCanvas = (
    xMm: number,
    yMm: number,
    label: string,
    value: string,
    maxW: number,
    sizePt: number,
    stepY: number,
    opts?: {
      labelColor?: string;
      valueColor?: string;
      valueBold?: boolean;
      maxLines?: number;
    }
  ): number => {
    const val = value.trim() || "-";
    const labelColor = opts?.labelColor ?? "#111111";
    const valueColor = opts?.valueColor ?? "#111111";
    const vWeight = opts?.valueBold ? "700" : "400";
    const maxLines = opts?.maxLines ?? 2;

    ctx.font = `700 ${ptToPx(sizePt)}px Arial, Helvetica, sans-serif`;
    ctx.fillStyle = labelColor;
    ctx.fillText(label, px(xMm), px(yMm));
    const labelW = ctx.measureText(label).width / SCALE + 1.2;
    const avail = maxW - labelW;

    ctx.font = `${vWeight} ${ptToPx(sizePt)}px Arial, Helvetica, sans-serif`;
    ctx.fillStyle = valueColor;

    if (avail > 10 && ctx.measureText(val).width <= px(avail)) {
      ctx.fillText(val, px(xMm + labelW), px(yMm));
      return yMm + stepY;
    }

    if (avail > 12) {
      const gentlePt = fitCanvasPt(
        val,
        avail,
        sizePt,
        sizePt * 0.78,
        "Arial, Helvetica, sans-serif",
        vWeight
      );
      ctx.font = `${vWeight} ${ptToPx(gentlePt)}px Arial, Helvetica, sans-serif`;
      if (ctx.measureText(val).width <= px(avail)) {
        ctx.fillText(val, px(xMm + labelW), px(yMm));
        return yMm + stepY;
      }
    }

    ctx.font = `${vWeight} ${ptToPx(sizePt)}px Arial, Helvetica, sans-serif`;
    const lineH = sizePt * 0.44;
    const lines = wrapCanvasLines(
      val,
      maxW,
      sizePt,
      "Arial, Helvetica, sans-serif",
      vWeight
    ).slice(0, maxLines);
    let cy = yMm;
    for (const ln of lines) {
      cy += lineH;
      ctx.fillText(ln, px(xMm), px(cy));
    }
    return cy + stepY * 0.92;
  };

  // ---------- 1. CABECERA ----------
  const fechaTxt = formatFechaCorta(draft.fecha);
  const fDate = Math.min(8.0, Math.max(5.8, headerH * 0.25));
  let textRight = w - pad;

  if (qrImg) {
    const fechaSpace = fechaTxt ? fDate * 0.48 + 1.4 : 0;
    const qrSize = Math.min(
      headerH - pad * 1.35 - fechaSpace,
      w * (esVertical ? 0.185 : 0.155),
      19.5
    );
    const totalQrBlockH = qrSize + fechaSpace;
    const qrX = w - pad - qrSize;
    const qrY = Math.max(pad * 0.65, (headerH - totalQrBlockH) / 2);
    ctx.drawImage(qrImg, px(qrX), px(qrY), px(qrSize), px(qrSize));
    if (fechaTxt) {
      ctx.font = `700 ${ptToPx(fDate)}px Arial, Helvetica, sans-serif`;
      ctx.fillStyle = "#111111";
      ctx.textAlign = "center";
      ctx.fillText(
        fechaTxt,
        px(qrX + qrSize / 2),
        px(qrY + qrSize + fDate * 0.42 + 0.5)
      );
      ctx.textAlign = "left";
    }
    textRight = qrX - pad * 0.6;
  } else if (fechaTxt) {
    ctx.font = `700 ${ptToPx(fDate)}px Arial, Helvetica, sans-serif`;
    ctx.fillStyle = "#111111";
    ctx.textAlign = "right";
    ctx.fillText(fechaTxt, px(w - pad), px(pad + fDate * 0.36));
    ctx.textAlign = "left";
    textRight = w - pad - ctx.measureText(fechaTxt).width / SCALE - pad * 0.8;
  }

  let textX = pad;
  if (logo) {
    const maxLogoH = headerH - pad * 1.4;
    const maxLogoW = w * (esVertical ? 0.23 : 0.21);
    let lw = maxLogoH * logo.ratio;
    let lh = maxLogoH;
    if (lw > maxLogoW) {
      lw = maxLogoW;
      lh = lw / logo.ratio;
    }
    const ly = (headerH - lh) / 2;
    ctx.drawImage(logo.img, px(pad), px(ly), px(lw), px(lh));
    textX = pad + lw + pad * 0.65;
  }

  const textW = Math.max(20, textRight - textX);
  const fRemMain = Math.min(13.0, Math.max(7.4, headerH * 0.42, textW * 0.13));
  const airFont = '"Airstrike", Arial, Helvetica, sans-serif';

  const telStr = `TELÉFONO: ${draft.rem_telefono || "-"}`;
  const rifStr = `RIF: ${draft.rem_rif || "-"}`;
  const addrStr = (draft.rem_direccion || "-").toUpperCase();

  const fTel = fitCanvasPt(telStr, textW, fRemMain, 6.2, airFont, "400");
  const fRif = fitCanvasPt(rifStr, textW, fRemMain, 6.2, airFont, "400");
  const fHeaderMain = Math.min(fTel, fRif);

  let fAddrReal = Math.min(9.0, Math.max(5.6, fHeaderMain * 0.68));
  let addrLines = wrapCanvasLines(addrStr, textW, fAddrReal, airFont, "400");
  const maxHeaderAddrLines = esVertical ? 3 : 2;
  while (addrLines.length > maxHeaderAddrLines && fAddrReal > 4.9) {
    fAddrReal -= 0.35;
    addrLines = wrapCanvasLines(addrStr, textW, fAddrReal, airFont, "400");
  }
  addrLines = addrLines.slice(0, maxHeaderAddrLines);

  const lineGapMain = fHeaderMain * 0.46;
  const lineGapAddr = fAddrReal * 0.45;
  const totalBlockH =
    fHeaderMain * 0.35 +
    lineGapMain +
    lineGapMain * 0.92 +
    addrLines.length * lineGapAddr;
  let curY = Math.max(
    pad * 0.75 + fHeaderMain * 0.34,
    (headerH - totalBlockH) / 2 + fHeaderMain * 0.34
  );

  ctx.fillStyle = "#111111";
  ctx.font = `400 ${ptToPx(fHeaderMain)}px ${airFont}`;
  ctx.fillText(telStr, px(textX), px(curY));
  curY += lineGapMain;
  ctx.fillText(rifStr, px(textX), px(curY));
  curY += lineGapMain * 0.92;

  ctx.font = `400 ${ptToPx(fAddrReal)}px ${airFont}`;
  for (const ln of addrLines) {
    if (curY <= middleTop - pad * 0.2) {
      ctx.fillText(ln, px(textX), px(curY));
      curY += lineGapAddr;
    }
  }

  // Línea divisoria roja
  ctx.strokeStyle = "#E00010";
  ctx.lineWidth = px(0.55);
  ctx.beginPath();
  ctx.moveTo(px(pad), px(middleTop));
  ctx.lineTo(px(w - pad), px(middleTop));
  ctx.stroke();

  // ---------- 2. ZONA CENTRAL ----------
  const showWarning = draft.fragil || draft.lado_arriba;
  let dataX = pad;
  let dataW = w - pad * 2;
  const recipientTop = middleTop;
  let recipientBot = middleBot;

  if (showWarning && esVertical) {
    const warnZoneH = Math.min(middleH * 0.44, w * 0.48);
    const side = Math.min(warnZoneH - pad * 1.1, w * 0.44);
    const sepY = middleBot - warnZoneH;
    recipientBot = sepY;

    ctx.strokeStyle = "#111111";
    ctx.lineWidth = px(0.25);
    ctx.beginPath();
    ctx.moveTo(px(pad), px(sepY));
    ctx.lineTo(px(w - pad), px(sepY));
    ctx.stroke();

    const warnCanvas = generarCartelCuidadoCuadradoCanvas(
      draft.fragil,
      draft.lado_arriba
    );
    if (warnCanvas) {
      const dx = (w - side) / 2;
      const dy = sepY + (warnZoneH - side) / 2;
      ctx.drawImage(warnCanvas, px(dx), px(dy), px(side), px(side));
    }
  } else if (showWarning) {
    const maxSide = Math.min(middleH - pad * 1.35, w * 0.33);
    const side = Math.max(18, maxSide);
    const dividerX = pad + side + pad * 0.65;

    const warnCanvas = generarCartelCuidadoCuadradoCanvas(
      draft.fragil,
      draft.lado_arriba
    );
    if (warnCanvas) {
      const dy = middleTop + (middleH - side) / 2;
      ctx.drawImage(warnCanvas, px(pad), px(dy), px(side), px(side));
    }

    ctx.strokeStyle = "#111111";
    ctx.lineWidth = px(0.28);
    ctx.beginPath();
    ctx.moveTo(px(dividerX), px(middleTop + 1.2));
    ctx.lineTo(px(dividerX), px(middleBot - 1.2));
    ctx.stroke();
    dataX = dividerX + pad * 0.75;
    dataW = Math.max(26, w - pad - dataX);
  }

  const recipientH = recipientBot - recipientTop;
  const fField = Math.max(
    7.2,
    Math.min(12.2, dataW * 0.145, recipientH * 0.235)
  );
  const stepY = Math.min(recipientH / 5.75, fField * 0.56);

  let my = recipientTop + pad * 0.95 + fField * 0.36;

  my = drawSmartFieldCanvas(
    dataX,
    my,
    "DESTINATARIO:",
    draft.dest_nombre.trim() || "Nombre del destinatario",
    dataW,
    fField,
    stepY,
    { labelColor: "#E00010", valueColor: "#111111", valueBold: true, maxLines: 2 }
  );

  my = drawSmartFieldCanvas(
    dataX,
    my,
    "Cédula/RIF:",
    draft.dest_cedula,
    dataW,
    fField,
    stepY,
    { maxLines: 1 }
  );

  my = drawSmartFieldCanvas(
    dataX,
    my,
    "Teléfono:",
    draft.dest_telefono,
    dataW,
    fField,
    stepY,
    { maxLines: 1 }
  );

  my = drawSmartFieldCanvas(
    dataX,
    my,
    "Ciudad/Estado:",
    draft.dest_ciudad,
    dataW,
    fField,
    stepY,
    { maxLines: 2 }
  );

  // Dirección auto-escalada para no desbordar nunca
  const dirLabel = "Dirección:";
  const dirText = (draft.dest_direccion || "-").trim();
  const maxBotY = recipientBot - pad * 0.55;
  let chosenPt = fField;
  let firstLine = "";
  let restLines: string[] = [];

  for (let pt = fField; pt >= 5.6; pt -= 0.4) {
    ctx.font = `700 ${ptToPx(pt)}px Arial, Helvetica, sans-serif`;
    const lblW = ctx.measureText(dirLabel).width / SCALE + 1.1;
    const availFirst = dataW - lblW;

    if (availFirst >= 14) {
      const splitFirst = wrapCanvasLines(
        dirText,
        availFirst,
        pt,
        "Arial, Helvetica, sans-serif",
        "400"
      );
      firstLine = splitFirst[0] ?? "";
      const remainder = dirText.slice(firstLine.length).trim();
      restLines = remainder
        ? wrapCanvasLines(
            remainder,
            dataW,
            pt,
            "Arial, Helvetica, sans-serif",
            "400"
          )
        : [];
    } else {
      firstLine = "";
      restLines = wrapCanvasLines(
        dirText,
        dataW,
        pt,
        "Arial, Helvetica, sans-serif",
        "400"
      );
    }

    const lineH = pt * 0.43;
    chosenPt = pt;
    if (my + restLines.length * lineH <= maxBotY) break;
  }

  ctx.font = `700 ${ptToPx(chosenPt)}px Arial, Helvetica, sans-serif`;
  ctx.fillStyle = "#111111";
  ctx.fillText(dirLabel, px(dataX), px(my));
  const dirLblW = ctx.measureText(dirLabel).width / SCALE + 1.1;

  ctx.font = `400 ${ptToPx(chosenPt)}px Arial, Helvetica, sans-serif`;
  if (firstLine) {
    ctx.fillText(firstLine, px(dataX + dirLblW), px(my));
  }
  const dirLineH = chosenPt * 0.43;
  const maxRest = Math.max(0, Math.floor((maxBotY - my) / dirLineH));
  const visRest = restLines.slice(0, maxRest);
  const recortada = restLines.length > visRest.length;

  let dyAddr = my;
  visRest.forEach((ln, idx) => {
    dyAddr += dirLineH;
    let txt = ln;
    if (recortada && idx === visRest.length - 1) {
      txt = ln.length > 3 ? `${ln.slice(0, -2).trimEnd()}…` : `${ln}…`;
    }
    ctx.fillText(txt, px(dataX), px(dyAddr));
  });

  // ---------- 3. PIE PROPORCIONAL + TRACKING + CODE128 ----------
  ctx.fillStyle = "#F5F5F5";
  ctx.fillRect(0, px(middleBot), px(w), px(noteH));
  ctx.strokeStyle = "#111111";
  ctx.lineWidth = px(0.32);
  ctx.beginPath();
  ctx.moveTo(0, px(middleBot));
  ctx.lineTo(px(w), px(middleBot));
  ctx.stroke();

  const isWide = w / Math.max(1, h) > 1.45;
  const rightW = Math.min(w * (isWide ? 0.38 : 0.4), isWide ? 56 : 44);
  const leftW = w - pad * 2 - rightW - 2.2;
  const fFooter = Math.min(
    11.2,
    Math.max(7.6, Math.min(fField * 0.92, noteH * 0.56))
  );

  const tipoLabel = draft.agencia
    ? `${draft.tipo_envio} · ${draft.agencia}`
    : draft.tipo_envio;

  const extrasNota: string[] = [];
  if (draft.nota.trim()) extrasNota.push(draft.nota.trim());
  if (draft.peso.trim()) extrasNota.push(`${draft.peso.trim()} kg`);
  if (draft.bultos > 1) extrasNota.push(`Bulto 1/${draft.bultos}`);
  const notaFinal = extrasNota.join(" · ") || "-";

  drawSingleLabeledCanvas(
    pad,
    middleBot + noteH * 0.39,
    "Tipo de envío:",
    tipoLabel,
    leftW,
    fFooter,
    "#E00010",
    "#E00010",
    true
  );

  drawSingleLabeledCanvas(
    pad,
    middleBot + noteH * 0.78,
    "Nota:",
    notaFinal,
    leftW,
    fFooter,
    "#E00010",
    "#111111",
    false
  );

  const centerX = w - pad - rightW / 2;
  const trPt = fitCanvasPt(
    draft.trackingPreview,
    rightW * 0.94,
    Math.min(12.0, fFooter * 1.08),
    7.0,
    "Arial, Helvetica, sans-serif",
    "700"
  );
  const barcodeCanvas = draft.mostrar_barcode
    ? generarCode128Canvas(draft.trackingPreview)
    : null;

  ctx.font = `700 ${ptToPx(trPt)}px Arial, Helvetica, sans-serif`;
  ctx.fillStyle = "#E00010";
  ctx.textAlign = "center";

  if (barcodeCanvas) {
    ctx.fillText(draft.trackingPreview, px(centerX), px(middleBot + noteH * 0.34));
    const barW = rightW * 0.92;
    const barTop = middleBot + noteH * 0.42;
    const barH = Math.max(4, noteH * 0.46);
    ctx.drawImage(
      barcodeCanvas,
      px(centerX - barW / 2),
      px(barTop),
      px(barW),
      px(barH)
    );
  } else {
    ctx.fillText(draft.trackingPreview, px(centerX), px(middleBot + noteH * 0.58));
  }

  ctx.strokeStyle = "#111111";
  ctx.lineWidth = px(0.42);
  ctx.strokeRect(px(0.21), px(0.21), px(w - 0.42), px(h - 0.42));
}

export async function exportarEtiquetasExcel(etiquetas: EtiquetaEnvioRow[]) {
  const wb = new ExcelJS.Workbook();
  wb.creator = `${EMPRESA.nombre} Stock`;
  wb.created = new Date();

  const ws = wb.addWorksheet("Etiquetas de Envío", {
    views: [{ state: "frozen", ySplit: 4 }],
  });

  ws.mergeCells("A1:M1");
  const titleCell = ws.getCell("A1");
  titleCell.value = `${EMPRESA.nombreLegal} — HISTORIAL DE ETIQUETAS DE ENVÍO`;
  titleCell.font = { name: "Calibri", size: 14, bold: true, color: { argb: "FFFFFFFF" } };
  titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE00010" } };
  titleCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  ws.getRow(1).height = 28;

  ws.mergeCells("A2:M2");
  const sub = ws.getCell("A2");
  sub.value = `Generado el ${new Date().toLocaleString("es-VE")} · Total registros: ${etiquetas.length}`;
  sub.font = { name: "Calibri", size: 10, italic: true, color: { argb: "FF52525B" } };
  ws.getRow(2).height = 18;

  const headers = [
    "Tracking",
    "Estado",
    "Fecha",
    "Tipo Envío",
    "Agencia",
    "Pedido / Profit",
    "Destinatario",
    "Cédula / RIF",
    "Teléfono",
    "Ciudad / Estado",
    "Dirección",
    "Bultos / Peso",
    "Nota",
  ];

  const headerRow = ws.getRow(4);
  headers.forEach((h, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = h;
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF18181B" } };
    cell.alignment = { vertical: "middle", horizontal: "left" };
  });
  headerRow.height = 22;

  etiquetas.forEach((e, i) => {
    const r = ws.getRow(5 + i);
    const bultoPeso = [
      e.bultos > 1 ? `${e.bultos} bultos` : "1 bulto",
      e.peso ? `${e.peso} kg` : "",
    ]
      .filter(Boolean)
      .join(" · ");

    const vals = [
      e.tracking,
      e.estado,
      formatFechaCorta(e.fecha),
      e.tipo_envio,
      e.agencia || "-",
      e.pedido || "-",
      e.dest_nombre,
      e.dest_cedula || "-",
      e.dest_telefono || "-",
      e.dest_ciudad || "-",
      e.dest_direccion || "-",
      bultoPeso,
      e.nota || "-",
    ];
    vals.forEach((v, idx) => {
      const cell = r.getCell(idx + 1);
      cell.value = v;
      cell.font = { name: "Calibri", size: 10, bold: idx === 0 };
      if (i % 2 === 1) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFAFAFA" } };
      }
    });
  });

  ws.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: 4 + etiquetas.length, column: headers.length },
  };

  const widths = [15, 16, 13, 18, 16, 16, 28, 16, 16, 22, 36, 16, 26];
  widths.forEach((w, idx) => {
    ws.getColumn(idx + 1).width = w;
  });

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Etiquetas_Envio_${new Date().toISOString().slice(0, 10)}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}
