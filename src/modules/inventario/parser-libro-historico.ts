import * as XLSX from "xlsx";

function normalizarCodigoBase(codigo: string): string {
  let base = codigo.trim().toUpperCase();
  if (base.endsWith("-F")) base = base.slice(0, -2);
  return base;
}

function esCodigoBasura(codigo: string, descripcion = ""): boolean {
  if (!codigo || !/[A-Z0-9]/.test(codigo)) return true;
  if (/^\*+$|^-+$|^LIBRE$|^VACIO$|^VACÍO$|^N\/A$/.test(codigo)) return true;
  if (/^\*+\s*libre\s*\*+$/i.test(descripcion.trim())) return true;
  return false;
}

export interface AlmacenLibro {
  codigo: string;
  nombre: string;
}

export interface ArticuloLibro {
  codigo_base: string;
  descripcion: string;
  observaciones: string;
  caracteristicas: string;
  imagen_url: string | null;
  ubicacion: string;
  almacen_codigo: string;
  cantidad: number | null;
}

export interface MovimientoDetalleLibro {
  id_externo: string;
  codigo_base: string;
  cantidad: number;
  stock_anterior: number;
  stock_nuevo: number;
}

export interface MovimientoLibro {
  id_externo: string;
  tipo: "entrada" | "salida" | "traslado" | "ajuste";
  correlativo_profit: string;
  almacen_origen: string;
  almacen_destino: string;
  nota: string;
  fecha: string;
  detalles: MovimientoDetalleLibro[];
}

export interface ResultadoLibroHistorico {
  almacenes: AlmacenLibro[];
  articulos: ArticuloLibro[];
  movimientos: MovimientoLibro[];
  totalLineasMovimientos: number;
  fotosDetectadas: number;
  cargasInicialesDetectadas: number;
  despachosAgrupados: number;
  rangoFechas: { desde: string; hasta: string };
}

function txt(valor: unknown): string {
  if (valor === null || valor === undefined) return "";
  if (typeof valor === "number" && Number.isInteger(valor)) return String(valor);
  return String(valor).trim();
}

function numEntero(valor: unknown): number {
  if (typeof valor === "number" && Number.isFinite(valor)) {
    return Math.round(valor);
  }
  const limpio = txt(valor).replace(",", ".");
  const n = Number(limpio);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

function extraerCodigoAlmacen(texto: string): string {
  const m = texto.match(/\b([A-Z]\d{2,5})\b/i);
  return m ? m[1].toUpperCase() : "";
}

function parseFechaIso(valor: unknown): string | null {
  if (valor instanceof Date && !Number.isNaN(valor.getTime())) {
    return valor.toISOString();
  }
  if (typeof valor === "number" && valor > 25000 && valor < 80000) {
    // Número de serie de fecha Excel
    const ms = Math.round((valor - 25569) * 86400 * 1000);
    const d = new Date(ms);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  const s = txt(valor);
  if (!s) return null;

  // Quitar comentario de zona horaria entre paréntesis: "(hora de Venezuela)"
  const sinParen = s.replace(/\s*\([^)]*\)\s*$/, "").trim();

  // Formato DD/MM/YYYY [HH:MM:SS]
  const dm = sinParen.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/
  );
  if (dm) {
    const dia = Number(dm[1]);
    const mes = Number(dm[2]) - 1;
    let anio = Number(dm[3]);
    if (anio < 100) anio += 2000;
    const h = Number(dm[4] ?? 12);
    const min = Number(dm[5] ?? 0);
    const seg = Number(dm[6] ?? 0);
    const d = new Date(Date.UTC(anio, mes, dia, h + 4, min, seg));
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }

  // Formato YYYY-MM-DD HH:MM:SS -> ISO con -04:00 (Venezuela)
  const isoEsp = sinParen.match(
    /^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})$/
  );
  if (isoEsp) {
    const d = new Date(`${isoEsp[1]}T${isoEsp[2]}-04:00`);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }

  const directo = new Date(sinParen);
  if (!Number.isNaN(directo.getTime())) {
    return directo.toISOString();
  }
  return null;
}

