import type {
  CategoriaDistribucionId,
  DistribucionEstadoItem,
  SerieTiempoItem,
  TopArticuloStat,
} from "./types";

// Paleta exacta del sistema web del sistema (Tailwind / UI)
const COLORES_UI: Record<
  CategoriaDistribucionId,
  { fill: string; texto: string; textoCorto: string }
> = {
  rotacion_activa: {
    fill: "#22C55E",
    texto: "#FFFFFF",
    textoCorto: "Rotación Activa",
  },
  stock_estancado: {
    fill: "#FACC15",
    texto: "#18181B",
    textoCorto: "Stock Estancado",
  },
  agotados: {
    fill: "#F97316",
    texto: "#FFFFFF",
    textoCorto: "Agotados (0)",
  },
  negativos: {
    fill: "#E00010",
    texto: "#FFFFFF",
    textoCorto: "Stock Negativo",
  },
};

function crearCanvasHD(w: number, h: number, escala = 3) {
  const canvas = document.createElement("canvas");
  canvas.width = w * escala;
  canvas.height = h * escala;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("No se pudo inicializar el contexto 2D del canvas.");
  }
  ctx.scale(escala, escala);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, w, h);
  return { canvas, ctx };
}

function dibujarBarraRedondeada(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

/**
 * Gráfica de dona moderna (paleta exacta de GraficaPastelInventario.tsx).
 */
export function renderGraficaDonaDistribucion(
  distribucion: DistribucionEstadoItem[]
): string {
  const W = 280;
  const H = 220;
  const { canvas, ctx } = crearCanvasHD(W, H, 3);

  const cx = W / 2;
  const cy = H / 2;
  const rExt = 86;
  const rInt = 46;

  const conDatos = distribucion.filter((d) => d.articulos > 0);
  const total = conDatos.reduce((a, b) => a + b.articulos, 0);

  if (total <= 0) {
    ctx.strokeStyle = "#E4E4E7";
    ctx.lineWidth = rExt - rInt;
    ctx.beginPath();
    ctx.arc(cx, cy, (rExt + rInt) / 2, 0, Math.PI * 2);
    ctx.stroke();
    return canvas.toDataURL("image/png");
  }

  const rawDeg = conDatos.map((d) => (d.articulos / total) * 360);
  const boosted = rawDeg.map((a) => Math.max(a, 6));
  const sumBoosted = boosted.reduce((a, b) => a + b, 0);
  const normDeg = boosted.map((a) => (a / sumBoosted) * 360);

  let cursor = -Math.PI / 2;
  conDatos.forEach((d, idx) => {
    const span = (normDeg[idx] * Math.PI) / 180;
    const start = cursor;
    const end = cursor + span;
    const mid = start + span / 2;
    cursor = end;

    const col = COLORES_UI[d.id];
    const explode = d.id === "negativos" ? 8 : 0;
    const ox = Math.cos(mid) * explode;
    const oy = Math.sin(mid) * explode;

    ctx.save();
    ctx.translate(ox, oy);

    ctx.beginPath();
    ctx.arc(cx, cy, rExt, start, end);
    ctx.arc(cx, cy, rInt, end, start, true);
    ctx.closePath();
    ctx.fillStyle = col.fill;
    ctx.fill();
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 2.4;
    ctx.stroke();

    if (normDeg[idx] >= 24) {
      const rMid = (rExt + rInt) / 2;
      const lx = cx + Math.cos(mid) * rMid;
      const ly = cy + Math.sin(mid) * rMid;
      ctx.fillStyle = col.texto;
      ctx.font = "700 11px system-ui, -apple-system, Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`${d.porcentaje.toFixed(1)}%`, lx, ly);
    }

    ctx.restore();
  });

  // Centro limpio
  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath();
  ctx.arc(cx, cy, rInt - 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#18181B";
  ctx.font = "800 22px system-ui, -apple-system, Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(total), cx, cy - 6);

  ctx.fillStyle = "#71717A";
  ctx.font = "600 9.5px system-ui, -apple-system, Arial, sans-serif";
  ctx.fillText("ARTÍCULOS", cx, cy + 12);

  return canvas.toDataURL("image/png");
}

/**
 * Gráfica moderna de área y línea roja: Evolución de Salidas (estilo GraficaEvolucionSalidas.tsx).
 */
export function renderGraficaEvolucionLinea(serie: SerieTiempoItem[]): string {
  const W = 640;
  const H = 195;
  const { canvas, ctx } = crearCanvasHD(W, H, 3);

  const padL = 42;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  if (serie.length === 0) {
    ctx.fillStyle = "#A1A1AA";
    ctx.font = "12px system-ui, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Sin salidas registradas en el intervalo seleccionado", W / 2, H / 2);
    return canvas.toDataURL("image/png");
  }

  const maxVal = Math.max(10, ...serie.map((s) => s.salidas));
  const techo = Math.ceil(maxVal / 10) * 10;

  // Rejilla suave
  const pasos = 4;
  for (let i = 0; i <= pasos; i++) {
    const frac = i / pasos;
    const y = padT + plotH - frac * plotH;
    ctx.strokeStyle = i === 0 ? "#D4D4D8" : "#F4F4F5";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(W - padR, y);
    ctx.stroke();

    ctx.fillStyle = "#71717A";
    ctx.font = "10px system-ui, Arial, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(String(Math.round(techo * frac)), padL - 8, y + 3.5);
  }

  const puntos = serie.map((s, idx) => ({
    x:
      serie.length <= 1
        ? padL + plotW / 2
        : padL + (idx / (serie.length - 1)) * plotW,
    y: padT + plotH - (s.salidas / techo) * plotH,
    item: s,
  }));

  // Área degradada suave roja
  if (puntos.length > 1) {
    const grad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
    grad.addColorStop(0, "rgba(224, 0, 16, 0.16)");
    grad.addColorStop(1, "rgba(224, 0, 16, 0.01)");

    ctx.beginPath();
    ctx.moveTo(puntos[0].x, padT + plotH);
    puntos.forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.lineTo(puntos[puntos.length - 1].x, padT + plotH);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Línea principal roja corporativa
    ctx.beginPath();
    puntos.forEach((p, idx) =>
      idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)
    );
    ctx.strokeStyle = "#E00010";
    ctx.lineWidth = 2.6;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();
  }

  // Puntos y etiquetas X espaciadas
  const pasoX = Math.max(1, Math.ceil(serie.length / 7));
  puntos.forEach((p, idx) => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.6, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.strokeStyle = "#E00010";
    ctx.lineWidth = 2.2;
    ctx.stroke();

    if (idx === 0 || idx === puntos.length - 1 || idx % pasoX === 0) {
      ctx.fillStyle = "#71717A";
      ctx.font = "9.5px system-ui, Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(p.item.etiqueta, p.x, H - 10);
    }
  });

  return canvas.toDataURL("image/png");
}

