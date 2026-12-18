"use client";

import * as XLSX from "xlsx";
import { createClient } from "@/lib/supabase/client";
import { construirZipBlob, type ArchivoZipEntrada } from "@/lib/zip-builder";
import {
  calcularSha256Datos,
  SECCIONES_RESPALDO,
  TABLAS_RESTAURACION_ORDEN,
  type DiagnosticoRespaldo,
  type PaqueteRespaldoJson,
  type SeccionRespaldoId,
} from "./types";
import { registrarEventoRespaldoAction } from "./actions";

const PAGE_SIZE = 1000;

async function descargarTablaPaginada(
  tabla: string,
  columnaOrden: string = "id"
): Promise<Record<string, unknown>[]> {
  const supabase = createClient();
  const filas: Record<string, unknown>[] = [];
  let desde = 0;

  while (true) {
    const { data, error } = await supabase
      .from(tabla as never)
      .select("*")
      .order(columnaOrden, { ascending: true })
      .range(desde, desde + PAGE_SIZE - 1);

    if (error) {
      throw new Error(`Error exportando tabla ${tabla}: ${error.message}`);
    }

    const lote = (data ?? []) as unknown as Record<string, unknown>[];
    filas.push(...lote);
    if (lote.length < PAGE_SIZE) break;
    desde += PAGE_SIZE;
  }

  return filas;
}

function descargarBlob(blob: Blob, nombreArchivo: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombreArchivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function sanitizarParaExcel(
  filas: Record<string, unknown>[]
): Record<string, unknown>[] {
  return filas.map((fila) => {
    const limpia: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fila)) {
      if (v === null || v === undefined) {
        limpia[k] = "";
      } else if (typeof v === "object") {
        const str = JSON.stringify(v);
        limpia[k] =
          str.length > 32000
            ? `${str.slice(0, 31980)}... [TRUNCADO]`
            : str;
      } else if (typeof v === "string" && v.length > 32000) {
        limpia[k] = `${v.slice(0, 31980)}... [TRUNCADO]`;
      } else {
        limpia[k] = v;
      }
    }
    return limpia;
  });
}

export async function recolectarDatosRespaldo(
  secciones: SeccionRespaldoId[],
  onProgreso?: (pct: number, mensaje: string) => void
): Promise<{
  datos: Record<string, unknown[]>;
  conteos: Record<string, number>;
  totalRegistros: number;
}> {
  const tablasUnicas: string[] = [];
  const necesitaMapaAlmacen =
    secciones.includes("inventario") || secciones.includes("movimientos");
  const necesitaMapaArticulo =
    secciones.includes("inventario") ||
    secciones.includes("movimientos") ||
    secciones.includes("solicitudes");

  for (const secId of secciones) {
    const def = SECCIONES_RESPALDO.find((s) => s.id === secId);
    if (!def) continue;
    for (const t of def.tablas) {
      if (!tablasUnicas.includes(t)) tablasUnicas.push(t);
    }
  }

  const datos: Record<string, unknown[]> = {};
  const conteos: Record<string, number> = {};
  let totalRegistros = 0;

  for (let i = 0; i < tablasUnicas.length; i++) {
    const tabla = tablasUnicas[i];
    const pct = Math.round(((i + 1) / Math.max(1, tablasUnicas.length)) * 80);
    onProgreso?.(pct, `Exportando ${tabla}…`);

    const filas = await descargarTablaPaginada(tabla, "id");
    datos[tabla] = filas;
    conteos[tabla] = filas.length;
    totalRegistros += filas.length;
  }

  // Enriquecer stock_almacen con códigos legibles para máxima portabilidad
  if (necesitaMapaArticulo || necesitaMapaAlmacen) {
    const almacenesMap = new Map<string, string>();
    const almSource =
      (datos.almacenes as Record<string, unknown>[] | undefined) ??
      (await descargarTablaPaginada("almacenes", "id"));
    for (const a of almSource) {
      if (typeof a.id === "string" && typeof a.codigo === "string") {
        almacenesMap.set(a.id, a.codigo);
      }
    }

    const articulosMap = new Map<string, string>();
    if (necesitaMapaArticulo && Array.isArray(datos.articulos)) {
      for (const art of datos.articulos as Record<string, unknown>[]) {
        if (typeof art.id === "string" && typeof art.codigo_base === "string") {
          articulosMap.set(art.id, art.codigo_base);
        }
      }
    }

    if (Array.isArray(datos.stock_almacen)) {
      datos.stock_almacen = (datos.stock_almacen as Record<string, unknown>[]).map(
        (s) => ({
          ...s,
          articulo_codigo:
            (typeof s.articulo_id === "string" && articulosMap.get(s.articulo_id)) ||
            "",
          almacen_codigo:
            (typeof s.almacen_id === "string" && almacenesMap.get(s.almacen_id)) ||
            "",
        })
      );
    }

    if (Array.isArray(datos.movimientos)) {
      datos.movimientos = (datos.movimientos as Record<string, unknown>[]).map(
        (m) => ({
          ...m,
          almacen_origen_codigo:
            (typeof m.almacen_origen_id === "string" &&
              almacenesMap.get(m.almacen_origen_id)) ||
            "",
          almacen_destino_codigo:
            (typeof m.almacen_destino_id === "string" &&
              almacenesMap.get(m.almacen_destino_id)) ||
            "",
        })
      );
    }
  }

  return { datos, conteos, totalRegistros };
}

