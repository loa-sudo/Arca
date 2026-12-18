"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import {
  ShieldCheck,
  Download,
  Upload,
  FileJson,
  FileSpreadsheet,
  Image as ImageIcon,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  HardDriveDownload,
  RefreshCw,
  CheckSquare,
  Square,
} from "lucide-react";
import { EMPRESA } from "@/lib/empresa";
import {
  SECCIONES_RESPALDO,
  TABLAS_RESTAURACION_ORDEN,
  type DiagnosticoRespaldo,
  type SeccionRespaldoId,
} from "../types";
import {
  analizarArchivoRespaldo,
  descargarFotosCatalogoZip,
  exportarRespaldoExcel,
  exportarRespaldoJson,
} from "../motor-respaldo";
import { restaurarRespaldoAction } from "../actions";

interface RespaldoPortabilidadCardProps {
  ultimoRespaldoEn: string | null;
  ultimoRespaldoPor: string;
}

const SUB_NOOP = () => () => {};
let clienteAhoraMs = 0;
function obtenerAhoraClienteMs(): number {
  if (!clienteAhoraMs && typeof window !== "undefined") {
    clienteAhoraMs = Date.now();
  }
  return clienteAhoraMs;
}

const TODAS_SECCIONES = SECCIONES_RESPALDO.map((s) => s.id);

