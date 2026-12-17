"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ClipboardCheck,
  FileText,
  FileSpreadsheet,
  Loader2,
  RotateCcw,
  Search,
  MapPin,
  Clock,
  Activity,
  AlertTriangle,
  Building2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { AlmacenBasico } from "@/modules/inventario/types";
import {
  agruparAlmacenesPorSede,
  etiquetaSede,
  type SedeAsignada,
} from "@/lib/sedes";
import {
  exportarConteoSemanalExcel,
  exportarConteoSemanalPdf,
  type EntradaConteoManual,
  type FilaConteoSemanal,
} from "../conteo-export";

interface ConteoSemanalTabProps {
  almacenes: AlmacenBasico[];
  sedeUsuario: SedeAsignada;
}

function haceDiasIso(dias: number): string {
  const d = new Date();
  d.setDate(d.getDate() - dias);
  return d.toISOString().slice(0, 10);
}

function hoyIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function inicioSemanaIso(): string {
  const d = new Date();
  const day = d.getDay(); // 0 dom .. 6 sab
  const diff = day === 0 ? 6 : day - 1; // lunes como inicio
  d.setDate(d.getDate() - diff);
  return d.toISOString().slice(0, 10);
}

export function ConteoSemanalTab({
  almacenes,
  sedeUsuario,
}: ConteoSemanalTabProps) {
  const [sedeFiltro, setSedeFiltro] = useState<SedeAsignada>(sedeUsuario);
  const [almacenId, setAlmacenId] = useState<string>(() => {
    if (sedeUsuario === "S02") {
      return almacenes.find((a) => a.codigo === "S021")?.id ?? "";
    }
    if (sedeUsuario === "S01") {
      return almacenes.find((a) => a.codigo === "S011")?.id ?? "";
    }
    return "";
  });

  const [preset, setPreset] = useState<"7d" | "semana" | "15d" | "custom">("7d");
  const [desde, setDesde] = useState(() => haceDiasIso(7));
  const [hasta, setHasta] = useState(() => hoyIso());
  const [incluirNegativos, setIncluirNegativos] = useState(true);
  const [busqueda, setBusqueda] = useState("");

  const [filas, setFilas] = useState<FilaConteoSemanal[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [entradas, setEntradas] = useState<Record<string, EntradaConteoManual>>(
    {}
  );
  const [exportandoPdf, setExportandoPdf] = useState(false);
  const [exportandoExcel, setExportandoExcel] = useState(false);

  const cargarConteo = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const supabase = createClient();
      const { data, error: rpcErr } = await supabase.rpc(
        "obtener_conteo_semanal",
        {
          p_desde: desde,
          p_hasta: hasta,
          p_almacen_id: almacenId || undefined,
          p_sede: !almacenId && sedeFiltro !== "TODAS" ? sedeFiltro : undefined,
          p_incluir_negativos: incluirNegativos,
        }
      );
      if (rpcErr) {
        setError(rpcErr.message);
        return;
      }
      setFilas((data ?? []) as unknown as FilaConteoSemanal[]);
    } finally {
      setCargando(false);
    }
  }, [desde, hasta, almacenId, sedeFiltro, incluirNegativos]);

  useEffect(() => {
    const t = setTimeout(() => {
      void cargarConteo();
    }, 30);
    return () => clearTimeout(t);
  }, [cargarConteo]);

  function aplicarPreset(nuevo: "7d" | "semana" | "15d" | "custom") {
    setPreset(nuevo);
    const hoy = hoyIso();
    if (nuevo === "7d") {
      setDesde(haceDiasIso(7));
      setHasta(hoy);
    } else if (nuevo === "semana") {
      setDesde(inicioSemanaIso());
      setHasta(hoy);
    } else if (nuevo === "15d") {
      setDesde(haceDiasIso(15));
      setHasta(hoy);
    }
  }

  function actualizarEntrada(
    articuloId: string,
    patch: Partial<EntradaConteoManual>
  ) {
    setEntradas((prev) => {
      const actual = prev[articuloId] ?? {
        fisico: "",
        profit: "",
        observacion: "",
      };
      return { ...prev, [articuloId]: { ...actual, ...patch } };
    });
  }

  const filasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return filas;
    return filas.filter(
      (f) =>
        f.codigo_base.toLowerCase().includes(q) ||
        f.descripcion.toLowerCase().includes(q) ||
        f.ubicacion.toLowerCase().includes(q) ||
        f.motivo_inclusion.toLowerCase().includes(q)
    );
  }, [filas, busqueda]);

  const kpis = useMemo(() => {
    const conMovs = filas.filter((f) => f.movimientos_semana > 0).length;
    const conPend = filas.filter((f) => f.tiene_pendiente).length;
    const conNeg = filas.filter((f) => f.es_negativo).length;
    let diferencias = 0;
    for (const f of filas) {
      const man = entradas[f.articulo_id];
      if (man?.fisico?.trim()) {
        const val = Number(man.fisico);
        if (!Number.isNaN(val) && val !== f.control_interno) {
          diferencias++;
        }
      }
    }
    return {
      total: filas.length,
      conMovs,
      conPend,
      conNeg,
      diferencias,
    };
  }, [filas, entradas]);

  const sedeTexto = etiquetaSede(sedeFiltro);
  const almacenTexto = useMemo(() => {
    if (!almacenId) return "Todos los almacenes de la sede";
    const a = almacenes.find((x) => x.id === almacenId);
    return a ? `${a.codigo} — ${a.nombre}` : "Almacén seleccionado";
  }, [almacenId, almacenes]);

  const { s01, s02 } = useMemo(() => agruparAlmacenesPorSede(almacenes), [almacenes]);

  return (
    <div className="space-y-4">
      {/* Barra de configuración del conteo */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-zinc-900 flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-[#E00010]" />
              <span>Planilla Automática de Conteo Físico Semanal</span>
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Filtra automáticamente todos los artículos con movimientos en el período o solicitudes pendientes. Puedes llenarlo aquí o imprimirlo en blanco para el almacén.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {Object.keys(entradas).length > 0 && (
              <button
                type="button"
                onClick={() => setEntradas({})}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 hover:border-zinc-400 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Limpiar llenado</span>
              </button>
            )}

            <button
              type="button"
              disabled={exportandoPdf || filasFiltradas.length === 0}
              onClick={async () => {
                setExportandoPdf(true);
                try {
                  await exportarConteoSemanalPdf({
                    filas: filasFiltradas,
                    entradas,
                    sedeTexto,
                    almacenTexto,
                    desde,
                    hasta,
                  });
                } finally {
                  setExportandoPdf(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E00010] hover:bg-[#B8000D] disabled:opacity-45 text-white text-xs font-bold cursor-pointer"
            >
              {exportandoPdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileText className="w-3.5 h-3.5" />
              )}
              <span>PDF (Planilla)</span>
            </button>

            <button
              type="button"
              disabled={exportandoExcel || filasFiltradas.length === 0}
              onClick={async () => {
                setExportandoExcel(true);
                try {
                  await exportarConteoSemanalExcel({
                    filas: filasFiltradas,
                    entradas,
                    sedeTexto,
                    almacenTexto,
                    desde,
                    hasta,
                  });
                } finally {
                  setExportandoExcel(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-45 text-white text-xs font-bold cursor-pointer"
            >
              {exportandoExcel ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-3.5 h-3.5" />
              )}
              <span>Excel (.xlsx)</span>
            </button>
          </div>
        </div>

        {/* Controles de Sede, Almacén, Período y Búsqueda */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-zinc-100">
          <div>
            <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
              Sede
            </label>
            <div className="flex items-center gap-1.5 bg-zinc-50 border border-zinc-200 rounded-xl px-2.5 py-2">
              <Building2 className="w-3.5 h-3.5 text-[#E00010] shrink-0" />
              <select
                value={sedeFiltro}
                onChange={(e) => {
                  const s = e.target.value as SedeAsignada;
                  setSedeFiltro(s);
                  setAlmacenId("");
                }}
                className="w-full text-xs font-semibold bg-transparent focus:outline-none"
              >
                <option value="TODAS">Ambas sedes (S01 + S02)</option>
                <option value="S01">S01 · Sede Principal</option>
                <option value="S02">S02 · Sucursal 2</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
              Almacén específico
            </label>
            <select
              value={almacenId}
              onChange={(e) => setAlmacenId(e.target.value)}
              className="w-full px-3 py-2 text-xs font-semibold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010]"
            >
              <option value="">Todos los de la sede elegida</option>
              {s01.length > 0 && (sedeFiltro === "TODAS" || sedeFiltro === "S01") && (
                <optgroup label="Sede Principal (S01)">
                  {s01.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.codigo} — {a.nombre}
                    </option>
                  ))}
                </optgroup>
              )}
              {s02.length > 0 && (sedeFiltro === "TODAS" || sedeFiltro === "S02") && (
                <optgroup label="Sucursal 2 (S02)">
                  {s02.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.codigo} — {a.nombre}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
              Período de movimientos
            </label>
            <select
              value={preset}
              onChange={(e) =>
                aplicarPreset(e.target.value as "7d" | "semana" | "15d" | "custom")
              }
              className="w-full px-3 py-2 text-xs font-semibold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010]"
            >
              <option value="7d">Últimos 7 días (Semanal)</option>
              <option value="semana">Semana actual (Lun–Hoy)</option>
              <option value="15d">Últimos 15 días</option>
              <option value="custom">Rango personalizado</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
              Filtrar en la tabla
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Código, nombre o ubicación…"
                className="w-full pl-8 pr-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          {preset === "custom" ? (
            <div className="flex items-center gap-2 text-xs">
              <input
                type="date"
                value={desde}
                onChange={(e) => setDesde(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-zinc-50"
              />
              <span className="text-zinc-400">hasta</span>
              <input
                type="date"
                value={hasta}
                onChange={(e) => setHasta(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-zinc-50"
              />
            </div>
          ) : (
            <span className="text-[11px] text-zinc-500">
              Rango activo: <strong>{desde}</strong> al <strong>{hasta}</strong>
            </span>
          )}

          <label className="inline-flex items-center gap-2 text-xs text-zinc-700 cursor-pointer">
            <input
              type="checkbox"
              checked={incluirNegativos}
              onChange={(e) => setIncluirNegativos(e.target.checked)}
              className="accent-[#E00010]"
            />
            <span>Incluir automáticamente artículos con stock negativo</span>
          </label>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-zinc-200 rounded-2xl p-3.5">
          <p className="text-[11px] font-semibold text-zinc-500 uppercase">
            Artículos en planilla
          </p>
          <p className="text-2xl font-extrabold text-zinc-900 mt-1">
            {kpis.total}
          </p>
        </div>
        <div className="bg-white border border-zinc-200 rounded-2xl p-3.5">
          <p className="text-[11px] font-semibold text-blue-700 uppercase flex items-center gap-1">
            <Activity className="w-3.5 h-3.5" />
            Con movimientos
          </p>
          <p className="text-2xl font-extrabold text-blue-700 mt-1">
            {kpis.conMovs}
          </p>
        </div>
        <div className="bg-white border border-zinc-200 rounded-2xl p-3.5">
          <p className="text-[11px] font-semibold text-amber-800 uppercase flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            Con mov. pendiente
          </p>
          <p className="text-2xl font-extrabold text-amber-700 mt-1">
            {kpis.conPend}
          </p>
        </div>
        <div className="bg-white border border-zinc-200 rounded-2xl p-3.5">
          <p className="text-[11px] font-semibold text-[#E00010] uppercase flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5" />
            Diferencias detectadas
          </p>
          <p className="text-2xl font-extrabold text-[#E00010] mt-1">
            {kpis.diferencias}
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Tabla interactiva fiel al formato CONTEO DE ARTICULOS */}
      <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-2xs">
        {cargando ? (
          <div className="p-10 flex items-center justify-center gap-2 text-xs text-zinc-500">
            <Loader2 className="w-4 h-4 animate-spin text-[#E00010]" />
            Calculando artículos con movimientos o solicitudes pendientes…
          </div>
        ) : filasFiltradas.length === 0 ? (
          <div className="p-10 text-center space-y-1">
            <ClipboardCheck className="w-8 h-8 text-zinc-300 mx-auto" />
            <p className="text-xs font-bold text-zinc-700">
              No hay artículos con movimientos ni pendientes en este rango/almacén.
            </p>
            <p className="text-[11px] text-zinc-500">
              Prueba ampliar el rango de días o seleccionar &ldquo;Todos los almacenes&rdquo;.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-[#E00010] text-white">
                  <th className="px-3 py-2.5 font-extrabold whitespace-nowrap border-r border-red-700">
                    CÓDIGO
                  </th>
                  <th className="px-3 py-2.5 font-extrabold border-r border-red-700">
                    ARTÍCULO
                  </th>
                  <th className="px-3 py-2.5 font-extrabold text-center whitespace-nowrap border-r-2 border-red-800">
                    Control interno
                  </th>
                  <th className="px-3 py-2.5 font-extrabold text-center whitespace-nowrap border-r-2 border-red-800">
                    Conteo Físico
                  </th>
                  <th className="px-3 py-2.5 font-extrabold text-center whitespace-nowrap border-r-2 border-red-800">
                    Conteo del sistema (Profit)
                  </th>
                  <th className="px-3 py-2.5 font-extrabold min-w-[200px]">
                    Observaciones
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {filasFiltradas.map((f) => {
                  const man = entradas[f.articulo_id] ?? {
                    fisico: "",
                    profit: "",
                    observacion: "",
                  };
                  const fisicoNum =
                    man.fisico.trim() !== "" && !Number.isNaN(Number(man.fisico))
                      ? Number(man.fisico)
                      : null;
                  const diff =
                    fisicoNum !== null ? fisicoNum - f.control_interno : null;

                  return (
                    <tr key={f.articulo_id} className="hover:bg-zinc-50">
                      <td className="px-3 py-2.5 font-mono font-extrabold text-zinc-900 align-top whitespace-nowrap border-r border-zinc-200">
                        <Link
                          href={`/inventario/${f.articulo_id}`}
                          className="hover:text-[#E00010]"
                        >
                          {f.codigo_base}
                        </Link>
                      </td>
                      <td className="px-3 py-2.5 align-top border-r border-zinc-200">
                        <p className="font-semibold text-zinc-900">
                          {f.descripcion}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px]">
                          {f.ubicacion && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-semibold">
                              <MapPin className="w-2.5 h-2.5" />
                              {f.ubicacion}
                            </span>
                          )}
                          {f.movimientos_semana > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-700 font-semibold">
                              {f.movimientos_semana} mov. ({f.unidades_salidas} sal. / {f.unidades_entradas} ent.)
                            </span>
                          )}
                          {f.tiene_pendiente && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-bold">
                              Pendiente: {f.pendientes_detalle}
                            </span>
                          )}
                          {f.es_negativo && (
                            <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-800 font-bold">
                              Negativo
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-center align-middle border-r-2 border-red-200">
                        <span
                          className={`text-sm font-extrabold tabular-nums ${
                            f.control_interno < 0
                              ? "text-red-700"
                              : "text-zinc-900"
                          }`}
                        >
                          {f.control_interno}
                        </span>
                      </td>
                      <td className="px-2 py-2 align-middle border-r-2 border-red-200">
                        <div className="flex flex-col items-center gap-1">
                          <input
                            type="number"
                            value={man.fisico}
                            onChange={(e) =>
                              actualizarEntrada(f.articulo_id, {
                                fisico: e.target.value,
                              })
                            }
                            placeholder="—"
                            className="w-20 px-2 py-1 text-center text-xs font-bold bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E00010] focus:bg-white"
                          />
                          {diff !== null && (
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                                diff === 0
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-red-100 text-red-800"
                              }`}
                            >
                              {diff === 0
                                ? "OK"
                                : diff > 0
                                  ? `+${diff}`
                                  : `${diff}`}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-2 py-2 text-center align-middle border-r-2 border-red-200">
                        <input
                          type="number"
                          value={man.profit}
                          onChange={(e) =>
                            actualizarEntrada(f.articulo_id, {
                              profit: e.target.value,
                            })
                          }
                          placeholder="—"
                          className="w-20 px-2 py-1 text-center text-xs font-bold bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E00010] focus:bg-white"
                        />
                      </td>
                      <td className="px-2 py-2 align-middle">
                        <input
                          type="text"
                          value={man.observacion}
                          onChange={(e) =>
                            actualizarEntrada(f.articulo_id, {
                              observacion: e.target.value,
                            })
                          }
                          placeholder={
                            f.tiene_pendiente
                              ? `Pend.: ${f.pendientes_detalle}`
                              : "Nota / diferencia…"
                          }
                          className="w-full px-2.5 py-1 text-xs bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E00010] focus:bg-white"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
