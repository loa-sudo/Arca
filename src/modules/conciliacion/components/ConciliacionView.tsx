"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Scale,
  Upload,
  AlertOctagon,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  FileText,
  Save,
  Loader2,
  Search,
  History,
  ExternalLink,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { AlmacenBasico } from "@/modules/inventario/types";
import { guardarConciliacionAction } from "../actions";
import {
  exportarConciliacionExcel,
  exportarConciliacionPdf,
} from "../exportadores";
import { compararProfitConSistema, cumpleCategoria } from "../motor";
import type {
  CategoriaConciliacion,
  ConciliacionGuardadaRow,
  InfoArchivoProfit,
  ItemStockEntrada,
  ResultadoConciliacion,
} from "../types";

interface ConciliacionViewProps {
  almacenes: AlmacenBasico[];
  historialInicial: ConciliacionGuardadaRow[];
  puedeOperar: boolean;
}

type FiltroTabla =
  | "todos"
  | "diferencias"
  | "neg_fiscal"
  | "faltantes"
  | "sobrantes"
  | "agotados"
  | "solo_profit"
  | "solo_sistema"
  | "coinciden";

export function ConciliacionView({
  almacenes,
  historialInicial,
  puedeOperar,
}: ConciliacionViewProps) {
  const router = useRouter();
  const idS011 = useMemo(
    () =>
      almacenes.find((a) => a.codigo.toUpperCase() === "S011")?.id ??
      almacenes[0]?.id ??
      "",
    [almacenes]
  );

  const [almacenId, setAlmacenId] = useState(idS011);
  const [archivoNombre, setArchivoNombre] = useState("");
  const [itemsProfit, setItemsProfit] = useState<ItemStockEntrada[]>([]);
  const [infoProfit, setInfoProfit] = useState<InfoArchivoProfit | null>(null);
  const [ignoradosTexto, setIgnoradosTexto] = useState("");

  const [procesandoArchivo, setProcesandoArchivo] = useState(false);
  const [comparando, setComparando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [exportandoExcel, setExportandoExcel] = useState(false);

  const [resultado, setResultado] = useState<ResultadoConciliacion | null>(
    null
  );
  const [filtro, setFiltro] = useState<FiltroTabla>("todos");
  const [busqueda, setBusqueda] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  async function ejecutarComparacion(
    profitItems: ItemStockEntrada[],
    profitInfo: InfoArchivoProfit,
    targetAlmacenId: string
  ) {
    setComparando(true);
    setErrorMsg(null);
    setOkMsg(null);
    try {
      const supabase = createClient();
      const almObj = almacenes.find((a) => a.id === targetAlmacenId);
      const almacenCodigo = almObj?.codigo ?? "S011";

      const { data: stockRaw, error } = await supabase
        .from("stock_almacen")
        .select(
          `
          cantidad,
          ubicacion,
          stock_minimo,
          articulo:articulos!inner(id, codigo_base, descripcion, unidad, activo)
        `
        )
        .eq("almacen_id", targetAlmacenId)
        .eq("articulo.activo", true);

      if (error) {
        setErrorMsg(`No se pudo leer el stock del almacén: ${error.message}`);
        return;
      }

      type StockJoin = {
        cantidad: number;
        ubicacion: string;
        stock_minimo: number;
        articulo: {
          id: string;
          codigo_base: string;
          descripcion: string;
          unidad: string;
          activo: boolean;
        };
      };

      const itemsSistema: ItemStockEntrada[] = (
        (stockRaw ?? []) as unknown as StockJoin[]
      ).map((s) => ({
        codigo: s.articulo.codigo_base,
        descripcion: s.articulo.descripcion,
        cantidad: s.cantidad,
        almacen: almacenCodigo,
        ubicacion: s.ubicacion ?? "",
        unidad: s.articulo.unidad ?? "UNI",
        articulo_id: s.articulo.id,
        stock_minimo: s.stock_minimo ?? 0,
      }));

      const ignorados = ignoradosTexto
        .split(/[\s,;]+/)
        .map((x) => x.trim())
        .filter(Boolean);

      const comp = compararProfitConSistema({
        itemsProfit: profitItems,
        itemsSistema,
        profitInfo,
        almacenCodigo,
        ignoradosLista: ignorados,
      });

      setResultado(comp);
      setFiltro(
        comp.resumen.negativos_fiscal > 0
          ? "neg_fiscal"
          : comp.resumen.diferencias > 0
            ? "diferencias"
            : "todos"
      );
    } finally {
      setComparando(false);
    }
  }

  async function manejarArchivo(file: File | null) {
    if (!file) return;
    setErrorMsg(null);
    setOkMsg(null);
    setArchivoNombre(file.name);
    setProcesandoArchivo(true);
    try {
      const fd = new FormData();
      fd.append("archivo", file);
      const resp = await fetch("/api/conciliacion/parse-profit", {
        method: "POST",
        body: fd,
      });
      const json = (await resp.json()) as {
        items?: ItemStockEntrada[];
        info?: InfoArchivoProfit;
        error?: string;
      };
      if (!resp.ok || json.error || !json.items || !json.info) {
        setErrorMsg(json.error ?? "No se pudo leer el archivo de Profit.");
        return;
      }

      setItemsProfit(json.items);
      setInfoProfit(json.info);

      // Auto-seleccionar el almacén detectado en el PDF (ej: S011)
      let almObjetivo = almacenId;
      if (json.info.almacen) {
        const encontrado = almacenes.find(
          (a) => a.codigo.toUpperCase() === json.info!.almacen.toUpperCase()
        );
        if (encontrado) {
          almObjetivo = encontrado.id;
          setAlmacenId(encontrado.id);
        }
      }

      if (json.items.length > 0) {
        await ejecutarComparacion(json.items, json.info, almObjetivo);
      } else {
        setResultado(null);
        setErrorMsg(
          json.info.advertencias[0] ??
            "No se encontraron artículos en el archivo."
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Error de red al subir el PDF."
      );
    } finally {
      setProcesandoArchivo(false);
    }
  }

  async function guardarEnHistorial() {
    if (!resultado) return;
    setGuardando(true);
    setErrorMsg(null);
    setOkMsg(null);
    try {
      const negs = resultado.filas
        .filter((f) => f.negativo_fiscal)
        .map((f) => ({
          codigo: f.codigo,
          descripcion: f.descripcion,
          profit_fiscal: f.profit_fiscal ?? 0,
          profit_no_fiscal: f.profit_no_fiscal,
          profit: f.profit,
          sistema: f.sistema,
        }));

      const res = await guardarConciliacionAction({
        almacen_id: almacenId || null,
        fecha_reporte: resultado.profit_info.fecha,
        archivo_nombre: resultado.profit_info.nombre,
        resumen: resultado.resumen,
        negativos_fiscales: negs,
      });
      if (res.error) {
        setErrorMsg(res.error);
        return;
      }
      setOkMsg("Conciliación guardada en el historial de auditoría.");
      router.refresh();
    } finally {
      setGuardando(false);
    }
  }

  const negativosFiscales = useMemo(
    () => (resultado ? resultado.filas.filter((f) => f.negativo_fiscal) : []),
    [resultado]
  );

  const filasFiltradas = useMemo(() => {
    if (!resultado) return [];
    const q = busqueda.trim().toLowerCase();
    return resultado.filas.filter((f) => {
      if (filtro === "diferencias" && f.diferencia === 0) return false;
      if (filtro === "neg_fiscal" && !f.negativo_fiscal) return false;
      if (
        filtro === "faltantes" &&
        !cumpleCategoria(f, "FALTANTE" as CategoriaConciliacion)
      )
        return false;
      if (
        filtro === "sobrantes" &&
        !cumpleCategoria(f, "SOBRANTE" as CategoriaConciliacion)
      )
        return false;
      if (
        filtro === "agotados" &&
        !cumpleCategoria(f, "AGOTADO" as CategoriaConciliacion)
      )
        return false;
      if (filtro === "solo_profit" && f.origen !== "solo_profit") return false;
      if (filtro === "solo_sistema" && f.origen !== "solo_sistema") return false;
      if (filtro === "coinciden" && f.estado !== "COINCIDE") return false;

      if (!q) return true;
      return (
        f.codigo.toLowerCase().includes(q) ||
        f.descripcion.toLowerCase().includes(q) ||
        f.ubicaciones.toLowerCase().includes(q)
      );
    });
  }, [resultado, filtro, busqueda]);

  return (
    <div className="space-y-4">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 flex items-center gap-2">
            <Scale className="w-6 h-6 text-[#E00010]" />
            Conciliación Profit Plus 2K8
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 mt-0.5">
            Sube tu reporte PDF (o Excel) de Profit Plus, suma automáticamente código base + sufijo <code className="font-mono">-F</code> y detecta stock negativo en la parte fiscal.
          </p>
        </div>

        {resultado && (
          <div className="flex flex-wrap items-center gap-2">
            {puedeOperar && (
              <button
                type="button"
                disabled={guardando}
                onClick={guardarEnHistorial}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                {guardando ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>Guardar corrida</span>
              </button>
            )}
            <button
              type="button"
              disabled={exportandoExcel}
              onClick={async () => {
                setExportandoExcel(true);
                try {
                  await exportarConciliacionExcel(resultado);
                } finally {
                  setExportandoExcel(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-800 hover:border-emerald-600 hover:text-emerald-700 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={() => exportarConciliacionPdf(resultado)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-900 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-[#E00010]" />
              <span>PDF</span>
            </button>
          </div>
        )}
      </div>

      {/* Zona de carga + selector almacén */}
      <div className="bg-white rounded-2xl border border-zinc-200 p-4 sm:p-5 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5">
            <label className="block text-xs font-bold text-zinc-700 mb-1">
              1. Reporte de Profit Plus 2K8 (PDF recomendado o Excel)
            </label>
            <label className="flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl border-2 border-dashed border-zinc-300 hover:border-[#E00010] bg-zinc-50 hover:bg-red-50/40 text-xs font-semibold text-zinc-700 cursor-pointer transition">
              {procesandoArchivo ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#E00010]" />
              ) : (
                <Upload className="w-4 h-4 text-[#E00010]" />
              )}
              <span className="truncate">
                {procesandoArchivo
                  ? "Leyendo PDF de Profit..."
                  : archivoNombre || "Seleccionar PDF de Profit Plus 2K8"}
              </span>
              <input
                type="file"
                accept=".pdf,.xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => manejarArchivo(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-bold text-zinc-700 mb-1">
              2. Comparar contra almacén
            </label>
            <select
              value={almacenId}
              onChange={(e) => {
                const v = e.target.value;
                setAlmacenId(v);
                if (itemsProfit.length > 0 && infoProfit) {
                  void ejecutarComparacion(itemsProfit, infoProfit, v);
                }
              }}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-xs font-semibold bg-white focus:outline-none focus:border-[#E00010]"
            >
              {almacenes.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.codigo} · {a.nombre}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4">
            <label className="block text-xs font-bold text-zinc-700 mb-1">
              Códigos a ignorar (opcional, separados por coma)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={ignoradosTexto}
                onChange={(e) => setIgnoradosTexto(e.target.value)}
                placeholder="Ej: ERR001, TEST"
                className="flex-1 rounded-xl border border-zinc-200 px-3 py-2 text-xs focus:outline-none focus:border-[#E00010]"
              />
              {itemsProfit.length > 0 && infoProfit && (
                <button
                  type="button"
                  disabled={comparando}
                  onClick={() =>
                    ejecutarComparacion(itemsProfit, infoProfit, almacenId)
                  }
                  className="px-3.5 py-2 rounded-xl bg-[#E00010] text-white text-xs font-bold hover:bg-[#b8000d] disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {comparando ? "..." : "Re-comparar"}
                </button>
              )}
            </div>
          </div>
        </div>

        {infoProfit && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500 pt-1 border-t border-zinc-100">
            <span>
              <strong className="text-zinc-800">{infoProfit.filas}</strong> líneas leídas
            </span>
            <span>
              Total Profit:{" "}
              <strong className="text-zinc-800">
                {infoProfit.total.toLocaleString("es-VE")} u.
              </strong>
            </span>
            {infoProfit.almacen && (
              <span>
                Almacén PDF:{" "}
                <strong className="text-zinc-800">{infoProfit.almacen}</strong>
              </span>
            )}
            {infoProfit.fecha && (
              <span>
                Fecha Profit:{" "}
                <strong className="text-zinc-800">{infoProfit.fecha}</strong>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Mensajes */}
      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {okMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{okMsg}</span>
        </div>
      )}

      {/* ALERTA AUTOMÁTICA DE NEGATIVOS FISCALES (OCULTA SI ES 0, APARECE SOLO SI HAY >= 1) */}
      {resultado && negativosFiscales.length > 0 && (
        <div className="bg-red-50 border-2 border-[#E00010] rounded-2xl p-4 sm:p-5 space-y-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#E00010] text-white flex items-center justify-center shrink-0">
                <AlertOctagon className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-[#E00010]">
                  ALERTA AUTOMÁTICA: {negativosFiscales.length} artículo(s) con Stock Negativo en Parte Fiscal (sin -F)
                </h2>
                <p className="text-xs text-red-900/80">
                  Estos códigos tienen saldo negativo en su registro fiscal de Profit aunque su total combinado con <code className="font-mono">-F</code> parezca positivo.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setFiltro("neg_fiscal")}
              className="px-3 py-1.5 rounded-lg bg-[#E00010] text-white text-xs font-bold hover:bg-[#b8000d] cursor-pointer"
            >
              Ver solo negativos fiscales
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {negativosFiscales.map((nf) => (
              <div
                key={nf.codigo}
                className="bg-white rounded-xl border border-red-200 px-3 py-2 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-bold text-zinc-900">
                      {nf.codigo}
                    </span>
                    {nf.articulo_id && (
                      <Link
                        href={`/inventario/${nf.articulo_id}`}
                        className="text-zinc-400 hover:text-[#E00010]"
                        title="Abrir ficha"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-500 truncate">
                    {nf.descripcion}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-extrabold text-[#E00010]">
                    Fiscal: {nf.profit_fiscal}
                  </p>
                  <p className="text-[10px] text-zinc-500">
                    -F: {nf.profit_no_fiscal ?? 0} · Tot: {nf.profit}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* RESULTADOS DE LA COMPARACIÓN */}
      {resultado && (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <div className="bg-white rounded-xl border border-zinc-200 p-3 text-center">
              <p className="text-xl font-extrabold text-emerald-600">
                {resultado.resumen.coinciden}
              </p>
              <p className="text-[11px] text-zinc-500 font-semibold">Coinciden</p>
            </div>
            <div className="bg-white rounded-xl border border-zinc-200 p-3 text-center">
              <p className="text-xl font-extrabold text-[#E00010]">
                {resultado.resumen.diferencias}
              </p>
              <p className="text-[11px] text-zinc-500 font-semibold">
                Con diferencia
              </p>
            </div>
            <div className="bg-white rounded-xl border border-zinc-200 p-3 text-center">
              <p className="text-xl font-extrabold text-orange-600">
                {resultado.resumen.faltantes} / {resultado.resumen.sobrantes}
              </p>
              <p className="text-[11px] text-zinc-500 font-semibold">
                Falt. / Sobr.
              </p>
            </div>
            <div className="bg-white rounded-xl border border-zinc-200 p-3 text-center">
              <p className="text-xl font-extrabold text-zinc-700">
                {resultado.resumen.agotados}
              </p>
              <p className="text-[11px] text-zinc-500 font-semibold">Agotados</p>
            </div>
            <div className="bg-white rounded-xl border border-zinc-200 p-3 text-center">
              <p className="text-xl font-extrabold text-zinc-900">
                {resultado.resumen.total_profit} vs {resultado.resumen.total_sistema}
              </p>
              <p className="text-[11px] text-zinc-500 font-semibold">
                Profit vs Sistema
              </p>
            </div>
            <div className="bg-white rounded-xl border border-zinc-200 p-3 text-center">
              <p
                className={`text-xl font-extrabold ${
                  resultado.resumen.diferencia_total === 0
                    ? "text-emerald-600"
                    : "text-[#E00010]"
                }`}
              >
                {resultado.resumen.diferencia_total > 0
                  ? `+${resultado.resumen.diferencia_total}`
                  : resultado.resumen.diferencia_total}
              </p>
              <p className="text-[11px] text-zinc-500 font-semibold">
                Dif. total (u.)
              </p>
            </div>
          </div>

          {/* Filtros + Buscador + Tabla */}
          <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
            <div className="p-3.5 border-b border-zinc-200 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "todos", label: `Todos (${resultado.filas.length})` },
                    ...(resultado.resumen.negativos_fiscal > 0
                      ? [
                          {
                            id: "neg_fiscal" as const,
                            label: `Neg. Fiscal (${resultado.resumen.negativos_fiscal})`,
                          },
                        ]
                      : []),
                    {
                      id: "diferencias",
                      label: `Diferencias (${resultado.resumen.diferencias})`,
                    },
                    {
                      id: "faltantes",
                      label: `Faltantes (${resultado.resumen.faltantes})`,
                    },
                    {
                      id: "sobrantes",
                      label: `Sobrantes (${resultado.resumen.sobrantes})`,
                    },
                    {
                      id: "solo_profit",
                      label: `Solo Profit (${resultado.resumen.por_categoria["SOLO PROFIT"]})`,
                    },
                    {
                      id: "solo_sistema",
                      label: `Solo Sistema (${resultado.resumen.por_categoria["SOLO SISTEMA"]})`,
                    },
                    {
                      id: "coinciden",
                      label: `Coinciden (${resultado.resumen.coinciden})`,
                    },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFiltro(f.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer transition ${
                      filtro === f.id
                        ? f.id === "neg_fiscal"
                          ? "bg-[#E00010] text-white border-[#E00010]"
                          : "bg-zinc-900 text-white border-zinc-900"
                        : "bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-50"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Buscar código o descripción..."
                  className="pl-8 pr-3 py-1.5 rounded-xl border border-zinc-200 text-xs w-56 focus:outline-none focus:border-[#E00010]"
                />
              </div>
            </div>

            <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-zinc-900 text-white z-10">
                  <tr>
                    <th className="text-left px-3 py-2 font-semibold whitespace-nowrap">
                      Categoría
                    </th>
                    <th className="text-left px-2.5 py-2 font-semibold whitespace-nowrap">
                      Código
                    </th>
                    <th className="text-left px-2.5 py-2 font-semibold">
                      Descripción
                    </th>
                    <th className="text-right px-2.5 py-2 font-semibold whitespace-nowrap">
                      Fiscal
                    </th>
                    <th className="text-right px-2.5 py-2 font-semibold whitespace-nowrap">
                      (-F)
                    </th>
                    <th className="text-right px-2.5 py-2 font-semibold whitespace-nowrap">
                      Profit Tot.
                    </th>
                    <th className="text-right px-2.5 py-2 font-semibold whitespace-nowrap">
                      Sistema
                    </th>
                    <th className="text-right px-2.5 py-2 font-semibold whitespace-nowrap">
                      Dif.
                    </th>
                    <th className="text-left px-3 py-2 font-semibold whitespace-nowrap">
                      Alerta
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {filasFiltradas.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="px-4 py-8 text-center text-zinc-400"
                      >
                        Sin resultados para este filtro.
                      </td>
                    </tr>
                  ) : (
                    filasFiltradas.slice(0, 300).map((f) => (
                      <tr
                        key={f.codigo}
                        className={
                          f.negativo_fiscal
                            ? "bg-red-50/70 hover:bg-red-50"
                            : "hover:bg-zinc-50"
                        }
                      >
                        <td className="px-3 py-2 whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              f.negativo_fiscal
                                ? "bg-red-100 text-[#E00010] border-red-300"
                                : f.diferencia !== 0
                                  ? "bg-amber-50 text-amber-800 border-amber-200"
                                  : f.estado === "COINCIDE"
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                    : "bg-zinc-100 text-zinc-600 border-zinc-200"
                            }`}
                          >
                            {f.categoria}
                          </span>
                        </td>
                        <td className="px-2.5 py-2 font-mono font-bold text-zinc-900 whitespace-nowrap">
                          {f.articulo_id ? (
                            <Link
                              href={`/inventario/${f.articulo_id}`}
                              className="hover:text-[#E00010]"
                            >
                              {f.codigo}
                            </Link>
                          ) : (
                            f.codigo
                          )}
                        </td>
                        <td className="px-2.5 py-2 text-zinc-700 max-w-xs truncate">
                          {f.descripcion}
                        </td>
                        <td
                          className={`px-2.5 py-2 text-right font-bold tabular-nums whitespace-nowrap ${
                            (f.profit_fiscal ?? 0) < 0
                              ? "text-[#E00010]"
                              : "text-zinc-600"
                          }`}
                        >
                          {f.profit_fiscal !== null ? f.profit_fiscal : "—"}
                        </td>
                        <td className="px-2.5 py-2 text-right text-zinc-500 tabular-nums whitespace-nowrap">
                          {f.profit_no_fiscal !== null ? f.profit_no_fiscal : "—"}
                        </td>
                        <td className="px-2.5 py-2 text-right font-bold text-zinc-900 tabular-nums whitespace-nowrap">
                          {f.profit}
                        </td>
                        <td className="px-2.5 py-2 text-right font-bold text-zinc-900 tabular-nums whitespace-nowrap">
                          {f.sistema}
                        </td>
                        <td
                          className={`px-2.5 py-2 text-right font-extrabold tabular-nums whitespace-nowrap ${
                            f.diferencia === 0
                              ? "text-emerald-600"
                              : f.diferencia < 0
                                ? "text-[#E00010]"
                                : "text-blue-700"
                          }`}
                        >
                          {f.diferencia > 0 ? `+${f.diferencia}` : f.diferencia}
                        </td>
                        <td className="px-3 py-2 text-[11px] font-semibold text-[#E00010] whitespace-nowrap">
                          {f.alerta}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* HISTORIAL DE CONCILIACIONES GUARDADAS */}
      <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-200 flex items-center gap-2">
          <History className="w-4 h-4 text-zinc-500" />
          <h2 className="text-sm font-bold text-zinc-900">
            Historial de Conciliaciones Guardadas ({historialInicial.length})
          </h2>
        </div>

        {historialInicial.length === 0 ? (
          <p className="p-6 text-center text-xs text-zinc-400">
            Aún no has guardado corridas de conciliación. Sube un PDF de Profit Plus arriba y pulsa &ldquo;Guardar corrida&rdquo; para llevar trazabilidad histórica.
          </p>
        ) : (
          <div className="divide-y divide-zinc-100">
            {historialInicial.map((h) => (
              <div
                key={h.id}
                className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <p className="font-bold text-zinc-900">
                    {h.archivo_nombre}{" "}
                    {h.almacen && (
                      <span className="ml-1 px-2 py-0.5 rounded bg-zinc-100 text-zinc-700 text-[11px]">
                        {h.almacen.codigo}
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    Fecha Profit: {h.fecha_reporte || "—"} · Guardado por{" "}
                    {h.usuario?.nombre ?? "Usuario"} el{" "}
                    {new Date(h.creado_en).toLocaleString("es-VE")}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Coinciden: {h.resumen?.coinciden ?? 0}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                    Diferencias: {h.resumen?.diferencias ?? 0}
                  </span>
                  {(h.negativos_fiscales?.length ?? 0) > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-red-100 text-[#E00010] border border-red-300 font-bold">
                      Neg. Fiscales: {h.negativos_fiscales.length}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