function pareceCorrelativo(texto: string): boolean {
  const s = texto.trim();
  if (!s || s.length > 24) return false;
  return /^(?:[A-Z]{0,4}[-#]?)?\d{2,12}$/i.test(s);
}

function buscarHoja(libro: XLSX.WorkBook, nombres: string[]): XLSX.WorkSheet | null {
  const mapa = new Map(
    libro.SheetNames.map((n) => [n.trim().toLowerCase(), n])
  );
  for (const candidato of nombres) {
    const real = mapa.get(candidato.toLowerCase());
    if (real) return libro.Sheets[real];
  }
  return null;
}

function matrizHoja(hoja: XLSX.WorkSheet): unknown[][] {
  return XLSX.utils.sheet_to_json<unknown[]>(hoja, {
    header: 1,
    defval: "",
    raw: true,
  });
}

export function esLibroCompletoHistorico(buffer: ArrayBuffer): boolean {
  const libro = XLSX.read(buffer, { type: "array", bookSheets: true });
  const nombres = new Set(libro.SheetNames.map((n) => n.trim().toLowerCase()));
  return (
    nombres.has("movimientos inventario") ||
    nombres.has("base de datos articulos")
  );
}

export function parsearLibroHistorico(
  buffer: ArrayBuffer
): ResultadoLibroHistorico {
  const libro = XLSX.read(buffer, { type: "array", cellDates: true });

  // 1. Almacenes
  const almacenes: AlmacenLibro[] = [];
  const hojaAlm = buscarHoja(libro, ["Almacenes"]);
  if (hojaAlm) {
    const filas = matrizHoja(hojaAlm);
    for (let i = 1; i < filas.length; i++) {
      const cod = txt(filas[i]?.[0]).toUpperCase();
      const nom = txt(filas[i]?.[1]);
      if (cod && /^[A-Z]\d{2,5}$/.test(cod)) {
        almacenes.push({ codigo: cod, nombre: nom || cod });
      }
    }
  }
  if (!almacenes.some((a) => a.codigo === "S011")) {
    almacenes.unshift({ codigo: "S011", nombre: "Almacén Principal (S011)" });
  }

  // 2. Artículos (base de datos articulos + ubicacion x estante + Reporte_Stock)
  const artMap = new Map<string, ArticuloLibro>();

  const asegurarArticulo = (codigoBase: string): ArticuloLibro => {
    let item = artMap.get(codigoBase);
    if (!item) {
      item = {
        codigo_base: codigoBase,
        descripcion: codigoBase,
        observaciones: "",
        caracteristicas: "",
        imagen_url: null,
        ubicacion: "",
        almacen_codigo: "S011",
        cantidad: null,
      };
      artMap.set(codigoBase, item);
    }
    return item;
  };

  const hojaBase = buscarHoja(libro, ["base de datos articulos"]);
  if (hojaBase) {
    const filas = matrizHoja(hojaBase);
    for (let i = 1; i < filas.length; i++) {
      const codRaw = txt(filas[i]?.[0]);
      if (!codRaw) continue;
      const cod = normalizarCodigoBase(codRaw);
      const desc = txt(filas[i]?.[1]);
      if (esCodigoBasura(cod, desc) || cod.includes("TOTAL")) continue;
      const obs = txt(filas[i]?.[2]);
      const img = txt(filas[i]?.[3]);
      const art = asegurarArticulo(cod);
      if (desc.length > art.descripcion.length || art.descripcion === cod) {
        if (desc) art.descripcion = desc;
      }
      if (obs && !art.observaciones) art.observaciones = obs;
      if (img && /^https?:\/\//i.test(img) && !art.imagen_url) {
        art.imagen_url = img;
      }
    }
  }

  const hojaUbic = buscarHoja(libro, ["ubicacion x estante"]);
  if (hojaUbic) {
    const filas = matrizHoja(hojaUbic);
    let idxHdr = -1;
    let cCod = -1;
    let cDesc = -1;
    let cAlm = -1;
    let cPas = -1;
    let cEst = -1;
    let cNiv = -1;
    let cUbi = -1;
    let cInfo = -1;

    for (let i = 0; i < Math.min(10, filas.length); i++) {
      const t = (filas[i] ?? []).map((v) => txt(v).toLowerCase());
      const ic = t.findIndex((x) => x === "codigo" || x === "código");
      if (ic !== -1) {
        idxHdr = i;
        cCod = ic;
        cDesc = t.findIndex((x) => x.includes("descrip"));
        cAlm = t.findIndex((x) => x.includes("almac"));
        cPas = t.findIndex((x) => x.includes("pasillo"));
        cEst = t.findIndex((x) => x.includes("estante"));
        cNiv = t.findIndex((x) => x.includes("nivel"));
        cUbi = t.findIndex((x) => x === "ubicacion" || x === "ubicación");
        cInfo = t.findIndex((x) => x.includes("info"));
        break;
      }
    }

    if (idxHdr !== -1) {
      for (let i = idxHdr + 1; i < filas.length; i++) {
        const f = filas[i] ?? [];
        const codRaw = txt(f[cCod]);
        if (!codRaw) continue;
        const cod = normalizarCodigoBase(codRaw);
        const desc = cDesc !== -1 ? txt(f[cDesc]) : "";
        if (esCodigoBasura(cod, desc)) continue;
        const art = asegurarArticulo(cod);
        if (desc && (art.descripcion === cod || desc.length > art.descripcion.length)) {
          art.descripcion = desc;
        }
        const almTxt = cAlm !== -1 ? txt(f[cAlm]) : "";
        const almCod = extraerCodigoAlmacen(almTxt);
        if (almCod) art.almacen_codigo = almCod;

        const info = cInfo !== -1 ? txt(f[cInfo]) : "";
        if (info && !art.caracteristicas.includes(info)) {
          art.caracteristicas = art.caracteristicas
            ? `${art.caracteristicas} · ${info}`
            : info;
        }

        const pas = cPas !== -1 ? txt(f[cPas]) : "";
        const est = cEst !== -1 ? txt(f[cEst]).replace(/estante\s*/i, "").trim() : "";
        const niv = cNiv !== -1 ? txt(f[cNiv]) : "";
        const ubi = cUbi !== -1 ? txt(f[cUbi]) : "";
        if (pas || est || niv || ubi) {
          const compuesta = [
            pas ? `P${pas}` : "",
            est ? est.padStart(2, "0") : "",
            niv ? niv.padStart(2, "0") : "",
            ubi,
          ]
            .filter(Boolean)
            .join("-");
          if (compuesta && !art.ubicacion.includes(compuesta)) {
            art.ubicacion = art.ubicacion
              ? `${art.ubicacion}, ${compuesta}`
              : compuesta;
          }
        }
      }
    }
  }

  const hojaStock = buscarHoja(libro, ["Reporte_Stock"]);
  if (hojaStock) {
    const filas = matrizHoja(hojaStock);
    let idxHdr = -1;
    let cCod = -1;
    let cDesc = -1;
    let cCant = -1;
    let cUbic = -1;
    for (let i = 0; i < Math.min(15, filas.length); i++) {
      const t = (filas[i] ?? []).map((v) => txt(v).toLowerCase());
      const ic = t.findIndex((x) => x === "código" || x === "codigo");
      const iq = t.findIndex((x) => x.includes("cantidad") || x.includes("stock"));
      if (ic !== -1 && iq !== -1) {
        idxHdr = i;
        cCod = ic;
        cCant = iq;
        cDesc = t.findIndex((x) => x.includes("descrip"));
        cUbic = t.findIndex((x) => x.includes("ubicac"));
        break;
      }
    }
    if (idxHdr !== -1) {
      for (let i = idxHdr + 1; i < filas.length; i++) {
        const f = filas[i] ?? [];
        const codRaw = txt(f[cCod]);
        if (!codRaw || codRaw.toLowerCase().includes("total")) continue;
        const cod = normalizarCodigoBase(codRaw);
        const desc = cDesc !== -1 ? txt(f[cDesc]) : "";
        if (esCodigoBasura(cod, desc)) continue;
        const art = asegurarArticulo(cod);
        if (desc && (art.descripcion === cod || desc.length > art.descripcion.length)) {
          art.descripcion = desc;
        }
        const cant = numEntero(f[cCant]);
        art.cantidad = (art.cantidad ?? 0) + cant;
        const ub = cUbic !== -1 ? txt(f[cUbic]) : "";
        if (ub) art.ubicacion = ub;
      }
    }
  }

  // 3. Encabezados de salidas (Encabezado_Movimientos)
  const encabezados = new Map<
    string,
    { fecha: string | null; motivo: string; responsable: string; detalles: string }
  >();
  const hojaEnc = buscarHoja(libro, ["Encabezado_Movimientos"]);
  if (hojaEnc) {
    const filas = matrizHoja(hojaEnc);
    for (let i = 1; i < filas.length; i++) {
      const f = filas[i] ?? [];
      const idSalida = txt(f[0]);
      if (!idSalida) continue;
      encabezados.set(idSalida, {
        fecha: parseFechaIso(f[1]),
        motivo: txt(f[2]),
        responsable: txt(f[3]),
        detalles: txt(f[4]),
      });
    }
  }

  // 4. Movimientos históricos (movimientos inventario)
  interface LineaCruda {
    orden: number;
    idMov: string;
    fechaIso: string;
    codigoBase: string;
    tipoOriginal: string;
    cantidadAbs: number;
    usuario: string;
    almacenOrigen: string;
    almacenDestino: string;
    motivo: string;
    detalles: string;
    idVenta: string;
    esCargaInicial: boolean;
  }

  const lineasCrudas: LineaCruda[] = [];
  const hojaMov = buscarHoja(libro, ["movimientos inventario"]);
  if (hojaMov) {
    const filas = matrizHoja(hojaMov);
    for (let i = 1; i < filas.length; i++) {
      const f = filas[i] ?? [];
      const idMov = txt(f[0]) || `row-${i}`;
      const codRaw = txt(f[2]);
      const tipoRaw = txt(f[3]).toLowerCase();
      const cantRaw = numEntero(f[4]);
      if (!codRaw || cantRaw === 0) continue;

      const codigoBase = normalizarCodigoBase(codRaw);
      if (!codigoBase) continue;

      const usuario = txt(f[5]);
      const almOrig = extraerCodigoAlmacen(txt(f[6])) || txt(f[6]).toUpperCase() || "S011";
      const almDest = extraerCodigoAlmacen(txt(f[7])) || txt(f[7]).toUpperCase();
      const motivo = txt(f[8]);
      const detalles = txt(f[9]);
      const idVenta = txt(f[10]);

      const enc = idVenta ? encabezados.get(idVenta) : undefined;
      const fechaIso =
        parseFechaIso(f[1]) ||
        enc?.fecha ||
        "2026-08-19T13:00:00.000Z";

      const textoCombinado = `${motivo} ${detalles}`.toLowerCase();
      const esCargaInicial =
        textoCombinado.includes("punto de partida") ||
        textoCombinado.includes("inventario inicial");

      asegurarArticulo(codigoBase);

      lineasCrudas.push({
        orden: i,
        idMov,
        fechaIso,
        codigoBase,
        tipoOriginal: tipoRaw,
        cantidadAbs: Math.abs(cantRaw),
        usuario,
        almacenOrigen: almOrig,
        almacenDestino: almDest,
        motivo,
        detalles,
        idVenta,
        esCargaInicial,
      });
    }
  }

  // Ordenar cronológicamente para reconstruir stock_anterior -> stock_nuevo fielmente
  lineasCrudas.sort((a, b) => {
    const cmp = a.fechaIso.localeCompare(b.fechaIso);
    return cmp !== 0 ? cmp : a.orden - b.orden;
  });

  const saldoCorriente = new Map<string, number>();
  const grupos = new Map<string, MovimientoLibro>();
  let cargasInicialesDetectadas = 0;

  for (const linea of lineasCrudas) {
    let tipo: "entrada" | "salida" | "traslado" | "ajuste";
    let signo = 1;

    if (linea.esCargaInicial) {
      tipo = "ajuste";
      signo = 1;
      cargasInicialesDetectadas += 1;
    } else if (linea.tipoOriginal.includes("salida")) {
      tipo = "salida";
      signo = -1;
    } else if (linea.tipoOriginal.includes("traslado")) {
      tipo = "traslado";
      signo = -1;
    } else if (linea.motivo.toLowerCase().includes("ajuste")) {
      tipo = "ajuste";
      signo = linea.tipoOriginal.includes("salida") ? -1 : 1;
    } else {
      tipo = "entrada";
      signo = 1;
    }

    const claveSaldo = `${linea.codigoBase}::${linea.almacenOrigen}`;
    const stockAnterior = saldoCorriente.get(claveSaldo) ?? 0;
    const delta = signo * linea.cantidadAbs;
    const stockNuevo = stockAnterior + delta;
    saldoCorriente.set(claveSaldo, stockNuevo);

    const enc = linea.idVenta ? encabezados.get(linea.idVenta) : undefined;
    const claveGrupo = linea.idVenta
      ? `venta:${linea.idVenta}`
      : `mov:${linea.idMov}`;

    let mov = grupos.get(claveGrupo);
    if (!mov) {
      let correlativo = "";
      if (pareceCorrelativo(linea.detalles)) {
        correlativo = linea.detalles;
      } else if (enc && pareceCorrelativo(enc.motivo)) {
        correlativo = enc.motivo;
      } else if (enc && pareceCorrelativo(enc.detalles)) {
        correlativo = enc.detalles;
      }

      const partesNota = [
        linea.motivo || enc?.motivo || "",
        linea.detalles && linea.detalles !== correlativo ? linea.detalles : "",
        enc?.detalles && enc.detalles !== linea.detalles && enc.detalles !== correlativo
          ? enc.detalles
          : "",
        linea.usuario ? `(${linea.usuario})` : "",
      ].filter(Boolean);

      mov = {
        id_externo: claveGrupo,
        tipo,
        correlativo_profit: correlativo,
        almacen_origen: linea.almacenOrigen || "S011",
        almacen_destino:
          tipo === "traslado" && linea.almacenDestino
            ? linea.almacenDestino
            : "",
        nota: partesNota.join(" · "),
        fecha: linea.fechaIso,
        detalles: [],
      };
      grupos.set(claveGrupo, mov);
    }

    mov.detalles.push({
      id_externo: `det:${linea.idMov}`,
      codigo_base: linea.codigoBase,
      cantidad: delta,
      stock_anterior: stockAnterior,
      stock_nuevo: stockNuevo,
    });
  }

  const movimientos = Array.from(grupos.values());
  const articulos = Array.from(artMap.values());
  const fotosDetectadas = articulos.filter((a) => Boolean(a.imagen_url)).length;
  const despachosAgrupados = movimientos.filter((m) =>
    m.id_externo.startsWith("venta:")
  ).length;

  const rangoFechas = {
    desde: lineasCrudas[0]?.fechaIso.slice(0, 10) ?? "",
    hasta: lineasCrudas[lineasCrudas.length - 1]?.fechaIso.slice(0, 10) ?? "",
  };

  return {
    almacenes,
    articulos,
    movimientos,
    totalLineasMovimientos: lineasCrudas.length,
    fotosDetectadas,
    cargasInicialesDetectadas,
    despachosAgrupados,
    rangoFechas,
  };
}
