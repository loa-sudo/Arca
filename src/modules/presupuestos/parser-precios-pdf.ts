import { getDocumentProxy } from "unpdf";

export interface FilaPrecioPdfProfit {
  codigo_base: string;
  descripcion: string;
  precio_ref: number;
  precio_bs: number;
  fecha_act: string;
  es_fiscal: boolean;
}

export interface ResultadoPreciosPdfProfit {
  nombre: string;
  tasaBcv: number;
  fechaPdf: string;
  totalFilasPdf: number;
  duplicadosAgrupados: number;
  filas: FilaPrecioPdfProfit[];
  advertencias: string[];
}

const FECHA_TOKEN_RE = /^\d{2}\/\d{2}\/\d{4}$/;
const MONTO_TOKEN_RE = /^-?[\d.,]+$/;

export function parsearMontoProfit(raw: string): number {
  let s = String(raw || "")
    .trim()
    .replace(/\s+/g, "");
  if (!s || !/[0-9]/.test(s)) return NaN;

  if (s.includes(",") && s.includes(".")) {
    s =
      s.lastIndexOf(",") > s.lastIndexOf(".")
        ? s.replace(/\./g, "").replace(",", ".")
        : s.replace(/,/g, "");
  } else if (s.includes(",")) {
    const dec = s.length - s.lastIndexOf(",") - 1;
    s = dec <= 2 ? s.replace(",", ".") : s.replace(/,/g, "");
  } else if (s.includes(".")) {
    const partes = s.split(".");
    if (partes.length === 2 && partes[1].length === 3 && partes[0].length > 0) {
      s = s.replace(".", "");
    }
  }

  const num = Number(s);
  return Number.isFinite(num) && num >= 0 ? Number(num.toFixed(2)) : NaN;
}

export function normalizarCodigoPrecio(codigoRaw: string): {
  codigoBase: string;
  esNoFiscal: boolean;
} {
  const limpio = codigoRaw.trim().toUpperCase().replace(/\s+/g, " ");
  const esNoFiscal = /(?:\s*-F|-)$/i.test(limpio);
  const codigoBase = limpio
    .replace(/\s*-F$/i, "")
    .replace(/-+$/, "")
    .replace(/\s+/g, "")
    .trim();
  return { codigoBase, esNoFiscal };
}

/**
 * Parsea el reporte PDF "LISTADO DE PRECIOS" exportado desde Profit Plus Administrativo.
 * Extrae automáticamente la Tasa BCV, precios en Bs. y USD, y agrupa códigos "-F"
 * dando prioridad siempre al precio fiscal del código base.
 */
