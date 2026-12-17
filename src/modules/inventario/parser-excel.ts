import * as XLSX from "xlsx";
import type { FilaImportacion, ResultadoParseoExcel } from "./types";

function textoCelda(valor: unknown): string {
  if (valor === null || valor === undefined) return "";
  if (typeof valor === "number" && Number.isInteger(valor)) {
    return String(valor);
  }
  return String(valor).trim();
}

function parseNumero(valor: unknown): number {
  if (typeof valor === "number" && Number.isFinite(valor)) {
    return valor;
  }
  let texto = textoCelda(valor);
  if (!texto) return 0;
  const negativo = texto.startsWith("-") || texto.startsWith("(");
  texto = texto.replace(/[()+\-\s\u00a0]/g, "");
  if (!texto) return 0;

  if (texto.includes(",") && texto.includes(".")) {
    if (texto.lastIndexOf(",") > texto.lastIndexOf(".")) {
      texto = texto.replace(/\./g, "").replace(",", ".");
    } else {
      texto = texto.replace(/,/g, "");
    }
  } else if (texto.includes(",")) {
    const dec = texto.length - texto.lastIndexOf(",") - 1;
    texto = dec <= 2 ? texto.replace(",", ".") : texto.replace(/,/g, "");
  } else if (texto.includes(".")) {
    const partes = texto.split(".");
    if (partes.length === 2 && partes[1].length === 3 && partes[0].length > 0) {
      texto = texto.replace(".", "");
    }
  }

  const num = Number(texto);
  if (!Number.isFinite(num)) return 0;
  return negativo ? -num : num;
}

export function normalizarCodigoBase(codigo: string): string {
  let base = codigo.trim().toUpperCase();
  if (base.endsWith("-F")) {
    base = base.slice(0, -2);
  }
  return base;
}

function esCodigoBasura(codigo: string, descripcion = ""): boolean {
  if (!codigo || !/[A-Z0-9]/.test(codigo)) return true;
  if (/^\*+$|^-+$|^LIBRE$|^VACIO$|^VACÍO$|^N\/A$/.test(codigo)) return true;
  if (/^\*+\s*libre\s*\*+$/i.test(descripcion.trim())) return true;
  return false;
}

