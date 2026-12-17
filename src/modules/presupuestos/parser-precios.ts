import * as XLSX from "xlsx";

export interface ColumnaHoja {
  indice: number;
  letra: string;
  nombre: string;
}

export interface HojaPreciosInspeccion {
  nombre: string;
  matriz: unknown[][];
  filaEncabezado: number;
  columnas: ColumnaHoja[];
  colCodigoSugerida: number;
  colPrecioSugerida: number;
  colDescripcionSugerida: number;
}

export interface FilaPrecioImportar {
  codigo_base: string;
  descripcion: string;
  precio_ref: number;
}

function txt(valor: unknown): string {
  if (valor === null || valor === undefined) return "";
  if (typeof valor === "number" && Number.isInteger(valor)) return String(valor);
  return String(valor).trim();
}

function letraColumna(idx: number): string {
  let n = idx;
  let res = "";
  while (n >= 0) {
    res = String.fromCharCode((n % 26) + 65) + res;
    n = Math.floor(n / 26) - 1;
  }
  return res;
}

function normalizarCodigo(codigo: string): string {
  let base = codigo.trim().toUpperCase();
  if (base.endsWith("-F")) base = base.slice(0, -2);
  return base;
}

function esCodigoBasura(codigo: string, descripcion = ""): boolean {
  if (!codigo || !/[A-Z0-9]/.test(codigo)) return true;
  if (/^\*+$|^-+$|^LIBRE$|^VACIO$|^VACÍO$|^N\/A$|^TOTAL$|^SUBTOTAL$/i.test(codigo)) {
    return true;
  }
  if (/^\*+\s*libre\s*\*+$/i.test(descripcion.trim())) return true;
  return false;
}

export function parsePrecio(valor: unknown): number | null {
  if (typeof valor === "number" && Number.isFinite(valor)) {
    return Math.max(0, Number(valor.toFixed(2)));
  }
  let s = txt(valor);
  if (!s) return null;
  // Quitar símbolos de moneda y espacios
  s = s.replace(/(USD|US\$|BS\.?|VEF|VES|\$|€|\s|\u00a0)/gi, "");
  if (!s || s === "-" || s === "—") return null;

  if (s.includes(",") && s.includes(".")) {
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) {
      s = s.replace(/\./g, "").replace(",", ".");
    } else {
      s = s.replace(/,/g, "");
    }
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
  if (!Number.isFinite(num) || num < 0) return null;
  return Number(num.toFixed(2));
}

export function inspeccionarHojaMatriz(
  nombre: string,
  matriz: unknown[][]
): HojaPreciosInspeccion {
  let filaEncabezado = 0;
  let colCodigoSugerida = -1;
  let colPrecioSugerida = -1;
  let colDescripcionSugerida = -1;

  for (let i = 0; i < Math.min(25, matriz.length); i++) {
    const fila = matriz[i] ?? [];
    const textos = fila.map((v) => txt(v).toLowerCase());
    const idxCod = textos.findIndex((t) =>
      /^(c[oó]digo|c[oó]d\.?|codigo_?base|codigoarticulo|art[ií]culo|sku|ref\.?)$/.test(
        t
      ) || t.includes("código") || t.includes("codigo")
    );
    const idxPre = textos.findIndex(
      (t) =>
        t.includes("precio") ||
        t.includes("pvp") ||
        t.includes("tarifa") ||
        t.includes("venta") ||
        t.includes("usd") ||
        t.includes("detal") ||
        t.includes("mayor") ||
        t.includes("monto") ||
        t === "valor"
    );

    if (idxCod !== -1 && idxPre !== -1) {
      filaEncabezado = i;
      colCodigoSugerida = idxCod;
      colPrecioSugerida = idxPre;
      colDescripcionSugerida = textos.findIndex(
        (t) => t.includes("descrip") || t.includes("nombre") || t === "articulo" || t === "artículo"
      );
      break;
    }

    if (idxCod !== -1 && colCodigoSugerida === -1) {
      filaEncabezado = i;
      colCodigoSugerida = idxCod;
      colDescripcionSugerida = textos.findIndex(
        (t) => t.includes("descrip") || t.includes("nombre")
      );
    }
  }

  const filaHdr = matriz[filaEncabezado] ?? [];
  const maxCols = Math.max(
    filaHdr.length,
    ...matriz.slice(filaEncabezado, filaEncabezado + 15).map((r) => (r ?? []).length)
  );

  const columnas: ColumnaHoja[] = [];
  for (let c = 0; c < maxCols; c++) {
    const raw = txt(filaHdr[c]);
    columnas.push({
      indice: c,
      letra: letraColumna(c),
      nombre: raw || `Columna ${letraColumna(c)}`,
    });
  }

  if (colCodigoSugerida === -1 && columnas.length > 0) {
    colCodigoSugerida = 0;
  }
  if (colPrecioSugerida === -1 && columnas.length > 1) {
    // Buscar la primera columna con valores numéricos en las filas siguientes
    for (let c = 0; c < columnas.length; c++) {
      if (c === colCodigoSugerida || c === colDescripcionSugerida) continue;
      let numericos = 0;
      for (let r = filaEncabezado + 1; r < Math.min(matriz.length, filaEncabezado + 15); r++) {
        if (parsePrecio(matriz[r]?.[c]) !== null) numericos++;
      }
      if (numericos >= 3) {
        colPrecioSugerida = c;
        break;
      }
    }
    if (colPrecioSugerida === -1) {
      colPrecioSugerida = Math.min(columnas.length - 1, colCodigoSugerida === 0 ? 1 : 0);
    }
  }

  return {
    nombre,
    matriz,
    filaEncabezado,
    columnas,
    colCodigoSugerida,
    colPrecioSugerida,
    colDescripcionSugerida,
  };
}

