"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  PieChart,
  TrendingUp,
  AlertTriangle,
  PackageX,
  ArrowUpRight,
  Activity,
  FileSpreadsheet,
  FileText,
  Users,
  Calendar,
  Loader2,
  Search,
  Sparkles,
  ChevronRight,
  MapPin,
  ClipboardCheck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { agruparAlmacenesPorSede, type SedeAsignada } from "@/lib/sedes";
import type { AlmacenBasico } from "@/modules/inventario/types";
import { exportarReporteExcel, exportarReportePdf } from "../exportadores";
import type {
  CategoriaDistribucionId,
  EstadisticasInventario,
  MovimientoExportRow,
  SolicitudExportRow,
} from "../types";
import {
  ESTILO_CATEGORIA,
  GraficaPastelInventario,
} from "./GraficaPastelInventario";
import { GraficaEvolucionSalidas } from "./GraficaEvolucionSalidas";
import { ConteoSemanalTab } from "./ConteoSemanalTab";

interface ReportesViewProps {
  almacenes: AlmacenBasico[];
  statsIniciales: EstadisticasInventario;
  sedeUsuario?: SedeAsignada;
}

type PresetPeriodo = "todo" | "7d" | "30d" | "90d" | "anio" | "custom";

function isoDesdeHaceDias(dias: number): string {
  const d = new Date();
  d.setDate(d.getDate() - dias);
  return d.toISOString().slice(0, 10);
}

function hoyIso(): string {
  return new Date().toISOString().slice(0, 10);
}

const ETIQUETA_PRESET: Record<PresetPeriodo, string> = {
  todo: "Histórico completo",
  "7d": "Últimos 7 días",
  "30d": "Últimos 30 días",
  "90d": "Últimos 90 días",
  anio: "Año en curso",
  custom: "Rango personalizado",
};