/**
 * Gráfica moderna de barras verticales (Top 8 Mayor Rotación en Unidades).
 */
export function renderGraficaBarrasCantidad(
  items: TopArticuloStat[]
): string {
  const W = 540;
  const H = 195;
  const { canvas, ctx } = crearCanvasHD(W, H, 3);

  const top = items.slice(0, 8);
  if (top.length === 0) {
    ctx.fillStyle = "#A1A1AA";
    ctx.font = "12px system-ui, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Sin salidas registradas en el periodo", W / 2, H / 2);
    return canvas.toDataURL("image/png");
  }

  const padL = 38;
  const padR = 12;
  const padT = 22;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxVal = Math.max(10, ...top.map((t) => t.unidades_salida));
  const techo = Math.ceil(maxVal / 10) * 10;

  for (let i = 0; i <= 4; i++) {
    const frac = i / 4;
    const y = padT + plotH - frac * plotH;
    ctx.strokeStyle = i === 0 ? "#D4D4D8" : "#F4F4F5";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(W - padR, y);
    ctx.stroke();

    ctx.fillStyle = "#71717A";
    ctx.font = "9.5px system-ui, Arial, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(String(Math.round(techo * frac)), padL - 6, y + 3);
  }

  const slotW = plotW / top.length;
  const barW = Math.min(38, slotW * 0.62);

  top.forEach((item, idx) => {
    const hBar = Math.max(4, (item.unidades_salida / techo) * plotH);
    const x = padL + idx * slotW + (slotW - barW) / 2;
    const y = padT + plotH - hBar;

    ctx.fillStyle = idx < 3 ? "#E00010" : "#F87171";
    dibujarBarraRedondeada(ctx, x, y, barW, hBar, 5);
    ctx.fill();

    ctx.fillStyle = "#18181B";
    ctx.font = "700 10px system-ui, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(item.unidades_salida), x + barW / 2, y - 5);

    ctx.fillStyle = "#3F3F46";
    ctx.font = "700 9px system-ui, Arial, sans-serif";
    ctx.fillText(item.codigo_base.slice(0, 9), x + barW / 2, padT + plotH + 15);
  });

  return canvas.toDataURL("image/png");
}

/**
 * Gráfica moderna de barras horizontales (Top 8 Mayor Frecuencia de Despachos).
 */
export function renderGraficaBarrasFrecuencia(
  items: TopArticuloStat[]
): string {
  const W = 540;
  const H = 195;
  const { canvas, ctx } = crearCanvasHD(W, H, 3);

  const top = items.slice(0, 8);
  if (top.length === 0) {
    ctx.fillStyle = "#A1A1AA";
    ctx.font = "12px system-ui, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Sin despachos registrados en el periodo", W / 2, H / 2);
    return canvas.toDataURL("image/png");
  }

  const padL = 74;
  const padR = 46;
  const padT = 10;
  const padB = 14;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxVal = Math.max(1, ...top.map((t) => t.frecuencia));
  const slotH = plotH / top.length;
  const barH = Math.min(13, slotH * 0.62);

  top.forEach((item, idx) => {
    const y = padT + idx * slotH + (slotH - barH) / 2;
    const wBar = Math.max(8, (item.frecuencia / maxVal) * plotW);

    // Carril gris suave de fondo
    ctx.fillStyle = "#F4F4F5";
    dibujarBarraRedondeada(ctx, padL, y, plotW, barH, 6);
    ctx.fill();

    // Barra azul sistema
    ctx.fillStyle = idx < 3 ? "#2563EB" : "#60A5FA";
    dibujarBarraRedondeada(ctx, padL, y, wBar, barH, 6);
    ctx.fill();

    // Código izquierda
    ctx.fillStyle = "#18181B";
    ctx.font = "700 9.5px system-ui, Arial, sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(item.codigo_base, padL - 8, y + barH / 2);

    // Valor derecha
    ctx.fillStyle = "#2563EB";
    ctx.font = "700 9.5px system-ui, Arial, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`${item.frecuencia}×`, padL + plotW + 8, y + barH / 2);
  });

  return canvas.toDataURL("image/png");
}