export async function parsearPreciosProfitPdf(
  bytes: Uint8Array,
  nombreArchivo: string
): Promise<ResultadoPreciosPdfProfit> {
  const pdf = await getDocumentProxy(bytes);
  const mapa = new Map<string, FilaPrecioPdfProfit>();
  const advertencias: string[] = [];

  let tasaBcv = 0;
  let fechaPdf = "";
  let totalFilasPdf = 0;
  let duplicadosAgrupados = 0;

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();

    const lineas = new Map<
      number,
      { text: string; x0: number; x1: number; top: number }[]
    >();
    let pageText = "";

    for (const raw of tc.items) {
      if (!("str" in raw) || !raw.str.trim()) continue;
      pageText += raw.str + " ";
      const x0 = raw.transform[4];
      const x1 = x0 + raw.width;
      const top = vp.height - raw.transform[5];
      const clave = Math.round(top / 2) * 2;
      const arr = lineas.get(clave) ?? [];
      arr.push({ text: raw.str.trim(), x0, x1, top });
      lineas.set(clave, arr);
    }

    if (!fechaPdf) {
      const mFecha = pageText.match(/Fecha:\s*(\d{1,2}\/\d{1,2}\/\d{2,4})/i);
      if (mFecha) fechaPdf = mFecha[1];
    }
    if (!tasaBcv) {
      const mTasa = pageText.match(/TASA\s+BCV\s+([\d.,]+)/i);
      if (mTasa) {
        const parsedTasa = parsearMontoProfit(mTasa[1]);
        if (Number.isFinite(parsedTasa) && parsedTasa > 0) {
          tasaBcv = parsedTasa;
        }
      }
    }

    const ordenadas = [...lineas.entries()].sort((a, b) => a[0] - b[0]);
    for (const [, palabras] of ordenadas) {
      palabras.sort((a, b) => a.x0 - b.x0);
      if (palabras.length < 4) continue;

      const primero = palabras[0];
      if (!primero || primero.x0 > 105) continue;

      const encabezadoCheck = primero.text.toUpperCase();
      if (
        encabezadoCheck === "CODIGO" ||
        encabezadoCheck === "CÓDIGO" ||
        encabezadoCheck === "PROFIT" ||
        encabezadoCheck === "INVENTARIO" ||
        encabezadoCheck === "TASA"
      ) {
        continue;
      }

      // Buscar fecha de actualización (DD/MM/YYYY) que separa descripción de precios
      const idxFecha = palabras.findIndex(
        (w, idx) => idx > 0 && FECHA_TOKEN_RE.test(w.text)
      );
      if (idxFecha === -1) continue;

      // Extraer los 2 montos finales a la derecha de la fecha: Precio Bs. y Precio $
      const derecha = palabras
        .slice(idxFecha + 1)
        .filter((w) => MONTO_TOKEN_RE.test(w.text) && /[0-9]/.test(w.text));

      if (derecha.length < 2) continue;

      const precioBs = parsearMontoProfit(derecha[derecha.length - 2].text);
      const precioUsd = parsearMontoProfit(derecha[derecha.length - 1].text);
      if (!Number.isFinite(precioUsd)) continue;

      // Si el sufijo "-F" vino como token separado inmediatamente después del código
      let idxFinCodigo = 0;
      let codigoBruto = primero.text;
      if (
        palabras[1] &&
        idxFecha > 1 &&
        /^-F$/i.test(palabras[1].text.trim())
      ) {
        codigoBruto = `${codigoBruto} ${palabras[1].text.trim()}`;
        idxFinCodigo = 1;
      }

      const { codigoBase, esNoFiscal } = normalizarCodigoPrecio(codigoBruto);
      if (!codigoBase || !/[A-Z0-9]/.test(codigoBase)) continue;
      if (/^(\*+|-+|LIBRE|VACIO|VACÍO|N\/A|TOTAL|SUBTOTAL)$/i.test(codigoBase)) {
        continue;
      }

      const descripcion = palabras
        .slice(idxFinCodigo + 1, idxFecha)
        .map((w) => w.text)
        .join(" ")
        .trim();

      if (/^\*+\s*libre\s*\*+$/i.test(descripcion)) continue;

      totalFilasPdf++;

      const prev = mapa.get(codigoBase);
      if (prev) {
        duplicadosAgrupados++;
        // Priorizar siempre la fila fiscal (!esNoFiscal) frente a la variante "-F"
        const esMejor =
          (!prev.es_fiscal && !esNoFiscal) ||
          (prev.es_fiscal === !esNoFiscal && prev.precio_ref <= 0 && precioUsd > 0);
        if (!esMejor) continue;
      }

      mapa.set(codigoBase, {
        codigo_base: codigoBase,
        descripcion: descripcion || prev?.descripcion || codigoBase,
        precio_ref: precioUsd,
        precio_bs: Number.isFinite(precioBs) ? precioBs : 0,
        fecha_act: palabras[idxFecha].text,
        es_fiscal: !esNoFiscal,
      });
    }
  }

  const filas = Array.from(mapa.values());
  if (filas.length === 0) {
    advertencias.push(
      "No se detectaron artículos válidos. Verifica que el PDF sea el reporte 'LISTADO DE PRECIOS' generado por Profit Plus Administrativo."
    );
  }
  if (tasaBcv <= 0 && filas.length > 0) {
    advertencias.push(
      "No se encontró la Tasa BCV en el encabezado del PDF; puedes escribirla manualmente en Presupuestos."
    );
  }

  return {
    nombre: nombreArchivo,
    tasaBcv,
    fechaPdf,
    totalFilasPdf,
    duplicadosAgrupados,
    filas,
    advertencias,
  };
}