export function leerLibroPrecios(buffer: ArrayBuffer): HojaPreciosInspeccion[] {
  const libro = XLSX.read(buffer, { type: "array", cellDates: false });
  if (libro.SheetNames.length === 0) {
    throw new Error("El archivo no contiene hojas.");
  }

  return libro.SheetNames.map((nombre) => {
    const hoja = libro.Sheets[nombre];
    const matriz = XLSX.utils.sheet_to_json<unknown[]>(hoja, {
      header: 1,
      defval: "",
      raw: true,
    });
    return inspeccionarHojaMatriz(nombre, matriz);
  });
}

export function extraerFilasPrecios(params: {
  matriz: unknown[][];
  filaEncabezado: number;
  colCodigo: number;
  colPrecio: number;
  colDescripcion: number;
  ignorarCeros: boolean;
  factorMultiplicador: number;
}): { filas: FilaPrecioImportar[]; omitidasCero: number } {
  const {
    matriz,
    filaEncabezado,
    colCodigo,
    colPrecio,
    colDescripcion,
    ignorarCeros,
    factorMultiplicador,
  } = params;

  const factor = Number.isFinite(factorMultiplicador) && factorMultiplicador > 0
    ? factorMultiplicador
    : 1;

  const mapa = new Map<string, FilaPrecioImportar>();
  let omitidasCero = 0;

  for (let i = filaEncabezado + 1; i < matriz.length; i++) {
    const f = matriz[i] ?? [];
    const codRaw = txt(f[colCodigo]);
    if (!codRaw) continue;
    const lower = codRaw.toLowerCase();
    if (lower.includes("total") || lower === "subtotal") continue;

    const desc = colDescripcion >= 0 ? txt(f[colDescripcion]) : "";
    const codigoBase = normalizarCodigo(codRaw);
    if (esCodigoBasura(codigoBase, desc)) continue;

    const precioCrudo = parsePrecio(f[colPrecio]);
    if (precioCrudo === null) {
      omitidasCero++;
      continue;
    }
    if (ignorarCeros && precioCrudo <= 0) {
      omitidasCero++;
      continue;
    }

    const precioFinal = Number((precioCrudo * factor).toFixed(2));
    const prev = mapa.get(codigoBase);
    if (!prev || precioFinal > 0) {
      mapa.set(codigoBase, {
        codigo_base: codigoBase,
        descripcion: desc || prev?.descripcion || "",
        precio_ref: precioFinal,
      });
    }
  }

  return {
    filas: Array.from(mapa.values()),
    omitidasCero,
  };
}

export function descargarPlantillaPreciosExcel(): void {
  const filas = [
    ["Código", "Descripción", "Precio USD"],
    ["MOT004", "AROS DE TEFLON", 4.5],
    ["MOT001", "ANILLOS BELARUS 1221 Y 1523 CON TURBO", 38.0],
    ["4FORD012", "CONCHAS DE BANCADA 0.20 FORD - 87790260", 24.75],
  ];
  const hoja = XLSX.utils.aoa_to_sheet(filas);
  hoja["!cols"] = [{ wch: 15 }, { wch: 44 }, { wch: 14 }];
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hoja, "Precios");
  const buffer = XLSX.write(libro, { bookType: "xlsx", type: "array" });
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "Plantilla_Lista_Precios.xlsx";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