export function parsearHojaInventario(
  buffer: ArrayBuffer
): ResultadoParseoExcel {
  const libro = XLSX.read(buffer, { type: "array", cellDates: true });
  const nombreHoja = libro.SheetNames[0];
  if (!nombreHoja) {
    throw new Error("El archivo no contiene hojas.");
  }

  const hoja = libro.Sheets[nombreHoja];
  const matriz = XLSX.utils.sheet_to_json<unknown[]>(hoja, {
    header: 1,
    defval: "",
    raw: true,
  });

  let indiceEncabezado = -1;
  let colCodigo = -1;
  let colDescripcion = -1;
  let colCantidad = -1;
  let colUbicacion = -1;
  let colPrecio = -1;
  let colAlternos = -1;
  let colMinimo = -1;

  for (let i = 0; i < Math.min(25, matriz.length); i++) {
    const fila = matriz[i] ?? [];
    const textos = fila.map((c) => textoCelda(c).toLowerCase());
    const idxCod = textos.findIndex((t) =>
      /^(c[oó]digo|c[oó]d\.?|codigo_?base|codigoarticulo|art[ií]culo)$/.test(t)
    );
    const idxCant = textos.findIndex(
      (t) =>
        t.includes("cantidad") ||
        t.includes("stock") ||
        t.includes("existencia")
    );
    if (idxCod !== -1 && idxCant !== -1) {
      indiceEncabezado = i;
      colCodigo = idxCod;
      colCantidad = idxCant;
      colDescripcion = textos.findIndex((t) => t.includes("descrip"));
      colUbicacion = textos.findIndex(
        (t) => t.includes("ubicac") || t === "pasillo" || t === "estante"
      );
      colPrecio = textos.findIndex(
        (t) => t.includes("precio") || t.includes("pvp") || t.includes("costo")
      );
      colAlternos = textos.findIndex(
        (t) =>
          t.includes("alterno") ||
          t.includes("alias") ||
          t.includes("apodo") ||
          t.includes("sinonimo")
      );
      colMinimo = textos.findIndex(
        (t) => t.includes("m[ií]nimo") || t.includes("minimo") || t === "min"
      );
      break;
    }
  }

  if (indiceEncabezado === -1) {
    throw new Error(
      "No se encontraron las columnas 'Código' y 'Cantidad / Stock' en las primeras 25 filas."
    );
  }

  let fechaDetectada = "";
  let almacenDetectado = "";
  for (let i = 0; i <= indiceEncabezado; i++) {
    for (const celda of matriz[i] ?? []) {
      if (!fechaDetectada && celda instanceof Date) {
        const d = String(celda.getDate()).padStart(2, "0");
        const m = String(celda.getMonth() + 1).padStart(2, "0");
        fechaDetectada = `${d}/${m}/${celda.getFullYear()}`;
      } else if (typeof celda === "string") {
        if (!fechaDetectada) {
          const mf = celda.match(
            /(?:Fecha(?:\s+de\s+Emisi[oó]n)?\s*[:\-]\s*)?(\d{1,2}\/\d{1,2}\/\d{2,4})/i
          );
          if (mf) fechaDetectada = mf[1];
        }
        if (!almacenDetectado) {
          const ma = celda.match(/Almac[eé]n\s*:\s*[^|\n]*?\b([A-Z]\d{2,5})\b/i);
          if (ma) almacenDetectado = ma[1].toUpperCase();
        }
      }
    }
  }

  const agrupadas = new Map<string, FilaImportacion>();
  const advertencias: string[] = [];

  for (let i = indiceEncabezado + 1; i < matriz.length; i++) {
    const fila = matriz[i] ?? [];
    const crudoCodigo = textoCelda(fila[colCodigo]);
    const lowerCod = crudoCodigo.toLowerCase();
    if (!crudoCodigo || lowerCod.includes("total") || lowerCod === "subtotal") {
      continue;
    }

    const codigoBase = normalizarCodigoBase(crudoCodigo);
    const descripcion =
      colDescripcion !== -1 ? textoCelda(fila[colDescripcion]) : "";
    if (esCodigoBasura(codigoBase, descripcion)) continue;

    const cantidad = Math.round(parseNumero(fila[colCantidad]));
    const ubicacion =
      colUbicacion !== -1 ? textoCelda(fila[colUbicacion]) : "";
    const precioRef =
      colPrecio !== -1 ? Math.max(0, Number(parseNumero(fila[colPrecio]).toFixed(2))) : 0;
    const nombresAlternos =
      colAlternos !== -1 ? textoCelda(fila[colAlternos]) : "";
    const stockMinimo =
      colMinimo !== -1 ? Math.max(0, Math.round(parseNumero(fila[colMinimo]))) : 0;

    const previa = agrupadas.get(codigoBase);
    if (previa) {
      previa.cantidad += cantidad;
      if (descripcion.length > previa.descripcion.length) {
        previa.descripcion = descripcion;
      }
      if (ubicacion && !previa.ubicacion.includes(ubicacion)) {
        previa.ubicacion = previa.ubicacion
          ? `${previa.ubicacion}, ${ubicacion}`
          : ubicacion;
      }
      if (precioRef > 0) previa.precio_ref = precioRef;
      if (nombresAlternos && !previa.nombres_alternos) {
        previa.nombres_alternos = nombresAlternos;
      }
      if (stockMinimo > 0) previa.stock_minimo = stockMinimo;
    } else {
      agrupadas.set(codigoBase, {
        codigo_base: codigoBase,
        descripcion: descripcion || codigoBase,
        cantidad,
        ubicacion,
        precio_ref: precioRef,
        nombres_alternos: nombresAlternos,
        stock_minimo: stockMinimo,
      });
    }
  }

  const filas = Array.from(agrupadas.values());
  if (filas.length === 0) {
    advertencias.push("No se encontraron artículos válidos en el archivo.");
  }

  const columnasDetectadas = [
    "Código",
    "Cantidad",
    colDescripcion !== -1 ? "Descripción" : null,
    colUbicacion !== -1 ? "Ubicación" : null,
    colPrecio !== -1 ? "Precio" : null,
    colAlternos !== -1 ? "Nombres alternos" : null,
    colMinimo !== -1 ? "Stock mínimo" : null,
  ].filter(Boolean) as string[];

  const totalUnidades = filas.reduce((acc, f) => acc + f.cantidad, 0);

  return {
    filas,
    fechaDetectada,
    almacenDetectado,
    totalUnidades,
    columnasDetectadas,
    advertencias,
  };
}
