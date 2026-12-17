"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  FileSpreadsheet,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Warehouse,
  History,
  ImageIcon,
  Layers,
} from "lucide-react";
import { parsearHojaInventario } from "../parser-excel";
import {
  esLibroCompletoHistorico,
  parsearLibroHistorico,
  type ResultadoLibroHistorico,
} from "../parser-libro-historico";
import {
  importarLibroHistoricoLoteAction,
  importarLoteAction,
} from "../actions";
import type { AlmacenBasico, ResultadoParseoExcel } from "../types";

interface ImportadorExcelViewProps {
  almacenes: AlmacenBasico[];
}

export function ImportadorExcelView({ almacenes }: ImportadorExcelViewProps) {
  const [almacenId, setAlmacenId] = useState(almacenes[0]?.id ?? "");
  const [actualizarStockSimple, setActualizarStockSimple] = useState(true);
  const [actualizarStockLibro, setActualizarStockLibro] = useState(false);
  const [nombreArchivo, setNombreArchivo] = useState("");
  const [parseoSimple, setParseoSimple] = useState<ResultadoParseoExcel | null>(
    null
  );
  const [parseoLibro, setParseoLibro] = useState<ResultadoLibroHistorico | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [importando, setImportando] = useState(false);
  const [progreso, setProgreso] = useState(0);
  const [faseProgreso, setFaseProgreso] = useState("");
  const [resumenSimple, setResumenSimple] = useState<{
    creados: number;
    actualizados: number;
  } | null>(null);
  const [resumenLibro, setResumenLibro] = useState<{
    almacenes: number;
    articulos_creados: number;
    articulos_actualizados: number;
    fotos_procesadas: number;
    movimientos_creados: number;
    movimientos_omitidos: number;
    detalles_creados: number;
  } | null>(null);

  async function manejarArchivo(archivo: File | null) {
    if (!archivo) return;
    setError(null);
    setResumenSimple(null);
    setResumenLibro(null);
    setParseoSimple(null);
    setParseoLibro(null);
    setNombreArchivo(archivo.name);

    try {
      const buffer = await archivo.arrayBuffer();
      if (esLibroCompletoHistorico(buffer)) {
        const libro = parsearLibroHistorico(buffer);
        setParseoLibro(libro);
      } else {
        const resultado = parsearHojaInventario(buffer);
        setParseoSimple(resultado);
        if (resultado.almacenDetectado) {
          const match = almacenes.find(
            (a) => a.codigo.toUpperCase() === resultado.almacenDetectado
          );
          if (match) setAlmacenId(match.id);
        }
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo leer el archivo seleccionado."
      );
    }
  }

  async function ejecutarImportacionSimple() {
    if (!parseoSimple || parseoSimple.filas.length === 0 || !almacenId) return;
    setImportando(true);
    setError(null);
    setResumenSimple(null);
    setProgreso(0);
    setFaseProgreso("Importando artículos y stock…");

    const tamanoLote = 120;
    let totalCreados = 0;
    let totalActualizados = 0;

    try {
      for (let i = 0; i < parseoSimple.filas.length; i += tamanoLote) {
        const lote = parseoSimple.filas.slice(i, i + tamanoLote);
        const res = await importarLoteAction({
          almacen_id: almacenId,
          items: lote,
          actualizar_stock: actualizarStockSimple,
        });

        if (res.error) {
          setError(res.error);
          return;
        }

        totalCreados += res.resultado?.creados ?? 0;
        totalActualizados += res.resultado?.actualizados ?? 0;
        setProgreso(
          Math.min(
            100,
            Math.round(((i + lote.length) / parseoSimple.filas.length) * 100)
          )
        );
      }

      setResumenSimple({
        creados: totalCreados,
        actualizados: totalActualizados,
      });
    } finally {
      setImportando(false);
    }
  }

  async function ejecutarImportacionLibro() {
    if (!parseoLibro) return;
    setImportando(true);
    setError(null);
    setResumenLibro(null);
    setProgreso(0);

    const acum = {
      almacenes: 0,
      articulos_creados: 0,
      articulos_actualizados: 0,
      fotos_procesadas: 0,
      movimientos_creados: 0,
      movimientos_omitidos: 0,
      detalles_creados: 0,
    };

    const totalPasos =
      1 +
      Math.ceil(parseoLibro.articulos.length / 100) +
      Math.ceil(parseoLibro.movimientos.length / 70);
    let pasoActual = 0;

    const sumar = (r?: typeof acum) => {
      if (!r) return;
      acum.almacenes += r.almacenes;
      acum.articulos_creados += r.articulos_creados;
      acum.articulos_actualizados += r.articulos_actualizados;
      acum.fotos_procesadas += r.fotos_procesadas;
      acum.movimientos_creados += r.movimientos_creados;
      acum.movimientos_omitidos += r.movimientos_omitidos;
      acum.detalles_creados += r.detalles_creados;
    };

    try {
      // 1. Almacenes
      setFaseProgreso("Sincronizando almacenes…");
      const resAlm = await importarLibroHistoricoLoteAction({
        almacenes: parseoLibro.almacenes,
        actualizar_stock: actualizarStockLibro,
      });
      if (resAlm.error) {
        setError(resAlm.error);
        return;
      }
      sumar(resAlm.resultado);
      pasoActual += 1;
      setProgreso(Math.round((pasoActual / totalPasos) * 100));

      // 2. Artículos, fotos, observaciones y ubicaciones
      for (let i = 0; i < parseoLibro.articulos.length; i += 100) {
        setFaseProgreso(
          `Cargando artículos, fotos y observaciones (${Math.min(
            i + 100,
            parseoLibro.articulos.length
          )} / ${parseoLibro.articulos.length})…`
        );
        const resArt = await importarLibroHistoricoLoteAction({
          articulos: parseoLibro.articulos.slice(i, i + 100),
          actualizar_stock: actualizarStockLibro,
        });
        if (resArt.error) {
          setError(resArt.error);
          return;
        }
        sumar(resArt.resultado);
        pasoActual += 1;
        setProgreso(Math.round((pasoActual / totalPasos) * 100));
      }

      // 3. Movimientos históricos (idempotente por id_externo)
      for (let i = 0; i < parseoLibro.movimientos.length; i += 70) {
        setFaseProgreso(
          `Importando histórico de movimientos (${Math.min(
            i + 70,
            parseoLibro.movimientos.length
          )} / ${parseoLibro.movimientos.length})…`
        );
        const resMov = await importarLibroHistoricoLoteAction({
          movimientos: parseoLibro.movimientos.slice(i, i + 70),
          actualizar_stock: actualizarStockLibro,
        });
        if (resMov.error) {
          setError(resMov.error);
          return;
        }
        sumar(resMov.resultado);
        pasoActual += 1;
        setProgreso(Math.min(100, Math.round((pasoActual / totalPasos) * 100)));
      }

      setResumenLibro(acum);
    } finally {
      setImportando(false);
    }
  }

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <div className="flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 hover:text-[#E00010]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Volver a Ubicación y Búsqueda</span>
        </Link>
      </div>

      <div>
        <h1 className="text-lg sm:text-xl font-bold text-zinc-900">
          Importar Excel / Libro Histórico Completo
        </h1>
        <p className="text-xs sm:text-sm text-zinc-500 mt-0.5">
          Detecta automáticamente si subes un{" "}
          <strong>Reporte_Stock (.xlsx / .csv)</strong> o el{" "}
          <strong>libro histórico completo (.xlsx)</strong> con
          almacenes, enlaces de imagen, observaciones e histórico de
          movimientos.
        </p>
      </div>

      {/* Selector universal */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-4">
        <label className="block border-2 border-dashed border-zinc-300 hover:border-[#E00010] rounded-2xl p-7 text-center cursor-pointer transition bg-zinc-50/60">
          <FileSpreadsheet className="w-9 h-9 text-[#E00010] mx-auto mb-2" />
          <p className="text-sm font-semibold text-zinc-900">
            {nombreArchivo ||
              "Haz clic para elegir Reporte_Stock o tu libro histórico (.xlsx)"}
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            En Google Sheets puedes bajar la copia fresca del día con: Archivo →
            Descargar → Microsoft Excel (.xlsx)
          </p>
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={(e) => manejarArchivo(e.target.files?.[0] ?? null)}
            className="hidden"
          />
        </label>

        {parseoSimple && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                <Warehouse className="w-3.5 h-3.5 inline mr-1 text-zinc-400" />
                Almacén destino
              </label>
              <select
                value={almacenId}
                onChange={(e) => setAlmacenId(e.target.value)}
                className="w-full px-3 py-2 text-xs font-medium bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010]"
              >
                {almacenes.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.codigo} — {a.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end">
              <label className="flex items-center gap-2 text-xs text-zinc-700 bg-zinc-50 border border-zinc-200 rounded-xl px-3 py-2.5 w-full cursor-pointer">
                <input
                  type="checkbox"
                  checked={actualizarStockSimple}
                  onChange={(e) => setActualizarStockSimple(e.target.checked)}
                  className="accent-[#E00010]"
                />
                <span>Sobrescribir stock de códigos ya existentes</span>
              </label>
            </div>
          </div>
        )}

        {parseoLibro && (
          <label className="flex items-start gap-2.5 text-xs text-zinc-700 bg-zinc-50 border border-zinc-200 rounded-xl px-3.5 py-3 cursor-pointer">
            <input
              type="checkbox"
              checked={actualizarStockLibro}
              onChange={(e) => setActualizarStockLibro(e.target.checked)}
              className="accent-[#E00010] mt-0.5"
            />
            <span>
              <strong>También sobrescribir el stock actual</strong> con las
              cantidades de la pestaña <code>Reporte_Stock</code> del libro.
              (Déjalo desmarcado si ya importaste un <code>Reporte_Stock</code>{" "}
              más reciente y solo quieres sumar fotos, almacenes, observaciones
              y el histórico de movimientos sin duplicar.)
            </span>
          </label>
        )}
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Resultado libro completo */}
      {resumenLibro && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold text-emerald-900">
                  Libro histórico importado correctamente
                </p>
                <p className="text-xs text-emerald-800 mt-1">
                  Almacenes sincronizados: <strong>{resumenLibro.almacenes}</strong>{" "}
                  · Artículos creados/actualizados:{" "}
                  <strong>
                    {resumenLibro.articulos_creados} /{" "}
                    {resumenLibro.articulos_actualizados}
                  </strong>{" "}
                  · Fotos enlazadas: <strong>{resumenLibro.fotos_procesadas}</strong>
                </p>
                <p className="text-xs text-emerald-800 mt-0.5">
                  Movimientos históricos nuevos:{" "}
                  <strong>{resumenLibro.movimientos_creados}</strong> (
                  <strong>{resumenLibro.detalles_creados}</strong> líneas) ·
                  Duplicados omitidos:{" "}
                  <strong>{resumenLibro.movimientos_omitidos}</strong>
                </p>
              </div>
            </div>
            <Link
              href="/"
              className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shrink-0"
            >
              Ver en el buscador
            </Link>
          </div>
        </div>
      )}

      {/* Resultado simple */}
      {resumenSimple && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-emerald-900">
                Importación completada
              </p>
              <p className="text-xs text-emerald-800 mt-0.5">
                Se crearon <strong>{resumenSimple.creados}</strong> artículos
                nuevos y se actualizaron{" "}
                <strong>{resumenSimple.actualizados}</strong> existentes.
              </p>
            </div>
          </div>
          <Link
            href="/"
            className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shrink-0"
          >
            Ir al buscador
          </Link>
        </div>
      )}

      {/* Vista previa de Libro Histórico Completo */}
      {parseoLibro && (
        <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 text-[#E00010] text-[11px] font-bold mb-1">
                <Layers className="w-3 h-3" />
                Libro histórico detectado
              </span>
              <p className="text-sm font-bold text-zinc-900">
                {parseoLibro.articulos.length} artículos ·{" "}
                {parseoLibro.movimientos.length} movimientos agrupados (
                {parseoLibro.totalLineasMovimientos} líneas)
              </p>
              <p className="text-xs text-zinc-500 mt-0.5">
                Rango histórico:{" "}
                <strong>
                  {parseoLibro.rangoFechas.desde || "—"} al{" "}
                  {parseoLibro.rangoFechas.hasta || "—"}
                </strong>{" "}
                · Idempotente (no duplica si vuelves a subir una copia más
                reciente).
              </p>
            </div>

            <button
              type="button"
              onClick={ejecutarImportacionLibro}
              disabled={importando}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#E00010] hover:bg-[#B8000D] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer shrink-0"
            >
              {importando ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Importando ({progreso}%)…</span>
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  <span>Importar libro completo</span>
                </>
              )}
            </button>
          </div>

          {importando && (
            <div className="px-4 py-2 bg-zinc-50 border-b border-zinc-100 space-y-1">
              <p className="text-[11px] font-medium text-zinc-600">
                {faseProgreso}
              </p>
              <div className="h-1.5 bg-zinc-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#E00010] transition-all duration-200"
                  style={{ width: `${progreso}%` }}
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-zinc-50/70 border-b border-zinc-200 text-xs">
            <div className="bg-white border border-zinc-200 rounded-xl p-3">
              <p className="text-zinc-500 flex items-center gap-1">
                <Warehouse className="w-3.5 h-3.5 text-[#E00010]" /> Almacenes
              </p>
              <p className="text-base font-bold text-zinc-900 mt-0.5">
                {parseoLibro.almacenes.length}
              </p>
              <p className="text-[10px] text-zinc-500 truncate">
                {parseoLibro.almacenes.map((a) => a.codigo).join(", ")}
              </p>
            </div>

            <div className="bg-white border border-zinc-200 rounded-xl p-3">
              <p className="text-zinc-500 flex items-center gap-1">
                <ImageIcon className="w-3.5 h-3.5 text-[#E00010]" /> Fotos URL
              </p>
              <p className="text-base font-bold text-zinc-900 mt-0.5">
                {parseoLibro.fotosDetectadas}
              </p>
              <p className="text-[10px] text-zinc-500">enlaces externos</p>
            </div>

            <div className="bg-white border border-zinc-200 rounded-xl p-3">
              <p className="text-zinc-500 flex items-center gap-1">
                <History className="w-3.5 h-3.5 text-[#E00010]" /> Despachos
              </p>
              <p className="text-base font-bold text-zinc-900 mt-0.5">
                {parseoLibro.despachosAgrupados}
              </p>
              <p className="text-[10px] text-zinc-500">agrupados por ID_Venta</p>
            </div>

            <div className="bg-white border border-zinc-200 rounded-xl p-3">
              <p className="text-zinc-500">Cargas iniciales</p>
              <p className="text-base font-bold text-zinc-900 mt-0.5">
                {parseoLibro.cargasInicialesDetectadas}
              </p>
              <p className="text-[10px] text-zinc-500">clasificadas como ajuste</p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-zinc-900 text-white text-[11px]">
                  <th className="py-2 px-3">Fecha</th>
                  <th className="py-2 px-3">Tipo</th>
                  <th className="py-2 px-3">Correlativo</th>
                  <th className="py-2 px-3">Artículos</th>
                  <th className="py-2 px-3">Nota</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {parseoLibro.movimientos.slice(-12).reverse().map((m) => (
                  <tr key={m.id_externo}>
                    <td className="py-2 px-3 font-mono text-[11px] text-zinc-600 whitespace-nowrap">
                      {m.fecha.slice(0, 10)}
                    </td>
                    <td className="py-2 px-3 capitalize font-semibold text-zinc-900">
                      {m.tipo}
                    </td>
                    <td className="py-2 px-3 font-mono text-zinc-700">
                      {m.correlativo_profit || "—"}
                    </td>
                    <td className="py-2 px-3 text-zinc-800">
                      {m.detalles
                        .slice(0, 3)
                        .map((d) => `${d.codigo_base} (${d.cantidad > 0 ? `+${d.cantidad}` : d.cantidad})`)
                        .join(", ")}
                      {m.detalles.length > 3 ? ` +${m.detalles.length - 3}` : ""}
                    </td>
                    <td className="py-2 px-3 text-zinc-500 truncate max-w-xs">
                      {m.nota || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-zinc-500 px-4 py-2 bg-zinc-50 border-t border-zinc-100">
            Mostrando los 12 movimientos más recientes de{" "}
            {parseoLibro.movimientos.length} detectados.
          </p>
        </div>
      )}

      {/* Vista previa simple Reporte_Stock */}
      {parseoSimple && (
        <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-bold text-zinc-900">
                Vista previa: {parseoSimple.filas.length} artículos ·{" "}
                {parseoSimple.totalUnidades.toLocaleString("es-VE")} unidades
              </p>
              <p className="text-xs text-zinc-500">
                Columnas detectadas: {parseoSimple.columnasDetectadas.join(", ")}
                {parseoSimple.fechaDetectada
                  ? ` · Fecha: ${parseoSimple.fechaDetectada}`
                  : ""}
                {parseoSimple.almacenDetectado
                  ? ` · Almacén: ${parseoSimple.almacenDetectado}`
                  : ""}
              </p>
            </div>

            <button
              type="button"
              onClick={ejecutarImportacionSimple}
              disabled={importando || parseoSimple.filas.length === 0}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#E00010] hover:bg-[#B8000D] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer shrink-0"
            >
              {importando ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Importando ({progreso}%)…</span>
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  <span>Importar {parseoSimple.filas.length} artículos</span>
                </>
              )}
            </button>
          </div>

          {importando && (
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
                  <th className="py-2 px-3">Código</th>
                  <th className="py-2 px-3">Descripción</th>
                  <th className="py-2 px-3">Ubicación</th>
                  <th className="py-2 px-3 text-right">Cantidad</th>
                  <th className="py-2 px-3 text-right">Precio</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {parseoSimple.filas.slice(0, 15).map((f) => (
                  <tr key={f.codigo_base}>
                    <td className="py-2 px-3 font-mono font-bold text-zinc-900">
                      {f.codigo_base}
                    </td>
                    <td className="py-2 px-3 text-zinc-800">{f.descripcion}</td>
                    <td className="py-2 px-3 text-zinc-600">
                      {f.ubicacion || "—"}
                    </td>
                    <td className="py-2 px-3 text-right font-semibold tabular-nums">
                      {f.cantidad}
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums text-zinc-600">
                      {f.precio_ref > 0 ? `$${f.precio_ref.toFixed(2)}` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {parseoSimple.filas.length > 15 && (
            <p className="text-[11px] text-zinc-500 px-4 py-2.5 bg-zinc-50 border-t border-zinc-100">
              Mostrando los primeros 15 de {parseoSimple.filas.length} artículos
              detectados.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