export function ReportesView({
  almacenes,
  statsIniciales,
  sedeUsuario = "TODAS",
}: ReportesViewProps) {
  const [pestana, setPestana] = useState<"panel" | "conteo">("panel");
  const [stats, setStats] = useState<EstadisticasInventario>(statsIniciales);
  const [preset, setPreset] = useState<PresetPeriodo>("todo");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [almacenId, setAlmacenId] = useState("");
  const [cargando, setCargando] = useState(false);
  const [exportandoExcel, setExportandoExcel] = useState(false);
  const [exportandoPdf, setExportandoPdf] = useState(false);

  // Categoría activa de la gráfica de pastel y del explorador
  const [categoriaActiva, setCategoriaActiva] =
    useState<CategoriaDistribucionId>(
      statsIniciales.resumen.negativos > 0 ? "negativos" : "rotacion_activa"
    );
  const [busquedaExplorador, setBusquedaExplorador] = useState("");
  const [limiteExplorador, setLimiteExplorador] = useState(25);
  const [tabAlertas, setTabAlertas] = useState<"bajo" | "negativo" | "agotado">(
    "bajo"
  );

  const exploradorRef = useRef<HTMLDivElement | null>(null);

  async function recargarEstadisticas(params: {
    desdeIso: string;
    hastaIso: string;
    almId: string;
  }) {
    setCargando(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc(
        "obtener_estadisticas_inventario",
        {
          p_desde: params.desdeIso ? `${params.desdeIso}T00:00:00-04:00` : undefined,
          p_hasta: params.hastaIso ? `${params.hastaIso}T23:59:59-04:00` : undefined,
          p_almacen_id: params.almId || undefined,
        }
      );
      if (!error && data) {
        setStats(data as unknown as EstadisticasInventario);
      }
    } finally {
      setCargando(false);
    }
  }

  function aplicarPreset(nuevo: PresetPeriodo) {
    setPreset(nuevo);
    let d = "";
    let h = "";
    if (nuevo === "7d") {
      d = isoDesdeHaceDias(7);
      h = hoyIso();
    } else if (nuevo === "30d") {
      d = isoDesdeHaceDias(30);
      h = hoyIso();
    } else if (nuevo === "90d") {
      d = isoDesdeHaceDias(90);
      h = hoyIso();
    } else if (nuevo === "anio") {
      d = `${new Date().getFullYear()}-01-01`;
      h = hoyIso();
    } else if (nuevo === "custom") {
      d = desde || isoDesdeHaceDias(30);
      h = hasta || hoyIso();
    }
    setDesde(d);
    setHasta(h);
    void recargarEstadisticas({ desdeIso: d, hastaIso: h, almId: almacenId });
  }

  function cambiarAlmacen(nuevoAlmacen: string) {
    setAlmacenId(nuevoAlmacen);
    void recargarEstadisticas({
      desdeIso: desde,
      hastaIso: hasta,
      almId: nuevoAlmacen,
    });
  }

  function seleccionarCategoria(id: CategoriaDistribucionId, irAlExplorador = false) {
    setCategoriaActiva(id);
    setLimiteExplorador(25);
    if (irAlExplorador && exploradorRef.current) {
      exploradorRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  const etiquetaPeriodo =
    preset === "custom" && (desde || hasta)
      ? `${desde || "Inicio"} a ${hasta || "Hoy"}`
      : ETIQUETA_PRESET[preset];

  const etiquetaAlmacen = useMemo(() => {
    if (!almacenId) return "Todos los almacenes";
    const al = almacenes.find((a) => a.id === almacenId);
    return al ? `${al.codigo} · ${al.nombre}` : "Almacén";
  }, [almacenId, almacenes]);

  const r = stats.resumen;

  // Diagnóstico Estratégico Gerencial (dinámico tal cual H15:H18 del Panel de Control)
  const diagnostico = useMemo(() => {
    const total = Math.max(r.total_articulos, 1);
    const pctEstancado = ((r.stock_estancado / total) * 100).toFixed(1);
    const pctAgotado = ((r.agotados / total) * 100).toFixed(1);
    const pctActivo = ((r.rotacion_activa / total) * 100).toFixed(1);

    const negativosLista = stats.explorador
      .filter((e) => e.categoria_id === "negativos")
      .slice(0, 6);

    return {
      pctEstancado,
      pctAgotado,
      pctActivo,
      negativosLista,
    };
  }, [r, stats.explorador]);

  // Explorador filtrado por categoría activa del gráfico de pastel + búsqueda local
  const infoCategoriaActiva = useMemo(
    () =>
      stats.distribucion.find((d) => d.id === categoriaActiva) ??
      stats.distribucion[0] ??
      null,
    [stats.distribucion, categoriaActiva]
  );

  const itemsExplorador = useMemo(() => {
    const q = busquedaExplorador.trim().toLowerCase();
    return stats.explorador.filter((it) => {
      if (it.categoria_id !== categoriaActiva) return false;
      if (!q) return true;
      return (
        it.codigo_base.toLowerCase().includes(q) ||
        it.descripcion.toLowerCase().includes(q) ||
        it.ubicacion.toLowerCase().includes(q)
      );
    });
  }, [stats.explorador, categoriaActiva, busquedaExplorador]);

  // Top 10 rotación y frecuencia
  const top10Cantidad = stats.top_cantidad.slice(0, 10);
  const top10Frecuencia = stats.top_frecuencia.slice(0, 10);
  const maxFreq = Math.max(1, ...top10Frecuencia.map((t) => t.frecuencia));

  // Análisis Frecuencia vs Volumen (dinámico tal cual B51:B54)
  const analisisFreqVol = useMemo(() => {
    const f1 = top10Frecuencia[0];
    const f2 = top10Frecuencia[1];
    const c1 = top10Cantidad[0];
    if (!f1 || !c1) return [];

    const lineas: string[] = [];
    if (f2) {
      lineas.push(
        `${f1.codigo_base} y ${f2.codigo_base} lideran en recurrencia de despachos (${f1.frecuencia} y ${f2.frecuencia} operaciones), siendo repuestos clave de alta rotación en mostrador.`
      );
    } else {
      lineas.push(
        `${f1.codigo_base} lidera la frecuencia con ${f1.frecuencia} operaciones en el período.`
      );
    }

    const ratioC1 =
      c1.frecuencia > 0 ? (c1.unidades_salida / c1.frecuencia).toFixed(1) : "0";
    lineas.push(
      `${c1.codigo_base} encabeza el volumen con ${c1.unidades_salida} unidades (${(
        c1.pct_total ?? 0
      ).toFixed(1)}% del total), promediando ${ratioC1} u. por despacho.`
    );

    if (f1.codigo_base !== c1.codigo_base) {
      lineas.push(
        `Separar frecuencia (${f1.codigo_base}) de volumen (${c1.codigo_base}) permite priorizar stock de mostrador para repuestos recurrentes y planificación de kits/lotes para alto volumen.`
      );
    }
    return lineas;
  }, [top10Cantidad, top10Frecuencia]);

  const alertasFiltradas = useMemo(
    () => stats.alertas.filter((a) => a.tipo_alerta === tabAlertas),
    [stats.alertas, tabAlertas]
  );

  async function manejarExportarPdf() {
    setExportandoPdf(true);
    try {
      await exportarReportePdf(
        stats,
        etiquetaPeriodo,
        etiquetaAlmacen,
        desde || undefined,
        hasta || undefined
      );
    } finally {
      setExportandoPdf(false);
    }
  }

  async function manejarExportarExcel() {
    setExportandoExcel(true);
    try {
      const supabase = createClient();

      // Cargar detalle de movimientos activos del período (salidas, entradas, traslados, ajustes)
      let movQuery = supabase
        .from("movimientos")
        .select(
          `
          fecha,
          tipo,
          correlativo_profit,
          nota,
          almacen_origen:almacenes!movimientos_almacen_origen_id_fkey(codigo),
          almacen_destino:almacenes!movimientos_almacen_destino_id_fkey(codigo),
          cliente:clientes(nombre),
          movimientos_detalle(
            cantidad,
            stock_anterior,
            stock_nuevo,
            articulo:articulos(codigo_base, descripcion)
          )
        `
        )
        .eq("estado", "activo")
        .order("fecha", { ascending: false })
        .limit(600);

      if (desde) {
        movQuery = movQuery.gte("fecha", `${desde}T00:00:00-04:00`);
      }
      if (hasta) {
        movQuery = movQuery.lte("fecha", `${hasta}T23:59:59-04:00`);
      }
      if (almacenId) {
        movQuery = movQuery.or(
          `almacen_origen_id.eq.${almacenId},almacen_destino_id.eq.${almacenId}`
        );
      }

      // Cargar solicitudes de traslado y ajuste
      let solQuery = supabase
        .from("solicitudes")
        .select(
          `
          fecha,
          correlativo,
          tipo,
          estado,
          motivo,
          almacen_origen:almacenes!solicitudes_almacen_origen_id_fkey(codigo),
          almacen_destino:almacenes!solicitudes_almacen_destino_id_fkey(codigo),
          solicitante:perfiles!solicitudes_solicitado_por_fkey(nombre),
          aprobador:perfiles!solicitudes_aprobado_por_fkey(nombre),
          solicitudes_detalle(
            cantidad,
            articulo:articulos(codigo_base, descripcion)
          )
        `
        )
        .order("fecha", { ascending: false })
        .limit(300);

      if (desde) {
        solQuery = solQuery.gte("fecha", `${desde}T00:00:00-04:00`);
      }
      if (hasta) {
        solQuery = solQuery.lte("fecha", `${hasta}T23:59:59-04:00`);
      }

      const [{ data: movsRaw }, { data: solsRaw }] = await Promise.all([
        movQuery,
        solQuery,
      ]);

      type RawMov = {
        fecha: string;
        tipo: string;
        correlativo_profit: string;
        nota: string;
        almacen_origen: { codigo: string } | null;
        almacen_destino: { codigo: string } | null;
        cliente: { nombre: string } | null;
        movimientos_detalle: {
          cantidad: number;
          stock_anterior: number;
          stock_nuevo: number;
          articulo: { codigo_base: string; descripcion: string } | null;
        }[];
      };

      const movsExport: MovimientoExportRow[] = [];
      for (const m of (movsRaw ?? []) as unknown as RawMov[]) {
        const fechaTxt = new Date(m.fecha).toLocaleString("es-VE");
        for (const d of m.movimientos_detalle ?? []) {
          movsExport.push({
            fecha: fechaTxt,
            tipo: m.tipo,
            correlativo_profit: m.correlativo_profit ?? "",
            almacen_origen: m.almacen_origen?.codigo ?? "",
            almacen_destino: m.almacen_destino?.codigo ?? "",
            cliente: m.cliente?.nombre ?? "",
            codigo_base: d.articulo?.codigo_base ?? "—",
            descripcion: d.articulo?.descripcion ?? "—",
            cantidad: d.cantidad,
            stock_anterior: d.stock_anterior,
            stock_nuevo: d.stock_nuevo,
            nota: m.nota ?? "",
          });
        }
      }

      type RawSol = {
        fecha: string;
        correlativo: string;
        tipo: string;
        estado: string;
        motivo: string;
        almacen_origen: { codigo: string } | null;
        almacen_destino: { codigo: string } | null;
        solicitante: { nombre: string } | null;
        aprobador: { nombre: string } | null;
        solicitudes_detalle: {
          cantidad: number;
          articulo: { codigo_base: string; descripcion: string } | null;
        }[];
      };

      const solsExport: SolicitudExportRow[] = [];
      for (const s of (solsRaw ?? []) as unknown as RawSol[]) {
        const fechaTxt = new Date(s.fecha).toLocaleString("es-VE");
        for (const d of s.solicitudes_detalle ?? []) {
          solsExport.push({
            fecha: fechaTxt,
            correlativo: s.correlativo,
            tipo: s.tipo,
            estado: s.estado,
            almacen_origen: s.almacen_origen?.codigo ?? "",
            almacen_destino: s.almacen_destino?.codigo ?? "",
            codigo_base: d.articulo?.codigo_base ?? "—",
            descripcion: d.articulo?.descripcion ?? "—",
            cantidad: d.cantidad,
            motivo: s.motivo ?? "",
            solicitado_por: s.solicitante?.nombre ?? "Usuario",
            resuelto_por: s.aprobador?.nombre ?? "Pendiente",
          });
        }
      }

      await exportarReporteExcel(
        stats,
        etiquetaPeriodo,
        etiquetaAlmacen,
        movsExport,
        solsExport
      );
    } finally {
      setExportandoExcel(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Encabezado */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-[#E00010]" />
            Panel de Control Gerencial de Inventario
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 mt-0.5">
            Distribución interactiva del catálogo, evolución de salidas, rankings de rotación y diagnóstico estratégico en tiempo real.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-white border border-zinc-200 p-1 gap-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setPestana("panel")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition cursor-pointer ${
                pestana === "panel"
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Panel Gerencial</span>
            </button>
            <button
              type="button"
              onClick={() => setPestana("conteo")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition cursor-pointer ${
                pestana === "conteo"
                  ? "bg-[#E00010] text-white"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Conteo Físico Semanal</span>
            </button>
          </div>

          {pestana === "panel" && (
            <>
              <button
                type="button"
                disabled={exportandoExcel}
                onClick={manejarExportarExcel}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-800 hover:border-emerald-600 hover:text-emerald-700 disabled:opacity-50 transition cursor-pointer"
              >
                {exportandoExcel ? (
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                ) : (
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                )}
                <span>{exportandoExcel ? "Generando Excel..." : "Exportar Excel"}</span>
              </button>

              <button
                type="button"
                disabled={exportandoPdf}
                onClick={manejarExportarPdf}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-900 text-white text-xs font-semibold hover:bg-zinc-800 disabled:opacity-50 transition cursor-pointer"
              >
                {exportandoPdf ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FileText className="w-4 h-4 text-[#E00010]" />
                )}
                <span>Exportar PDF</span>
              </button>
            </>
          )}
        </div>
      </div>

      {pestana === "conteo" ? (
        <ConteoSemanalTab almacenes={almacenes} sedeUsuario={sedeUsuario} />
      ) : (
        <>

      {/* Barra de Intervalo de Tiempo + Almacén */}
      <div className="bg-white rounded-2xl border border-zinc-200 p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-500 mr-1">
              <Calendar className="w-3.5 h-3.5" />
              Intervalo:
            </span>
            {(
              [
                { id: "todo", label: "Histórico" },
                { id: "7d", label: "7 días" },
                { id: "30d", label: "30 días" },
                { id: "90d", label: "90 días" },
                { id: "anio", label: "Este año" },
                { id: "custom", label: "Personalizado" },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => aplicarPreset(p.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                  preset === p.id
                    ? "bg-[#E00010] text-white border-[#E00010]"
                    : "bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-50"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={almacenId}
              onChange={(e) => cambiarAlmacen(e.target.value)}
              className="rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-medium bg-white focus:outline-none focus:border-[#E00010]"
            >
              <option value="">Todos los almacenes (S01 + S02)</option>
              {(() => {
                const { s01, s02 } = agruparAlmacenesPorSede(almacenes);
                return (
                  <>
                    {s01.length > 0 && (
                      <optgroup label="Sede Principal (S01)">
                        {s01.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.codigo} · {a.nombre}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {s02.length > 0 && (
                      <optgroup label="Sucursal 2 (S02)">
                        {s02.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.codigo} · {a.nombre}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </>
                );
              })()}
            </select>

            {cargando && (
              <span className="inline-flex items-center gap-1.5 text-xs text-[#E00010] font-semibold">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Actualizando...
              </span>
            )}
          </div>
        </div>

        {/* Fechas personalizadas */}
        {preset === "custom" && (
          <div className="flex flex-wrap items-end gap-2.5 pt-2 border-t border-zinc-100">
            <div>
              <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
                Desde
              </label>
              <input
                type="date"
                value={desde}
                onChange={(e) => setDesde(e.target.value)}
                className="rounded-xl border border-zinc-200 px-3 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
                Hasta
              </label>
              <input
                type="date"
                value={hasta}
                onChange={(e) => setHasta(e.target.value)}
                className="rounded-xl border border-zinc-200 px-3 py-1.5 text-xs"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                recargarEstadisticas({
                  desdeIso: desde,
                  hastaIso: hasta,
                  almId: almacenId,
                })
              }
              className="px-4 py-1.5 rounded-xl bg-zinc-900 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer"
            >
              Aplicar rango
            </button>
          </div>
        )}
      </div>

      {/* 4 KPIs Principales (estilo Panel de Control Gerencial) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-zinc-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-500">
            <span>UNIDADES SALIENTES</span>
            <ArrowUpRight className="w-4 h-4 text-[#E00010]" />
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-zinc-900 mt-1.5 tabular-nums">
            {r.unidades_salidas.toLocaleString("es-VE")}
          </p>
          <p className="text-[11px] text-zinc-500 mt-1">
            Entradas: <strong className="text-emerald-700">+{r.unidades_entradas.toLocaleString("es-VE")}</strong> u. · {etiquetaPeriodo}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-zinc-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-500">
            <span>TOTAL MOVIMIENTOS</span>
            <Activity className="w-4 h-4 text-blue-600" />
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-zinc-900 mt-1.5 tabular-nums">
            {r.movimientos_periodo.toLocaleString("es-VE")}
          </p>
          <p className="text-[11px] text-zinc-500 mt-1">
            Stock actual: <strong className="text-zinc-800">{r.unidades_totales.toLocaleString("es-VE")}</strong> u. ({r.total_articulos} art.)
          </p>
        </div>

        <button
          type="button"
          onClick={() => seleccionarCategoria("agotados", true)}
          className="bg-white rounded-2xl border border-orange-200/90 p-4 text-left hover:border-orange-400 transition cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-orange-700">
            <span>ARTÍCULOS AGOTADOS</span>
            <PackageX className="w-4 h-4 text-orange-500" />
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-orange-600 mt-1.5 tabular-nums">
            {r.agotados.toLocaleString("es-VE")}
          </p>
          <p className="text-[11px] text-zinc-500 mt-1">
            {r.agotados_con_demanda} con demanda histórica · Ver listado →
          </p>
        </button>

        <button
          type="button"
          onClick={() => seleccionarCategoria("negativos", true)}
          className={`rounded-2xl border p-4 text-left transition cursor-pointer ${
            r.negativos > 0
              ? "bg-red-50/70 border-red-300 hover:border-[#E00010]"
              : "bg-white border-zinc-200 hover:border-zinc-300"
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#E00010]">
            <span>STOCK EN NEGATIVO</span>
            <AlertTriangle className="w-4 h-4 text-[#E00010]" />
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-[#E00010] mt-1.5 tabular-nums">
            {r.negativos.toLocaleString("es-VE")}
          </p>
          <p className="text-[11px] text-zinc-600 mt-1">
            {r.negativos > 0
              ? "Inconsistencias críticas · Auditar →"
              : "Sin inconsistencias negativas"}
          </p>
        </button>
      </div>

      {/* BLOQUE 1: Distribución del Estado del Inventario (Gráfica de Pastel a ancho completo) */}
      <div className="bg-white rounded-2xl border border-zinc-200 p-4 sm:p-6 space-y-5 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-zinc-900 flex items-center gap-2">
              <PieChart className="w-4 h-4 text-[#E00010]" />
              Distribución del Estado del Inventario
            </h2>
            <p className="text-xs text-zinc-500">
              Interactiva según el intervalo seleccionado ({etiquetaPeriodo}). Haz clic en cualquier sección para filtrar el explorador inferior.
            </p>
          </div>
          <span className="text-xs px-3 py-1 rounded-full bg-zinc-100 text-zinc-700 font-semibold whitespace-nowrap">
            {r.total_articulos} artículos · 100% cobertura
          </span>
        </div>

        <GraficaPastelInventario
          distribucion={stats.distribucion}
          totalArticulos={r.total_articulos}
          categoriaActiva={categoriaActiva}
          onSeleccionar={(id) => seleccionarCategoria(id, false)}
        />

        {/* Diagnóstico Estratégico Gerencial (banda horizontal limpia de 3 columnas) */}
        <div className="bg-zinc-900 text-white rounded-2xl p-4 sm:p-5 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-red-400 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4" />
            Diagnóstico Estratégico Gerencial
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-zinc-200 leading-relaxed">
            <div className="bg-zinc-800/80 rounded-xl p-3 border border-zinc-700/60">
              <p className="text-[11px] font-bold text-amber-300 uppercase mb-1">
                Rotación vs. Estancamiento
              </p>
              <p>
                <strong className="text-white">{diagnostico.pctEstancado}%</strong> del catálogo no registra salidas en este intervalo (
                <strong className="text-amber-300">{r.stock_estancado} estancados</strong>), frente a{" "}
                <strong className="text-emerald-400">{diagnostico.pctActivo}% activos</strong> ({r.rotacion_activa} art.).
              </p>
            </div>

            <div className="bg-zinc-800/80 rounded-xl p-3 border border-zinc-700/60">
              <p className="text-[11px] font-bold text-orange-300 uppercase mb-1">
                Riesgo por Agotados
              </p>
              <p>
                Se detectan{" "}
                <strong className="text-orange-300">{r.agotados} artículos agotados</strong> (
                {diagnostico.pctAgotado}% del catálogo)
                {r.agotados_con_demanda > 0
                  ? `, con ${r.agotados_con_demanda} de ellos con demanda histórica.`
                  : "."}
              </p>
            </div>

            <div className="bg-zinc-800/80 rounded-xl p-3 border border-zinc-700/60">
              <p className="text-[11px] font-bold text-red-400 uppercase mb-1">
                Inconsistencias Críticas
              </p>
              {diagnostico.negativosLista.length > 0 ? (
                <p>
                  Alerta inmediata en:{" "}
                  <strong className="text-red-300">
                    {diagnostico.negativosLista
                      .map((n) => `${n.codigo_base} (${n.stock_actual})`)
                      .join(", ")}
                  </strong>
                  {r.negativos > diagnostico.negativosLista.length
                    ? ` y ${r.negativos - diagnostico.negativosLista.length} más.`
                    : "."}
                </p>
              ) : (
                <p className="text-emerald-300">
                  Sin artículos en stock negativo. El saldo actual no presenta inconsistencias críticas.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* BLOQUE 2: Evolución de Salidas por Ventas (ancho completo y legible) */}
      <div className="bg-white rounded-2xl border border-zinc-200 p-4 sm:p-6 overflow-hidden">
        <GraficaEvolucionSalidas
          serieDiaria={stats.serie_diaria}
          serieSemanal={stats.serie_semanal}
          serieMensual={stats.serie_mensual}
        />
      </div>

      {/* EXPLORADOR DETALLADO DE INVENTARIO SEGÚN DISTRIBUCIÓN (sincronizado con el Pastel) */}
      <div
        ref={exploradorRef}
        className="bg-white rounded-2xl border border-zinc-200 overflow-hidden"
      >
        <div className="p-4 sm:p-5 border-b border-zinc-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-zinc-900">
              Explorador Detallado según Distribución del Pastel
            </h2>
            {infoCategoriaActiva && (
              <p className="text-xs text-zinc-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                <span>Categoría activa:</span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                    ESTILO_CATEGORIA[infoCategoriaActiva.id].badge
                  }`}
                >
                  {infoCategoriaActiva.categoria} ({itemsExplorador.length})
                </span>
                <span>· Acción: {infoCategoriaActiva.accion}</span>
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Selector rápido de categoría */}
            <div className="flex flex-wrap items-center gap-1">
              {stats.distribucion.map((d) => {
                const est = ESTILO_CATEGORIA[d.id];
                const activa = categoriaActiva === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => seleccionarCategoria(d.id, false)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                      activa
                        ? "bg-zinc-900 text-white border-zinc-900"
                        : "bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-50"
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: est.color }}
                    />
                    <span>{est.textoCorto}</span>
                    <span className="opacity-75">({d.articulos})</span>
                  </button>
                );
              })}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={busquedaExplorador}
                onChange={(e) => {
                  setBusquedaExplorador(e.target.value);
                  setLimiteExplorador(25);
                }}
                placeholder="Filtrar código o descripción..."
                className="pl-8 pr-3 py-1.5 rounded-xl border border-zinc-200 text-xs w-52 focus:outline-none focus:border-[#E00010]"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-zinc-50 border-b border-zinc-200 text-zinc-600">
                <th className="text-left px-3.5 py-2.5 font-semibold">Código</th>
                <th className="text-left px-3 py-2.5 font-semibold">Descripción</th>
                <th className="text-left px-3 py-2.5 font-semibold hidden md:table-cell">
                  Ubicación
                </th>
                <th className="text-right px-3 py-2.5 font-semibold">Stock Actual</th>
                <th className="text-right px-3 py-2.5 font-semibold">
                  Salidas ({etiquetaPeriodo === "Histórico completo" ? "Hist." : "Período"})
                </th>
                <th className="text-left px-3 py-2.5 font-semibold hidden lg:table-cell">
                  Acción Recomendada
                </th>
                <th className="px-2 py-2.5 w-8" />
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {itemsExplorador.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-zinc-400">
                    No hay artículos en esta categoría con el filtro actual.
                  </td>
                </tr>
              ) : (
                itemsExplorador.slice(0, limiteExplorador).map((item) => (
                  <tr key={item.articulo_id} className="hover:bg-zinc-50">
                    <td className="px-3.5 py-2.5 font-mono font-bold text-zinc-900 whitespace-nowrap">
                      <Link
                        href={`/inventario/${item.articulo_id}`}
                        className="hover:text-[#E00010]"
                      >
                        {item.codigo_base}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 text-zinc-700 max-w-md truncate">
                      {item.descripcion}
                    </td>
                    <td className="px-3 py-2.5 hidden md:table-cell whitespace-nowrap">
                      {item.ubicacion ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[11px] font-medium">
                          <MapPin className="w-3 h-3" />
                          {item.ubicacion}
                        </span>
                      ) : (
                        <span className="text-zinc-400">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right font-extrabold tabular-nums whitespace-nowrap">
                      <span
                        className={
                          item.stock_actual < 0
                            ? "text-[#E00010]"
                            : item.stock_actual === 0
                              ? "text-orange-600"
                              : "text-zinc-900"
                        }
                      >
                        {item.stock_actual} {item.unidad}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-zinc-700 tabular-nums whitespace-nowrap">
                      {item.salidas_periodo} u.
                      {item.frecuencia_periodo > 0 && (
                        <span className="text-[10px] text-zinc-400 ml-1">
                          ({item.frecuencia_periodo}×)
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-zinc-500 hidden lg:table-cell">
                      {infoCategoriaActiva?.accion ?? "—"}
                    </td>
                    <td className="px-2 py-2.5 text-right">
                      <Link
                        href={`/inventario/${item.articulo_id}`}
                        className="text-zinc-400 hover:text-[#E00010]"
                        title="Abrir ficha"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {itemsExplorador.length > limiteExplorador && (
          <div className="p-3 bg-zinc-50 border-t border-zinc-200 text-center">
            <button
              type="button"
              onClick={() => setLimiteExplorador((n) => n + 40)}
              className="text-xs font-semibold text-[#E00010] hover:underline cursor-pointer"
            >
              Mostrar más ({itemsExplorador.length - limiteExplorador} restantes)
            </button>
          </div>
        )}
      </div>

      {/* RANKINGS: Top 10 Mayor Rotación (Unidades) vs Top 10 Mayor Frecuencia */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Top 10 Cantidad */}
        <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
          <div className="px-4 py-3.5 border-b border-zinc-200 flex items-center justify-between">
            <h2 className="text-sm font-bold text-zinc-900 flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-[#E00010]" />
              Top 10 Mayor Rotación (Unidades)
            </h2>
            <span className="text-[11px] text-zinc-500">% del volumen total</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-zinc-50 border-b border-zinc-200 text-zinc-500">
                  <th className="px-3 py-2 text-center w-8">#</th>
                  <th className="px-2 py-2 text-left">Artículo</th>
                  <th className="px-2 py-2 text-right">Unid.</th>
                  <th className="px-2 py-2 text-right">% Total</th>
                  <th className="px-3 py-2 text-right">Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {top10Cantidad.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-zinc-400">
                      Sin salidas en este intervalo.
                    </td>
                  </tr>
                ) : (
                  top10Cantidad.map((t, idx) => (
                    <tr key={t.articulo_id} className="hover:bg-zinc-50">
                      <td className="px-3 py-2 text-center font-bold text-zinc-400">
                        {idx + 1}
                      </td>
                      <td className="px-2 py-2 min-w-0">
                        <Link
                          href={`/inventario/${t.articulo_id}`}
                          className="font-mono font-bold text-zinc-900 hover:text-[#E00010]"
                        >
                          {t.codigo_base}
                        </Link>
                        <p className="text-[11px] text-zinc-500 truncate max-w-[240px]">
                          {t.descripcion}
                        </p>
                      </td>
                      <td className="px-2 py-2 text-right font-extrabold text-[#E00010] tabular-nums">
                        {t.unidades_salida}
                      </td>
                      <td className="px-2 py-2 text-right text-zinc-600 font-semibold tabular-nums">
                        {(t.pct_total ?? 0).toFixed(1)}%
                      </td>
                      <td className="px-3 py-2 text-right font-semibold text-zinc-800 tabular-nums">
                        {t.stock_actual}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Top 10 Frecuencia con barras horizontales (como chart2 del Excel) */}
        <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden flex flex-col">
          <div className="px-4 py-3.5 border-b border-zinc-200 flex items-center justify-between">
            <h2 className="text-sm font-bold text-zinc-900 flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-blue-600" />
              Top 10 Frecuencia de Salidas
            </h2>
            <span className="text-[11px] text-zinc-500">Nro. de despachos</span>
          </div>

          <div className="p-4 space-y-2.5 flex-1">
            {top10Frecuencia.length === 0 ? (
              <p className="text-xs text-zinc-400 text-center py-6">
                Sin salidas registradas en este intervalo.
              </p>
            ) : (
              top10Frecuencia.map((t, idx) => {
                const anchoPct = Math.max(8, (t.frecuencia / maxFreq) * 100);
                return (
                  <div key={t.articulo_id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[11px] font-bold text-zinc-400 w-4">
                          {idx + 1}
                        </span>
                        <Link
                          href={`/inventario/${t.articulo_id}`}
                          className="font-mono font-bold text-zinc-900 hover:text-[#E00010] shrink-0"
                        >
                          {t.codigo_base}
                        </Link>
                        <span className="text-[11px] text-zinc-500 truncate">
                          {t.descripcion}
                        </span>
                      </div>
                      <span className="font-bold text-zinc-900 shrink-0 tabular-nums">
                        {t.frecuencia}×{" "}
                        <span className="text-[10px] font-normal text-zinc-500">
                          ({(t.pct_salidas ?? 0).toFixed(1)}%)
                        </span>
                      </span>
                    </div>
                    <div className="h-2 bg-zinc-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-600 rounded-full transition-all duration-300"
                        style={{ width: `${anchoPct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {analisisFreqVol.length > 0 && (
            <div className="px-4 py-3 bg-blue-50/60 border-t border-blue-100 space-y-1">
              <p className="text-[11px] font-bold text-blue-900 uppercase tracking-wide">
                Análisis Estratégico: Frecuencia vs Volumen
              </p>
              {analisisFreqVol.map((linea, i) => (
                <p key={i} className="text-[11px] text-blue-900/80 leading-snug">
                  • {linea}
                </p>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* PIE: Top Clientes + Alertas de Stock Mínimo */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Top Clientes */}
        <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden min-w-0">
          <div className="px-4 py-3.5 border-b border-zinc-200 flex items-center justify-between">
            <h2 className="text-sm font-bold text-zinc-900 flex items-center gap-1.5">
              <Users className="w-4 h-4 text-[#E00010]" />
              Top Clientes ({etiquetaPeriodo})
            </h2>
          </div>

          {stats.top_clientes.length === 0 ? (
            <p className="p-6 text-center text-xs text-zinc-400">
              No hay salidas asociadas a clientes en este intervalo.
            </p>
          ) : (
            <div className="divide-y divide-zinc-100">
              {stats.top_clientes.map((c, idx) => (
                <div
                  key={c.cliente_id}
                  className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-zinc-900 truncate">
                      <span className="text-zinc-400 mr-1.5">{idx + 1}.</span>
                      {c.nombre}
                    </p>
                    {c.rif_cedula && (
                      <p className="text-[11px] text-zinc-400">{c.rif_cedula}</p>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-bold text-zinc-900">{c.despachos} desp.</p>
                    <p className="text-[11px] text-zinc-500">{c.unidades} u.</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Alertas por Almacén (Bajo mínimo / Negativos / Agotados) */}
        <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden min-w-0">
          <div className="px-4 py-3 border-b border-zinc-200 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-zinc-900 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              Alertas por Almacén (Mínimos y Críticos)
            </h2>
            <div className="flex items-center gap-1">
              {(
                [
                  { id: "bajo", label: `Bajo mín. (${r.bajo_minimo})` },
                  { id: "negativo", label: `Negativos (${r.negativos})` },
                  { id: "agotado", label: `Agotados (${r.agotados})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTabAlertas(t.id)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer ${
                    tabAlertas === t.id
                      ? "bg-zinc-900 text-white border-zinc-900"
                      : "bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-50"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-zinc-50 border-b border-zinc-200 text-zinc-500">
                <tr>
                  <th className="text-left px-3 py-2 font-semibold">Código</th>
                  <th className="text-left px-2 py-2 font-semibold">Descripción</th>
                  <th className="text-left px-2 py-2 font-semibold">Alm.</th>
                  <th className="text-right px-2 py-2 font-semibold">Stock</th>
                  <th className="text-right px-3 py-2 font-semibold">Mín.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {alertasFiltradas.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-zinc-400">
                      {tabAlertas === "bajo"
                        ? "Ningún artículo por debajo de su stock mínimo configurado."
                        : "Sin alertas en esta categoría."}
                    </td>
                  </tr>
                ) : (
                  alertasFiltradas.slice(0, 60).map((a, idx) => (
                    <tr
                      key={`${a.articulo_id}-${a.almacen_codigo}-${idx}`}
                      className="hover:bg-zinc-50"
                    >
                      <td className="px-3 py-2 font-mono font-bold text-zinc-900 whitespace-nowrap">
                        <Link
                          href={`/inventario/${a.articulo_id}`}
                          className="hover:text-[#E00010]"
                        >
                          {a.codigo_base}
                        </Link>
                      </td>
                      <td className="px-2 py-2 text-zinc-700 truncate max-w-[230px]">
                        {a.descripcion}
                      </td>
                      <td className="px-2 py-2 text-zinc-500 font-semibold">
                        {a.almacen_codigo}
                      </td>
                      <td className="px-2 py-2 text-right font-bold tabular-nums">
                        <span
                          className={
                            a.cantidad < 0
                              ? "text-[#E00010]"
                              : a.cantidad === 0
                                ? "text-orange-600"
                                : "text-amber-700"
                          }
                        >
                          {a.cantidad}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right text-zinc-500 tabular-nums">
                        {a.stock_minimo}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
        </>
      )}
    </div>
  );
}
