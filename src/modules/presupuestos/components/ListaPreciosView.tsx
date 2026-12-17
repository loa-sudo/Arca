"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  FileText,
  Upload,
  Download,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Search,
  Save,
  DollarSign,
} from "lucide-react";
import {
  descargarPlantillaPreciosExcel,
  extraerFilasPrecios,
  inspeccionarHojaMatriz,
  leerLibroPrecios,
  type HojaPreciosInspeccion,
} from "../parser-precios";
import type { ResultadoPreciosPdfProfit } from "../parser-precios-pdf";
import {
  actualizarIvaArticuloAction,
  actualizarPrecioIndividualAction,
  actualizarPreciosLoteAction,
} from "../actions";

interface ArticuloPrecioRow {
  id: string;
  codigo_base: string;
  descripcion: string;
  precio_ref: number;
  aplica_iva: boolean;
}

interface ListaPreciosViewProps {
  articulosIniciales: ArticuloPrecioRow[];
  tasaBcvActual: number;
  fechaListaActual: string;
}

export function ListaPreciosView({
  articulosIniciales,
  tasaBcvActual,
  fechaListaActual,
}: ListaPreciosViewProps) {
  const router = useRouter();

  // Estado común de carga de archivo (PDF Profit o Excel/CSV)
  const [nombreArchivo, setNombreArchivo] = useState("");
  const [leyendoArchivo, setLeyendoArchivo] = useState(false);

  // Estado PDF Profit
  const [pdfResultado, setPdfResultado] =
    useState<ResultadoPreciosPdfProfit | null>(null);

  // Estado del importador Excel/CSV alternativo
  const [hojas, setHojas] = useState<HojaPreciosInspeccion[]>([]);
  const [indiceHoja, setIndiceHoja] = useState(0);
  const [filaEncabezado, setFilaEncabezado] = useState(0);
  const [colCodigo, setColCodigo] = useState(0);
  const [colPrecio, setColPrecio] = useState(1);
  const [colDescripcion, setColDescripcion] = useState(-1);
  const [ignorarCeros, setIgnorarCeros] = useState(true);
  const [crearFaltantes, setCrearFaltantes] = useState(false);
  const [factor, setFactor] = useState("1");

  const [subiendo, setSubiendo] = useState(false);
  const [progreso, setProgreso] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [resultadoLote, setResultadoLote] = useState<{
    actualizados: number;
    creados: number;
    no_encontrados: number;
    muestra_no_encontrados: string[];
    tasaGuardada?: number;
  } | null>(null);

  // Tasa BCV visible actual
  const [tasaActual, setTasaActual] = useState(tasaBcvActual);
  const [fechaActual, setFechaActual] = useState(fechaListaActual);

  // Estado de edición rápida en línea
  const [articulos, setArticulos] =
    useState<ArticuloPrecioRow[]>(articulosIniciales);
  const [filtroTexto, setFiltroTexto] = useState("");
  const [filtroPrecio, setFiltroPrecio] = useState<
    "todos" | "sin_precio" | "con_precio" | "con_iva"
  >("todos");
  const [editados, setEditados] = useState<Record<string, string>>({});
  const [guardandoId, setGuardandoId] = useState<string | null>(null);
  const [cambiandoIvaId, setCambiandoIvaId] = useState<string | null>(null);
  const [avisoInline, setAvisoInline] = useState<string | null>(null);

  const hojaActual = hojas[indiceHoja] ?? null;

  const columnasActuales = useMemo(() => {
    if (!hojaActual) return [];
    const inspeccion = inspeccionarHojaMatriz(
      hojaActual.nombre,
      hojaActual.matriz.slice(filaEncabezado)
    );
    return inspeccion.columnas;
  }, [hojaActual, filaEncabezado]);

  const extraccionExcel = useMemo(() => {
    if (!hojaActual) return null;
    return extraerFilasPrecios({
      matriz: hojaActual.matriz,
      filaEncabezado,
      colCodigo,
      colPrecio,
      colDescripcion,
      ignorarCeros,
      factorMultiplicador: Number(factor) || 1,
    });
  }, [
    hojaActual,
    filaEncabezado,
    colCodigo,
    colPrecio,
    colDescripcion,
    ignorarCeros,
    factor,
  ]);

  function seleccionarHoja(idx: number, listaHojas = hojas) {
    const h = listaHojas[idx];
    if (!h) return;
    setIndiceHoja(idx);
    setFilaEncabezado(h.filaEncabezado);
    setColCodigo(h.colCodigoSugerida);
    setColPrecio(h.colPrecioSugerida);
    setColDescripcion(h.colDescripcionSugerida);
  }

  async function manejarArchivo(archivo: File | null) {
    if (!archivo) return;
    setError(null);
    setResultadoLote(null);
    setNombreArchivo(archivo.name);
    setPdfResultado(null);
    setHojas([]);
    setLeyendoArchivo(true);

    try {
      if (archivo.name.toLowerCase().endsWith(".pdf")) {
        const fd = new FormData();
        fd.append("archivo", archivo);
        const resp = await fetch("/api/presupuestos/parse-precios-pdf", {
          method: "POST",
          body: fd,
        });
        const data = (await resp.json()) as ResultadoPreciosPdfProfit & {
          error?: string;
        };
        if (!resp.ok || data.error) {
          throw new Error(data.error || "No se pudo leer el PDF de precios.");
        }
        setPdfResultado(data);
      } else {
        const buffer = await archivo.arrayBuffer();
        const leidas = leerLibroPrecios(buffer);
        setHojas(leidas);
        seleccionarHoja(0, leidas);
      }
    } catch (err) {
      setHojas([]);
      setPdfResultado(null);
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo leer el archivo de precios."
      );
    } finally {
      setLeyendoArchivo(false);
    }
  }

  async function ejecutarCargaLotes(
    items: { codigo_base: string; descripcion: string; precio_ref: number }[],
    tasaBcv?: number,
    fechaLista?: string
  ) {
    if (items.length === 0) return;
    setSubiendo(true);
    setError(null);
    setResultadoLote(null);
    setProgreso(0);

    const acum = {
      actualizados: 0,
      creados: 0,
      no_encontrados: 0,
      muestra_no_encontrados: [] as string[],
      tasaGuardada: tasaBcv && tasaBcv > 0 ? tasaBcv : undefined,
    };

    const tamLote = 150;
    try {
      for (let i = 0; i < items.length; i += tamLote) {
        const lote = items.slice(i, i + tamLote);
        const esPrimerLote = i === 0;
        const res = await actualizarPreciosLoteAction({
          items: lote,
          crear_faltantes: crearFaltantes,
          ...(esPrimerLote && tasaBcv && tasaBcv > 0
            ? { tasa_bcv: tasaBcv, fecha_lista_precios: fechaLista }
            : {}),
        });

        if (res.error) {
          setError(res.error);
          return;
        }

        if (res.resultado) {
          acum.actualizados += res.resultado.actualizados;
          acum.creados += res.resultado.creados;
          acum.no_encontrados += res.resultado.no_encontrados;
          for (const c of res.resultado.muestra_no_encontrados ?? []) {
            if (acum.muestra_no_encontrados.length < 25) {
              acum.muestra_no_encontrados.push(c);
            }
          }
        }
        setProgreso(
          Math.min(100, Math.round(((i + lote.length) / items.length) * 100))
        );
      }

      const mapaNuevos = new Map(
        items.map((f) => [f.codigo_base, f.precio_ref])
      );
      setArticulos((prev) =>
        prev.map((a) =>
          mapaNuevos.has(a.codigo_base)
            ? { ...a, precio_ref: mapaNuevos.get(a.codigo_base)! }
            : a
        )
      );

      if (tasaBcv && tasaBcv > 0) {
        setTasaActual(tasaBcv);
        if (fechaLista) setFechaActual(fechaLista);
      }

      setResultadoLote(acum);
      router.refresh();
    } finally {
      setSubiendo(false);
    }
  }

  async function guardarPrecioInline(art: ArticuloPrecioRow) {
    const raw = editados[art.id];
    const valor = Number(raw ?? art.precio_ref);
    if (!Number.isFinite(valor) || valor < 0) return;

    setGuardandoId(art.id);
    setAvisoInline(null);
    const res = await actualizarPrecioIndividualAction(art.id, valor);
    setGuardandoId(null);

    if (res.error) {
      setError(res.error);
      return;
    }

    setArticulos((prev) =>
      prev.map((a) => (a.id === art.id ? { ...a, precio_ref: valor } : a))
    );
    setEditados((prev) => {
      const next = { ...prev };
      delete next[art.id];
      return next;
    });
    setAvisoInline(
      `Precio de ${art.codigo_base} actualizado a $${valor.toFixed(2)}.`
    );
  }

  async function alternarIvaArticulo(art: ArticuloPrecioRow) {
    const nuevo = !art.aplica_iva;
    setCambiandoIvaId(art.id);
    setAvisoInline(null);
    setError(null);
    const res = await actualizarIvaArticuloAction(art.id, nuevo);
    setCambiandoIvaId(null);

    if (res.error) {
      setError(res.error);
      return;
    }

    setArticulos((prev) =>
      prev.map((a) => (a.id === art.id ? { ...a, aplica_iva: nuevo } : a))
    );
    setAvisoInline(
      `${art.codigo_base} marcado como ${nuevo ? "Gravado (IVA 16%)" : "Exento (E)"}.`
    );
  }

  const conPrecioCount = articulos.filter((a) => Number(a.precio_ref) > 0).length;
  const sinPrecioCount = articulos.length - conPrecioCount;
  const conIvaCount = articulos.filter((a) => a.aplica_iva).length;

  const articulosFiltrados = useMemo(() => {
    const q = filtroTexto.trim().toLowerCase();
    return articulos.filter((a) => {
      if (filtroPrecio === "sin_precio" && Number(a.precio_ref) > 0) return false;
      if (filtroPrecio === "con_precio" && Number(a.precio_ref) <= 0) return false;
      if (filtroPrecio === "con_iva" && !a.aplica_iva) return false;
      if (!q) return true;
      return (
        a.codigo_base.toLowerCase().includes(q) ||
        a.descripcion.toLowerCase().includes(q)
      );
    });
  }, [articulos, filtroTexto, filtroPrecio]);

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/presupuestos"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 hover:text-[#E00010]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Volver a Presupuestos</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {tasaActual > 0 && (
            <span className="px-3 py-1.5 rounded-xl bg-zinc-900 text-white text-xs font-bold tabular-nums">
              Tasa BCV: Bs. {tasaActual.toFixed(2)}
              {fechaActual ? ` · ${fechaActual}` : ""}
            </span>
          )}
          <button
            type="button"
            onClick={descargarPlantillaPreciosExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-zinc-200 hover:border-[#E00010] text-xs font-semibold text-zinc-700 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#E00010]" />
            <span>Plantilla Excel (opcional)</span>
          </button>
        </div>
      </div>

      <div>
        <h1 className="text-lg sm:text-xl font-bold text-zinc-900">
          Lista de Precios (PDF de Profit Plus / Excel)
        </h1>
        <p className="text-xs sm:text-sm text-zinc-500 mt-0.5">
          Sube el PDF <strong>LISTADO DE PRECIOS</strong> exportado desde Profit
          Plus (actualiza precios en USD y la <strong>Tasa BCV</strong> de forma
          automática), o carga un archivo Excel/CSV. También puedes marcar qué
          artículos llevan <strong>IVA 16%</strong>.
        </p>
      </div>

      {/* KPI rápidos de cobertura */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-zinc-200 rounded-2xl p-3.5">
          <p className="text-[11px] text-zinc-500">Artículos activos</p>
          <p className="text-xl font-bold text-zinc-900 mt-0.5 tabular-nums">
            {articulos.length}
          </p>
        </div>
        <div className="bg-white border border-emerald-200 rounded-2xl p-3.5">
          <p className="text-[11px] text-emerald-700">Con precio asignado</p>
          <p className="text-xl font-bold text-emerald-700 mt-0.5 tabular-nums">
            {conPrecioCount}
          </p>
        </div>
        <div className="bg-white border border-amber-200 rounded-2xl p-3.5">
          <p className="text-[11px] text-amber-700">Sin precio ($0)</p>
          <p className="text-xl font-bold text-amber-700 mt-0.5 tabular-nums">
            {sinPrecioCount}
          </p>
        </div>
        <div className="bg-white border border-red-200 rounded-2xl p-3.5">
          <p className="text-[11px] text-red-700">Gravados IVA (16%)</p>
          <p className="text-xl font-bold text-red-700 mt-0.5 tabular-nums">
            {conIvaCount}
          </p>
        </div>
      </div>

      {/* Bloque 1: Carga de PDF Profit o Excel/CSV */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-4">
        <label className="block border-2 border-dashed border-zinc-300 hover:border-[#E00010] rounded-2xl p-6 text-center cursor-pointer transition bg-zinc-50/60">
          {leyendoArchivo ? (
            <Loader2 className="w-8 h-8 text-[#E00010] mx-auto mb-2 animate-spin" />
          ) : (
            <FileText className="w-8 h-8 text-[#E00010] mx-auto mb-2" />
          )}
          <p className="text-sm font-semibold text-zinc-900">
            {leyendoArchivo
              ? "Procesando archivo…"
              : nombreArchivo ||
                "Haz clic para subir el PDF «LISTADO DE PRECIOS» de Profit Plus"}
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            Recomendado: <strong>.pdf</strong> directo de Profit Plus (extrae
            Tasa BCV + precios Bs./USD y agrupa variantes -F). También acepta{" "}
            <code>.xlsx</code>, <code>.xls</code> y <code>.csv</code>.
          </p>
          <input
            type="file"
            accept=".pdf,.xlsx,.xls,.csv"
            onChange={(e) => void manejarArchivo(e.target.files?.[0] ?? null)}
            className="hidden"
          />
        </label>

        {/* Controles PDF Profit */}
        {pdfResultado && (
          <div className="space-y-3 pt-1">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
                <p className="text-[11px] text-zinc-500">Tasa BCV detectada</p>
                <p className="text-sm font-extrabold text-zinc-900 tabular-nums">
                  {pdfResultado.tasaBcv > 0
                    ? `Bs. ${pdfResultado.tasaBcv.toFixed(2)}`
                    : "No detectada"}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
                <p className="text-[11px] text-zinc-500">Fecha listado</p>
                <p className="text-sm font-bold text-zinc-900">
                  {pdfResultado.fechaPdf || "—"}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
                <p className="text-[11px] text-zinc-500">Artículos únicos</p>
                <p className="text-sm font-extrabold text-emerald-700 tabular-nums">
                  {pdfResultado.filas.length}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
                <p className="text-[11px] text-zinc-500">
                  Variantes -F agrupadas
                </p>
                <p className="text-sm font-bold text-zinc-700 tabular-nums">
                  {pdfResultado.duplicadosAgrupados}
                </p>
              </div>
            </div>

            {pdfResultado.advertencias.map((adv, idx) => (
              <div
                key={idx}
                className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{adv}</span>
              </div>
            ))}

            <label className="inline-flex items-center gap-2 text-xs text-zinc-700 bg-zinc-50 border border-zinc-200 rounded-xl px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={crearFaltantes}
                onChange={(e) => setCrearFaltantes(e.target.checked)}
                className="accent-[#E00010]"
              />
              <span>Crear artículo en el catálogo si algún código del PDF no existe</span>
            </label>
          </div>
        )}

        {/* Controles Excel / CSV */}
        {hojaActual && (
          <div className="space-y-4 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {hojas.length > 1 && (
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                    Hoja del archivo
                  </label>
                  <select
                    value={indiceHoja}
                    onChange={(e) => seleccionarHoja(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs font-medium bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010]"
                  >
                    {hojas.map((h, idx) => (
                      <option key={h.nombre} value={idx}>
                        {h.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                  Columna de Código *
                </label>
                <select
                  value={colCodigo}
                  onChange={(e) => setColCodigo(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-semibold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010]"
                >
                  {columnasActuales.map((c) => (
                    <option key={c.indice} value={c.indice}>
                      [{c.letra}] {c.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                  Columna de Precio *
                </label>
                <select
                  value={colPrecio}
                  onChange={(e) => setColPrecio(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-semibold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010]"
                >
                  {columnasActuales.map((c) => (
                    <option key={c.indice} value={c.indice}>
                      [{c.letra}] {c.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                  Fila de encabezados
                </label>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, Math.min(30, hojaActual.matriz.length))}
                  value={filaEncabezado + 1}
                  onChange={(e) =>
                    setFilaEncabezado(
                      Math.max(0, (Number(e.target.value) || 1) - 1)
                    )
                  }
                  className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
              <label className="flex items-center gap-2 text-xs text-zinc-700 bg-zinc-50 border border-zinc-200 rounded-xl px-3 py-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ignorarCeros}
                  onChange={(e) => setIgnorarCeros(e.target.checked)}
                  className="accent-[#E00010]"
                />
                <span>Ignorar filas vacías o con precio 0</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-zinc-700 bg-zinc-50 border border-zinc-200 rounded-xl px-3 py-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={crearFaltantes}
                  onChange={(e) => setCrearFaltantes(e.target.checked)}
                  className="accent-[#E00010]"
                />
                <span>Crear artículo si el código no existe</span>
              </label>

              <div className="flex items-center gap-2 bg-zinc-50 border border-zinc-200 rounded-xl px-3 py-1.5">
                <span className="text-[11px] font-semibold text-zinc-600 whitespace-nowrap">
                  Factor (opcional):
                </span>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={factor}
                  onChange={(e) => setFactor(e.target.value)}
                  title="Usa 1 para dejar el precio exacto; ej. 1.16 para sumar 16%"
                  className="w-full px-2 py-1 text-xs font-bold bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E00010]"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {resultadoLote && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold text-emerald-900">
                  Lista de precios aplicada correctamente
                </p>
                <p className="text-xs text-emerald-800 mt-0.5">
                  Precios actualizados:{" "}
                  <strong>{resultadoLote.actualizados}</strong>
                  {resultadoLote.tasaGuardada
                    ? ` · Tasa BCV guardada: Bs. ${resultadoLote.tasaGuardada.toFixed(2)}`
                    : ""}
                  {resultadoLote.creados > 0
                    ? ` · Artículos nuevos creados: ${resultadoLote.creados}`
                    : ""}
                  {resultadoLote.no_encontrados > 0
                    ? ` · Códigos no presentes en catálogo: ${resultadoLote.no_encontrados}`
                    : ""}
                </p>
                {resultadoLote.muestra_no_encontrados.length > 0 && (
                  <p className="text-[11px] text-emerald-800/80 mt-1">
                    Ejemplos no encontrados:{" "}
                    <span className="font-mono">
                      {resultadoLote.muestra_no_encontrados
                        .slice(0, 12)
                        .join(", ")}
                    </span>
                  </p>
                )}
              </div>
            </div>
            <Link
              href="/presupuestos"
              className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shrink-0"
            >
              Ir a Presupuestos
            </Link>
          </div>
        </div>
      )}

      {/* Vista previa PDF Profit */}
      {pdfResultado && pdfResultado.filas.length > 0 && (
        <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-zinc-900">
                Vista previa PDF Profit: {pdfResultado.filas.length} artículos
                listos
              </p>
              <p className="text-xs text-zinc-500">
                Se priorizó el código fiscal sobre los sufijos <code>-F</code> y
                se guardará la Tasa BCV automáticamente.
              </p>
            </div>

            <button
              type="button"
              disabled={subiendo}
              onClick={() =>
                void ejecutarCargaLotes(
                  pdfResultado.filas.map((f) => ({
                    codigo_base: f.codigo_base,
                    descripcion: f.descripcion,
                    precio_ref: f.precio_ref,
                  })),
                  pdfResultado.tasaBcv,
                  pdfResultado.fechaPdf
                )
              }
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#E00010] hover:bg-[#B8000D] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer shrink-0"
            >
              {subiendo ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Actualizando ({progreso}%)…</span>
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  <span>
                    Aplicar {pdfResultado.filas.length} precios
                    {pdfResultado.tasaBcv > 0 ? " + Tasa BCV" : ""}
                  </span>
                </>
              )}
            </button>
          </div>

          {subiendo && (
            <div className="h-1.5 bg-zinc-100 w-full">
              <div
                className="h-full bg-[#E00010] transition-all duration-200"
                style={{ width: `${progreso}%` }}
              />
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-zinc-900 text-white text-[11px]">
                  <th className="py-2 px-3 w-36">Código base</th>
                  <th className="py-2 px-3">Descripción</th>
                  <th className="py-2 px-3 w-32 text-right">Precio Bs.</th>
                  <th className="py-2 px-3 w-32 text-right">Precio USD ($)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {pdfResultado.filas.slice(0, 20).map((f) => (
                  <tr key={f.codigo_base}>
                    <td className="py-2 px-3 font-mono font-bold text-zinc-900">
                      {f.codigo_base}
                    </td>
                    <td className="py-2 px-3 text-zinc-600">{f.descripcion}</td>
                    <td className="py-2 px-3 text-right text-zinc-600 tabular-nums">
                      Bs. {f.precio_bs.toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                    <td className="py-2 px-3 text-right font-bold text-emerald-700 tabular-nums">
                      ${f.precio_ref.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pdfResultado.filas.length > 20 && (
            <p className="text-[11px] text-zinc-500 px-4 py-2 bg-zinc-50 border-t border-zinc-100">
              Mostrando los primeros 20 de {pdfResultado.filas.length} precios
              extraídos del PDF.
            </p>
          )}
        </div>
      )}

      {/* Vista previa Excel / CSV */}
      {extraccionExcel && (
        <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-zinc-900">
                Vista previa Excel: {extraccionExcel.filas.length} precios
                listos para cargar
              </p>
              <p className="text-xs text-zinc-500">
                {extraccionExcel.omitidasCero > 0
                  ? `${extraccionExcel.omitidasCero} filas omitidas por precio vacío o $0.`
                  : "Revisa los primeros registros para confirmar las columnas."}
              </p>
            </div>

            <button
              type="button"
              disabled={subiendo || extraccionExcel.filas.length === 0}
              onClick={() => void ejecutarCargaLotes(extraccionExcel.filas)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#E00010] hover:bg-[#B8000D] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer shrink-0"
            >
              {subiendo ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Actualizando ({progreso}%)…</span>
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  <span>Aplicar {extraccionExcel.filas.length} precios</span>
                </>
              )}
            </button>
          </div>

          {subiendo && (
            <div className="h-1.5 bg-zinc-100 w-full">
              <div
                className="h-full bg-[#E00010] transition-all duration-200"
                style={{ width: `${progreso}%` }}
              />
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-zinc-900 text-white text-[11px]">
                  <th className="py-2 px-3 w-36">Código</th>
                  <th className="py-2 px-3">Descripción (archivo)</th>
                  <th className="py-2 px-3 w-32 text-right">Precio nuevo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {extraccionExcel.filas.slice(0, 15).map((f) => (
                  <tr key={f.codigo_base}>
                    <td className="py-2 px-3 font-mono font-bold text-zinc-900">
                      {f.codigo_base}
                    </td>
                    <td className="py-2 px-3 text-zinc-600">
                      {f.descripcion || "—"}
                    </td>
                    <td className="py-2 px-3 text-right font-bold text-emerald-700 tabular-nums">
                      ${f.precio_ref.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {extraccionExcel.filas.length > 15 && (
            <p className="text-[11px] text-zinc-500 px-4 py-2 bg-zinc-50 border-t border-zinc-100">
              Mostrando los primeros 15 de {extraccionExcel.filas.length}{" "}
              precios detectados.
            </p>
          )}
        </div>
      )}

      {/* Bloque 2: Tabla rápida de precios + marca IVA 16% */}
      <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-zinc-200 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-zinc-900 flex items-center gap-1.5">
              <DollarSign className="w-4 h-4 text-[#E00010]" />
              <span>Precios e IVA (16%) por artículo del catálogo</span>
            </h2>
            {avisoInline && (
              <span className="text-xs font-semibold text-emerald-700">
                {avisoInline}
              </span>
            )}
          </div>

          <div className="flex flex-col lg:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={filtroTexto}
                onChange={(e) => setFiltroTexto(e.target.value)}
                placeholder="Filtrar por código o descripción…"
                className="w-full pl-9 pr-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ["todos", "Todos"],
                  ["con_iva", `IVA 16% (${conIvaCount})`],
                  ["sin_precio", `Sin precio (${sinPrecioCount})`],
                  ["con_precio", `Con precio (${conPrecioCount})`],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFiltroPrecio(id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                    filtroPrecio === id
                      ? "bg-zinc-900 text-white border-zinc-900"
                      : "bg-white text-zinc-700 border-zinc-200 hover:border-zinc-400"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-zinc-100 text-zinc-600 text-[11px] uppercase">
                <th className="py-2 px-3 w-32">Código</th>
                <th className="py-2 px-3">Descripción</th>
                <th className="py-2 px-3 w-32 text-center">Régimen IVA</th>
                <th className="py-2 px-3 w-36 text-right">Precio USD ($)</th>
                <th className="py-2 px-3 w-24 text-right">Guardar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {articulosFiltrados.slice(0, 80).map((art) => {
                const modificado =
                  editados[art.id] !== undefined &&
                  Number(editados[art.id]) !== Number(art.precio_ref);
                return (
                  <tr key={art.id} className="hover:bg-zinc-50">
                    <td className="py-2 px-3 font-mono font-bold text-zinc-900">
                      {art.codigo_base}
                    </td>
                    <td className="py-2 px-3 text-zinc-700">
                      {art.descripcion}
                    </td>
                    <td className="py-1.5 px-3 text-center">
                      <button
                        type="button"
                        disabled={cambiandoIvaId === art.id}
                        onClick={() => void alternarIvaArticulo(art)}
                        title="Haz clic para cambiar entre Exento (E) y Gravado IVA 16%"
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                          art.aplica_iva
                            ? "bg-red-50 text-[#E00010] border-red-200 hover:bg-red-100"
                            : "bg-zinc-100 text-zinc-600 border-zinc-200 hover:bg-zinc-200"
                        }`}
                      >
                        {cambiandoIvaId === art.id
                          ? "…"
                          : art.aplica_iva
                          ? "IVA 16%"
                          : "Exento (E)"}
                      </button>
                    </td>
                    <td className="py-1.5 px-3 text-right">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={editados[art.id] ?? String(art.precio_ref ?? 0)}
                        onChange={(e) =>
                          setEditados((prev) => ({
                            ...prev,
                            [art.id]: e.target.value,
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            void guardarPrecioInline(art);
                          }
                        }}
                        className="w-28 px-2 py-1 text-right text-xs font-bold bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E00010] focus:bg-white tabular-nums"
                      />
                    </td>
                    <td className="py-1.5 px-3 text-right">
                      <button
                        type="button"
                        disabled={!modificado || guardandoId === art.id}
                        onClick={() => void guardarPrecioInline(art)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-[#E00010] disabled:opacity-25 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        {guardandoId === art.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Save className="w-3 h-3" />
                        )}
                        <span>OK</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {articulosFiltrados.length > 80 && (
          <p className="text-[11px] text-zinc-500 px-4 py-2 bg-zinc-50 border-t border-zinc-100">
            Mostrando los primeros 80 de {articulosFiltrados.length} artículos.
            Usa el buscador para ubicar uno específico.
          </p>
        )}
      </div>
    </div>
  );
}