export function RespaldoPortabilidadCard({
  ultimoRespaldoEn,
  ultimoRespaldoPor,
}: RespaldoPortabilidadCardProps) {
  const router = useRouter();
  const [secciones, setSecciones] = useState<SeccionRespaldoId[]>(TODAS_SECCIONES);
  const [ocupado, setOcupado] = useState(false);
  const [progreso, setProgreso] = useState(0);
  const [mensajeProgreso, setMensajeProgreso] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Estado para restauración segura
  const [diagnostico, setDiagnostico] = useState<DiagnosticoRespaldo | null>(null);
  const [confirmarHashAlterado, setConfirmarHashAlterado] = useState(false);
  const [motivoRestauracion, setMotivoRestauracion] = useState("");
  const [resumenRestauracion, setResumenRestauracion] = useState<Record<
    string,
    number
  > | null>(null);

  const ahoraClienteMs = useSyncExternalStore(
    SUB_NOOP,
    obtenerAhoraClienteMs,
    () => 0
  );

  const estadoSalud = useMemo(() => {
    if (!ultimoRespaldoEn || !ahoraClienteMs) {
      return { dias: null as number | null, fechaTexto: "" };
    }
    const fecha = new Date(ultimoRespaldoEn);
    const dias = Math.max(
      0,
      Math.floor((ahoraClienteMs - fecha.getTime()) / 86_400_000)
    );
    return {
      dias,
      fechaTexto: fecha.toLocaleString("es-VE", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
    };
  }, [ultimoRespaldoEn, ahoraClienteMs]);

  const todoSeleccionado = secciones.length === TODAS_SECCIONES.length;

  function toggleSeccion(id: SeccionRespaldoId) {
    setSecciones((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function seleccionarTodo(activar: boolean) {
    setSecciones(activar ? TODAS_SECCIONES : []);
  }

  async function ejecutarExportJson() {
    if (secciones.length === 0) return;
    setOcupado(true);
    setError(null);
    setAviso(null);
    setProgreso(5);
    try {
      const res = await exportarRespaldoJson(
        secciones,
        EMPRESA.nombre,
        (pct, msg) => {
          setProgreso(pct);
          setMensajeProgreso(msg);
        }
      );
      setAviso(
        `Respaldo JSON descargado (${res.totalRegistros} registros) · Huella SHA-256: ${res.hash.slice(
          0,
          16
        )}…`
      );
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo generar el respaldo JSON.");
    } finally {
      setOcupado(false);
    }
  }

  async function ejecutarExportExcel() {
    if (secciones.length === 0) return;
    setOcupado(true);
    setError(null);
    setAviso(null);
    setProgreso(5);
    try {
      const res = await exportarRespaldoExcel(
        secciones,
        EMPRESA.nombre,
        (pct, msg) => {
          setProgreso(pct);
          setMensajeProgreso(msg);
        }
      );
      setAviso(
        `Libro Excel de respaldo descargado (${res.totalRegistros} registros en hojas organizadas).`
      );
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo generar el respaldo Excel.");
    } finally {
      setOcupado(false);
    }
  }

  async function ejecutarExportFotosZip() {
    setOcupado(true);
    setError(null);
    setAviso(null);
    setProgreso(5);
    try {
      const res = await descargarFotosCatalogoZip(EMPRESA.nombre, (pct, msg) => {
        setProgreso(pct);
        setMensajeProgreso(msg);
      });
      setAviso(
        `Paquete ZIP descargado con ${res.totalFotos} foto(s) del catálogo${
          res.omitidas > 0 ? ` (${res.omitidas} omitidas por red/enlace)` : ""
        }.`
      );
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron descargar las fotos.");
    } finally {
      setOcupado(false);
    }
  }

  async function manejarArchivoRestauracion(file: File | null) {
    if (!file) return;
    setError(null);
    setAviso(null);
    setResumenRestauracion(null);
    setConfirmarHashAlterado(false);
    setDiagnostico(null);
    try {
      const diag = await analizarArchivoRespaldo(file);
      setDiagnostico(diag);
      if (!diag.esValido && diag.error) {
        setError(diag.error);
      }
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Error analizando el archivo de respaldo."
      );
    }
  }

  async function ejecutarRestauracionSegura() {
    if (!diagnostico || !diagnostico.esValido) return;
    if (diagnostico.hashModificado && !confirmarHashAlterado) {
      setError(
        "El archivo JSON tiene la huella SHA-256 modificada. Marca la casilla de confirmación si deseas continuar."
      );
      return;
    }

    setOcupado(true);
    setError(null);
    setAviso(null);
    setResumenRestauracion(null);

    const acumulado: Record<string, number> = {};
    const LOTE_TAM = 250;

    try {
      // Construir cola de lotes en estricto orden topológico de claves foráneas
      const tareasLote: { tabla: string; filas: unknown[] }[] = [];
      for (const tabla of TABLAS_RESTAURACION_ORDEN) {
        const lista = diagnostico.datos[tabla];
        if (!Array.isArray(lista) || lista.length === 0) continue;
        for (let i = 0; i < lista.length; i += LOTE_TAM) {
          tareasLote.push({
            tabla,
            filas: lista.slice(i, i + LOTE_TAM),
          });
        }
      }

      for (let i = 0; i < tareasLote.length; i++) {
        const { tabla, filas } = tareasLote[i];
        setProgreso(Math.round(((i + 1) / Math.max(1, tareasLote.length)) * 100));
        setMensajeProgreso(
          `Fusionando ${tabla} (lote ${i + 1} de ${tareasLote.length})…`
        );

        const res = await restaurarRespaldoAction({
          [tabla]: filas,
          origen: `${diagnostico.nombreArchivo} (${tabla})`,
          motivo:
            motivoRestauracion.trim() ||
            `Restauración por fusión segura (${diagnostico.formatoArchivo.toUpperCase()})`,
        });

        if (res.error) {
          setError(`Error en tabla ${tabla}: ${res.error}`);
          return;
        }

        if (res.resumen) {
          for (const [k, v] of Object.entries(res.resumen)) {
            acumulado[k] = (acumulado[k] ?? 0) + Number(v || 0);
          }
        }
      }

      setResumenRestauracion(acumulado);
      setAviso(
        `Restauración por fusión segura completada: ${
          acumulado.total_procesados ?? 0
        } registro(s) integrados sin borrar historial ni auditoría.`
      );
      router.refresh();
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div
      id="respaldos"
      className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-5"
    >
      {/* Cabecera e indicador de último respaldo */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-zinc-100 pb-4">
        <div className="space-y-1">
          <h2 className="text-base font-extrabold text-zinc-900 flex items-center gap-2">
            <HardDriveDownload className="w-5 h-5 text-[#E00010]" />
            <span>Portabilidad y Respaldos Integrales (Solo Administrador)</span>
          </h2>
          <p className="text-xs text-zinc-500">
            Exporta todo el sistema o secciones individuales en{" "}
            <strong>JSON verificado (SHA-256)</strong> y{" "}
            <strong>Excel multi-hoja</strong>, descarga tus fotos en{" "}
            <strong>.zip</strong> o restaura datos por <strong>Fusión Segura</strong>.
          </p>
        </div>

        <div
          className={`px-3.5 py-2 rounded-xl border text-xs shrink-0 ${
            estadoSalud.dias === null || estadoSalud.dias >= 7
              ? "bg-amber-50 border-amber-200 text-amber-900"
              : "bg-emerald-50 border-emerald-200 text-emerald-800"
          }`}
        >
          {estadoSalud.dias === null ? (
            <p className="font-bold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Aún no has descargado un respaldo completo</span>
            </p>
          ) : (
            <div>
              <p className="font-bold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>
                  Último respaldo completo: hace {estadoSalud.dias} día(s)
                </span>
              </p>
              <p className="text-[11px] opacity-80 mt-0.5">
                {estadoSalud.fechaTexto}
                {ultimoRespaldoPor ? ` · ${ultimoRespaldoPor}` : ""}
              </p>
            </div>
          )}
        </div>
      </div>

      {aviso && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{aviso}</span>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {ocupado && (
        <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-700">
            <span className="flex items-center gap-2">
              <Loader2 className="w-4 h-4 text-[#E00010] animate-spin" />
              {mensajeProgreso || "Procesando…"}
            </span>
            <span>{progreso}%</span>
          </div>
          <div className="w-full h-2 bg-zinc-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#E00010] transition-all duration-300"
              style={{ width: `${progreso}%` }}
            />
          </div>
        </div>
      )}

      {/* Bloque 1: Exportación por secciones o sistema completo */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-zinc-700 uppercase tracking-wide">
              1 · Exportar secciones o Todo el Sistema
            </p>
            <button
              type="button"
              onClick={() => seleccionarTodo(!todoSeleccionado)}
              className="text-[11px] font-bold text-[#E00010] hover:underline cursor-pointer"
            >
              {todoSeleccionado ? "Deseleccionar todo" : "Seleccionar Todo el Sistema"}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {SECCIONES_RESPALDO.map((sec) => {
              const marcada = secciones.includes(sec.id);
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => toggleSeccion(sec.id)}
                  className={`p-2.5 rounded-xl border text-left transition flex items-start gap-2.5 cursor-pointer ${
                    marcada
                      ? "bg-red-50/60 border-[#E00010]/40"
                      : "bg-zinc-50 border-zinc-200 opacity-75 hover:opacity-100"
                  }`}
                >
                  {marcada ? (
                    <CheckSquare className="w-4 h-4 text-[#E00010] shrink-0 mt-0.5" />
                  ) : (
                    <Square className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-zinc-900 leading-tight">
                      {sec.nombre}
                    </p>
                    <p className="text-[11px] text-zinc-500 mt-0.5 leading-snug">
                      {sec.descripcion}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              disabled={ocupado || secciones.length === 0}
              onClick={ejecutarExportJson}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#E00010] hover:bg-[#B8000D] disabled:opacity-45 text-white text-xs font-bold transition cursor-pointer"
            >
              <FileJson className="w-4 h-4" />
              <span>Descargar Paquete Integral (.json · SHA-256)</span>
            </button>

            <button
              type="button"
              disabled={ocupado || secciones.length === 0}
              onClick={ejecutarExportExcel}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-zinc-200 bg-white hover:border-emerald-600 hover:text-emerald-700 disabled:opacity-45 text-zinc-800 text-xs font-bold transition cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              <span>Exportar Excel Multi-Hoja (.xlsx)</span>
            </button>

            <button
              type="button"
              disabled={ocupado}
              onClick={ejecutarExportFotosZip}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-zinc-200 bg-zinc-50 hover:border-zinc-400 disabled:opacity-45 text-zinc-800 text-xs font-bold transition cursor-pointer"
            >
              <ImageIcon className="w-4 h-4 text-blue-700" />
              <span>Descargar Fotos (.zip)</span>
            </button>
          </div>
        </div>

        {/* Bloque 2: Restauración / Fusión Segura */}
        <div className="lg:col-span-5 bg-zinc-50 border border-zinc-200 rounded-2xl p-4 space-y-3">
          <p className="text-xs font-bold text-zinc-700 uppercase tracking-wide flex items-center gap-1.5">
            <Upload className="w-3.5 h-3.5 text-[#E00010]" />
            <span>2 · Restaurar o Migrar Respaldo</span>
          </p>
          <p className="text-[11px] text-zinc-600 leading-relaxed">
            Importa un paquete <strong>.json</strong> o libro <strong>.xlsx</strong>{" "}
            de respaldo mediante <strong>Fusión Segura</strong>: actualiza o crea
            registros sin borrar tu historial previo ni tocar la Auditoría Inalterable.
          </p>

          <label className="block border-2 border-dashed border-zinc-300 hover:border-[#E00010] rounded-xl p-4 text-center bg-white cursor-pointer transition">
            <Download className="w-5 h-5 text-zinc-400 mx-auto mb-1 rotate-180" />
            <p className="text-xs font-bold text-zinc-800">
              Seleccionar respaldo (.json o .xlsx)
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              Se verificará la integridad SHA-256 antes de escribir en la base de datos
            </p>
            <input
              type="file"
              accept=".json,.xlsx,.xls"
              onChange={(e) =>
                void manejarArchivoRestauracion(e.target.files?.[0] ?? null)
              }
              className="sr-only"
            />
          </label>

          {diagnostico && diagnostico.esValido && (
            <div className="p-3 rounded-xl bg-white border border-zinc-200 space-y-2.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold text-zinc-900 truncate">
                    {diagnostico.nombreArchivo}
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    Origen: {diagnostico.empresaOrigen} · {diagnostico.totalRegistros}{" "}
                    registro(s)
                  </p>
                </div>
                {diagnostico.integridadVerificada ? (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold shrink-0">
                    SHA-256 ÍNTEGRO
                  </span>
                ) : diagnostico.hashModificado ? (
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-extrabold shrink-0">
                    JSON EDITADO
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-extrabold shrink-0">
                    EXCEL LIBRO
                  </span>
                )}
              </div>

              <div className="max-h-32 overflow-y-auto bg-zinc-50 rounded-lg p-2 space-y-1 text-[11px]">
                {Object.entries(diagnostico.conteos).map(([tabla, count]) => (
                  <div key={tabla} className="flex items-center justify-between">
                    <span className="font-mono text-zinc-600">{tabla}</span>
                    <span className="font-bold text-zinc-900">{count}</span>
                  </div>
                ))}
              </div>

              {diagnostico.hashModificado && (
                <label className="flex items-start gap-2 p-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmarHashAlterado}
                    onChange={(e) => setConfirmarHashAlterado(e.target.checked)}
                    className="mt-0.5 accent-[#E00010]"
                  />
                  <span>
                    La huella SHA-256 no coincide con el archivo original (fue editado manualmente). Confirmo que deseo fusionar estos datos bajo mi responsabilidad.
                  </span>
                </label>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                  Motivo para Auditoría (opcional)
                </label>
                <input
                  type="text"
                  value={motivoRestauracion}
                  onChange={(e) => setMotivoRestauracion(e.target.value)}
                  placeholder="Ej. Migración desde servidor anterior / recuperación…"
                  className="w-full px-2.5 py-1.5 text-xs bg-zinc-50 border border-zinc-200 rounded-lg"
                />
              </div>

              <button
                type="button"
                disabled={
                  ocupado ||
                  (diagnostico.hashModificado && !confirmarHashAlterado)
                }
                onClick={ejecutarRestauracionSegura}
                className="w-full py-2.5 px-4 rounded-xl bg-zinc-900 hover:bg-[#E00010] disabled:opacity-45 text-white text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${ocupado ? "animate-spin" : ""}`} />
                <span>Ejecutar Fusión Segura en la Base de Datos</span>
              </button>
            </div>
          )}

          {resumenRestauracion && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900 space-y-1">
              <p className="font-bold">Resultado de la restauración:</p>
              <p>
                Total procesados:{" "}
                <strong>{resumenRestauracion.total_procesados ?? 0}</strong> registros.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