export async function exportarRespaldoJson(
  secciones: SeccionRespaldoId[],
  nombreEmpresa: string,
  onProgreso?: (pct: number, mensaje: string) => void
): Promise<{ hash: string; totalRegistros: number; nombreArchivo: string }> {
  const { datos, conteos, totalRegistros } = await recolectarDatosRespaldo(
    secciones,
    onProgreso
  );

  onProgreso?.(90, "Calculando huella criptográfica SHA-256…");
  const sha256 = await calcularSha256Datos(datos);
  const alcance =
    secciones.length >= SECCIONES_RESPALDO.length - 1 ? "completo" : "parcial";

  const paquete: PaqueteRespaldoJson = {
    meta: {
      formato: "ARCA_BACKUP_V1",
      empresa: nombreEmpresa,
      version_esquema: "1.2",
      generado_en: new Date().toISOString(),
      alcance,
      secciones,
      conteos,
      total_registros: totalRegistros,
      sha256,
    },
    datos,
  };

  const jsonTexto = JSON.stringify(paquete, null, 2);
  const blob = new Blob([jsonTexto], { type: "application/json;charset=utf-8" });
  const fecha = new Date().toISOString().slice(0, 10);
  const slug = nombreEmpresa.replace(/[^a-zA-Z0-9_-]/g, "_");
  const sufijo = alcance === "completo" ? "Respaldo_Integral" : "Respaldo_Parcial";
  const nombreArchivo = `${slug}_${sufijo}_${fecha}.json`;

  descargarBlob(blob, nombreArchivo);
  onProgreso?.(98, "Registrando respaldo en Auditoría Inalterable…");

  await registrarEventoRespaldoAction({
    accion: "exportar_respaldo",
    formato: "json",
    secciones: alcance === "completo" ? ["todo", ...secciones] : secciones,
    totalRegistros,
    hashSha256: sha256,
  });

  onProgreso?.(100, "Respaldo JSON descargado y verificado.");
  return { hash: sha256, totalRegistros, nombreArchivo };
}

export async function exportarRespaldoExcel(
  secciones: SeccionRespaldoId[],
  nombreEmpresa: string,
  onProgreso?: (pct: number, mensaje: string) => void
): Promise<{ hash: string; totalRegistros: number; nombreArchivo: string }> {
  const { datos, conteos, totalRegistros } = await recolectarDatosRespaldo(
    secciones,
    onProgreso
  );

  onProgreso?.(90, "Generando libro Excel multi-hoja…");
  const sha256 = await calcularSha256Datos(datos);
  const alcance =
    secciones.length >= SECCIONES_RESPALDO.length - 1 ? "completo" : "parcial";

  const wb = XLSX.utils.book_new();

  const resumenRows = [
    { Campo: "Empresa", Valor: nombreEmpresa },
    { Campo: "Generado en", Valor: new Date().toLocaleString("es-VE") },
    { Campo: "Alcance", Valor: alcance === "completo" ? "Sistema Completo" : "Por secciones" },
    { Campo: "Total registros", Valor: totalRegistros },
    { Campo: "Huella SHA-256", Valor: sha256 },
    { Campo: "", Valor: "" },
    ...Object.entries(conteos).map(([tabla, count]) => ({
      Campo: `Tabla: ${tabla}`,
      Valor: count,
    })),
  ];
  const wsResumen = XLSX.utils.json_to_sheet(resumenRows);
  wsResumen["!cols"] = [{ wch: 30 }, { wch: 70 }];
  XLSX.utils.book_append_sheet(wb, wsResumen, "Resumen_Integridad");

  for (const [tabla, filas] of Object.entries(datos)) {
    const hojaNombre = tabla.slice(0, 31);
    const limpias = sanitizarParaExcel(filas as Record<string, unknown>[]);
    const ws =
      limpias.length > 0
        ? XLSX.utils.json_to_sheet(limpias)
        : XLSX.utils.aoa_to_sheet([["Sin registros en esta tabla"]]);
    XLSX.utils.book_append_sheet(wb, ws, hojaNombre);
  }

  const out = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  const blob = new Blob([out], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const fecha = new Date().toISOString().slice(0, 10);
  const slug = nombreEmpresa.replace(/[^a-zA-Z0-9_-]/g, "_");
  const nombreArchivo = `${slug}_Respaldo_${fecha}.xlsx`;

  descargarBlob(blob, nombreArchivo);
  onProgreso?.(98, "Registrando exportación Excel en Auditoría…");

  await registrarEventoRespaldoAction({
    accion: "exportar_respaldo",
    formato: "xlsx",
    secciones: alcance === "completo" ? ["todo", ...secciones] : secciones,
    totalRegistros,
    hashSha256: sha256,
  });

  onProgreso?.(100, "Libro Excel de respaldo descargado.");
  return { hash: sha256, totalRegistros, nombreArchivo };
}

export async function descargarFotosCatalogoZip(
  nombreEmpresa: string,
  onProgreso?: (pct: number, mensaje: string) => void
): Promise<{ totalFotos: number; omitidas: number; nombreArchivo: string }> {
  onProgreso?.(5, "Consultando catálogo de artículos con fotografía…");
  const articulos = await descargarTablaPaginada("articulos", "codigo_base");
  const conFoto = articulos.filter(
    (a) => typeof a.imagen_url === "string" && a.imagen_url.trim() !== ""
  );

  if (conFoto.length === 0) {
    throw new Error("No hay artículos con fotografía cargada para empaquetar.");
  }

  const entradas: ArchivoZipEntrada[] = [];
  const manifest: { codigo: string; url: string; archivo: string; estado: string }[] = [];
  let omitidas = 0;

  const loteSize = 5;
  for (let i = 0; i < conFoto.length; i += loteSize) {
    const lote = conFoto.slice(i, i + loteSize);
    await Promise.all(
      lote.map(async (art) => {
        const codigo = String(art.codigo_base || art.id || "SIN_CODIGO")
          .trim()
          .replace(/[^a-zA-Z0-9_-]/g, "_");
        const url = String(art.imagen_url).trim();
        try {
          const resp = await fetch(url);
          if (!resp.ok) {
            omitidas++;
            manifest.push({ codigo, url, archivo: "", estado: `HTTP ${resp.status}` });
            return;
          }
          const ctype = resp.headers.get("content-type") || "";
          const ext = ctype.includes("png")
            ? "png"
            : ctype.includes("webp")
            ? "webp"
            : "jpg";
          const buf = new Uint8Array(await resp.arrayBuffer());
          const nombre = `${codigo}.${ext}`;
          entradas.push({ nombre, datos: buf });
          manifest.push({ codigo, url, archivo: nombre, estado: "ok" });
        } catch {
          omitidas++;
          manifest.push({ codigo, url, archivo: "", estado: "error_red_cors" });
        }
      })
    );
    const pct = Math.min(92, Math.round(((i + lote.length) / conFoto.length) * 85) + 8);
    onProgreso?.(pct, `Descargando fotos (${Math.min(i + lote.length, conFoto.length)}/${conFoto.length})…`);
  }

  entradas.push({
    nombre: "manifest_fotos.json",
    datos: new TextEncoder().encode(JSON.stringify(manifest, null, 2)),
  });

  onProgreso?.(95, "Empaquetando archivo .zip…");
  const zipBlob = construirZipBlob(entradas);
  const fecha = new Date().toISOString().slice(0, 10);
  const slug = nombreEmpresa.replace(/[^a-zA-Z0-9_-]/g, "_");
  const nombreArchivo = `${slug}_Fotos_Catalogo_${fecha}.zip`;
  descargarBlob(zipBlob, nombreArchivo);

  const descargadas = conFoto.length - omitidas;
  await registrarEventoRespaldoAction({
    accion: "exportar_fotos_zip",
    formato: "zip",
    secciones: ["inventario_fotos"],
    totalRegistros: descargadas,
  });

  onProgreso?.(100, `ZIP listo con ${descargadas} foto(s).`);
  return { totalFotos: descargadas, omitidas, nombreArchivo };
}

function intentarParsearJsonCelda(val: unknown): unknown {
  if (typeof val !== "string") return val;
  const s = val.trim();
  if ((s.startsWith("[") && s.endsWith("]")) || (s.startsWith("{") && s.endsWith("}"))) {
    try {
      return JSON.parse(s);
    } catch {
      return val;
    }
  }
  return val;
}

export async function analizarArchivoRespaldo(
  archivo: File
): Promise<DiagnosticoRespaldo> {
  const nombre = archivo.name.toLowerCase();

  if (nombre.endsWith(".json")) {
    const texto = await archivo.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(texto);
    } catch {
      return {
        nombreArchivo: archivo.name,
        formatoArchivo: "json",
        esValido: false,
        error: "El archivo no es un JSON válido.",
        empresaOrigen: "",
        generadoEn: "",
        integridadVerificada: false,
        hashEsperado: null,
        hashCalculado: null,
        hashModificado: false,
        conteos: {},
        totalRegistros: 0,
        datos: {},
      };
    }

    const pkg = parsed as Partial<PaqueteRespaldoJson>;
    if (
      !pkg ||
      pkg.meta?.formato !== "ARCA_BACKUP_V1" ||
      !pkg.datos ||
      typeof pkg.datos !== "object"
    ) {
      return {
        nombreArchivo: archivo.name,
        formatoArchivo: "json",
        esValido: false,
        error:
          "Este archivo JSON no corresponde a un paquete de respaldo válido (ARCA_BACKUP_V1).",
        empresaOrigen: "",
        generadoEn: "",
        integridadVerificada: false,
        hashEsperado: null,
        hashCalculado: null,
        hashModificado: false,
        conteos: {},
        totalRegistros: 0,
        datos: {},
      };
    }

    const datosFiltrados: Record<string, unknown[]> = {};
    const conteos: Record<string, number> = {};
    let totalRegistros = 0;

    for (const tabla of TABLAS_RESTAURACION_ORDEN) {
      const lista = pkg.datos[tabla];
      if (Array.isArray(lista) && lista.length > 0) {
        datosFiltrados[tabla] = lista;
        conteos[tabla] = lista.length;
        totalRegistros += lista.length;
      }
    }

    const hashEsperado = pkg.meta.sha256 || null;
    const hashCalculado = await calcularSha256Datos(pkg.datos);
    const integridadOk = Boolean(hashEsperado && hashCalculado === hashEsperado);

    return {
      nombreArchivo: archivo.name,
      formatoArchivo: "json",
      esValido: totalRegistros > 0,
      error:
        totalRegistros === 0
          ? "El paquete no contiene tablas restaurables."
          : undefined,
      empresaOrigen: pkg.meta.empresa || "Desconocida",
      generadoEn: pkg.meta.generado_en || "",
      integridadVerificada: integridadOk,
      hashEsperado,
      hashCalculado,
      hashModificado: Boolean(hashEsperado && !integridadOk),
      conteos,
      totalRegistros,
      datos: datosFiltrados,
    };
  }

  if (nombre.endsWith(".xlsx") || nombre.endsWith(".xls")) {
    const buffer = await archivo.arrayBuffer();
    const wb = XLSX.read(buffer, { type: "array" });
    const datos: Record<string, unknown[]> = {};
    const conteos: Record<string, number> = {};
    let totalRegistros = 0;
    let empresaOrigen = "Libro Excel";

    const wsResumen = wb.Sheets["Resumen_Integridad"];
    if (wsResumen) {
      const rows = XLSX.utils.sheet_to_json<{ Campo?: string; Valor?: unknown }>(
        wsResumen
      );
      const empRow = rows.find((r) => r.Campo === "Empresa");
      if (empRow?.Valor) empresaOrigen = String(empRow.Valor);
    }

    for (const tabla of TABLAS_RESTAURACION_ORDEN) {
      const sheetName = wb.SheetNames.find(
        (n) => n.toLowerCase() === tabla.slice(0, 31).toLowerCase()
      );
      if (!sheetName) continue;
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
        wb.Sheets[sheetName],
        { defval: "" }
      );
      const validas = rows
        .filter((r) => !("Sin registros en esta tabla" in r))
        .map((r) => {
          const out: Record<string, unknown> = { ...r };
          if ("negativos_fiscales" in out) {
            out.negativos_fiscales = intentarParsearJsonCelda(
              out.negativos_fiscales
            );
          }
          if ("resumen" in out) {
            out.resumen = intentarParsearJsonCelda(out.resumen);
          }
          return out;
        });

      if (validas.length > 0) {
        datos[tabla] = validas;
        conteos[tabla] = validas.length;
        totalRegistros += validas.length;
      }
    }

    return {
      nombreArchivo: archivo.name,
      formatoArchivo: "xlsx",
      esValido: totalRegistros > 0,
      error:
        totalRegistros === 0
          ? "No se encontraron hojas con el nombre de las tablas del sistema (articulos, clientes, movimientos, etc.)."
          : undefined,
      empresaOrigen,
      generadoEn: "",
      integridadVerificada: false,
      hashEsperado: null,
      hashCalculado: null,
      hashModificado: false,
      conteos,
      totalRegistros,
      datos,
    };
  }

  return {
    nombreArchivo: archivo.name,
    formatoArchivo: "json",
    esValido: false,
    error: "Formato no compatible. Sube un respaldo .json o .xlsx.",
    empresaOrigen: "",
    generadoEn: "",
    integridadVerificada: false,
    hashEsperado: null,
    hashCalculado: null,
    hashModificado: false,
    conteos: {},
    totalRegistros: 0,
    datos: {},
  };
}
