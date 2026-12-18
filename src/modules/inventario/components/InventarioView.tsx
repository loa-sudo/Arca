"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search,
  X,
  MapPin,
  Package,
  Plus,
  Upload,
  ChevronRight,
  Warehouse,
  Loader2,
  AlertTriangle,
  Sparkles,
  SlidersHorizontal,
  Archive,
  RotateCcw,
  Trash2,
  CheckCircle2,
  Filter,
  ArrowUpDown,
  LayoutGrid,
  List,
  Flame,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { buscarArticulosOffline } from "@/lib/offline-db";
import { agruparAlmacenesPorSede } from "@/lib/sedes";
import { ArticuloImagen } from "@/components/ArticuloImagen";
import { useOffline } from "@/components/OfflineProvider";
import { NuevoArticuloModal } from "./NuevoArticuloModal";
import {
  cambiarEstadoArticulosAction,
  eliminarArticulosAction,
} from "../actions";
import type { AlmacenBasico, ArticuloBusqueda, EstadoStock } from "../types";

interface InventarioViewProps {
  almacenes: AlmacenBasico[];
  articulosIniciales: ArticuloBusqueda[];
  totalCatalogo: number;
  puedeOperar: boolean;
  esAdmin: boolean;
}

const FILTROS_BASE = [
  { id: "todos", etiqueta: "Todos" },
  { id: "con_stock", etiqueta: "Con stock" },
  { id: "bajo", etiqueta: "Bajo stock" },
  { id: "agotado", etiqueta: "Agotados" },
  { id: "negativo", etiqueta: "Negativos" },
] as const;

const OPCIONES_ORDEN = [
  { id: "frecuencia", etiqueta: "Mayor frecuencia de salida" },
  { id: "volumen", etiqueta: "Mayor volumen vendido" },
  { id: "stock_desc", etiqueta: "Mayor stock primero" },
  { id: "stock_asc", etiqueta: "Menor stock primero" },
  { id: "precio_desc", etiqueta: "Mayor precio" },
  { id: "precio_asc", etiqueta: "Menor precio" },
  { id: "codigo", etiqueta: "Código (A–Z)" },
] as const;

const LINEAS_CATALOGO = [
  { id: "", etiqueta: "Todas las líneas" },
  { id: "belarus", etiqueta: "Belarus" },
  { id: "perkins", etiqueta: "Perkins / PMT" },
  { id: "ford", etiqueta: "Ford" },
  { id: "mot", etiqueta: "Motor (MOT)" },
  { id: "fil", etiqueta: "Filtros (FIL)" },
  { id: "bom", etiqueta: "Bombas (BOM)" },
  { id: "caj", etiqueta: "Caja (CAJ)" },
  { id: "rod", etiqueta: "Rodamientos (ROD)" },
  { id: "cro", etiqueta: "Crochet (CRO)" },
  { id: "tom", etiqueta: "Toma Fuerza (TOM)" },
  { id: "kit", etiqueta: "Kits" },
  { id: "estopera", etiqueta: "Estoperas" },
] as const;

function estiloStock(estado: EstadoStock): string {
  switch (estado) {
    case "negativo":
      return "bg-red-100 text-red-800 border-red-200";
    case "agotado":
      return "bg-zinc-100 text-zinc-600 border-zinc-200";
    case "bajo":
      return "bg-amber-100 text-amber-800 border-amber-200";
    default:
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
  }
}

function etiquetaStock(estado: EstadoStock): string {
  switch (estado) {
    case "negativo":
      return "Negativo";
    case "agotado":
      return "Agotado";
    case "bajo":
      return "Bajo mín.";
    default:
      return "Disponible";
  }
}

export function InventarioView({
  almacenes,
  articulosIniciales,
  totalCatalogo,
  puedeOperar,
  esAdmin,
}: InventarioViewProps) {
  const router = useRouter();
  const { enLinea, totalArticulosCache } = useOffline();
  const [termino, setTermino] = useState("");
  const [almacenId, setAlmacenId] = useState<string>("todos");
  const [estado, setEstado] = useState<string>("todos");
  const [orden, setOrden] = useState<string>("frecuencia");
  const [categoria, setCategoria] = useState<string>("");
  const [filtroRotacion, setFiltroRotacion] = useState<string>("todos");
  const [filtroFoto, setFiltroFoto] = useState<string>("todos");
  const [filtroPrecio, setFiltroPrecio] = useState<string>("todos");
  const [modoVista, setModoVista] = useState<"tabla" | "tarjetas">("tabla");
  const [mostrarVistasFiltros, setMostrarVistasFiltros] = useState(false);

  const [articulos, setArticulos] = useState<ArticuloBusqueda[]>(articulosIniciales);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [modalNuevo, setModalNuevo] = useState(false);
  const [recargaKey, setRecargaKey] = useState(0);

  // Modo administración / limpieza masiva
  const [modoAdmin, setModoAdmin] = useState(false);
  const [seleccionados, setSeleccionados] = useState<Set<string>>(new Set());
  const [ejecutandoAccion, setEjecutandoAccion] = useState(false);

  const filtrosEstado = puedeOperar
    ? [...FILTROS_BASE, { id: "archivados", etiqueta: "Archivados" }]
    : [...FILTROS_BASE];

  const filtrosActivosCount =
    (orden !== "frecuencia" ? 1 : 0) +
    (categoria !== "" ? 1 : 0) +
    (filtroRotacion !== "todos" ? 1 : 0) +
    (filtroFoto !== "todos" ? 1 : 0) +
    (filtroPrecio !== "todos" ? 1 : 0);

  function limpiarVistasFiltros() {
    setOrden("frecuencia");
    setCategoria("");
    setFiltroRotacion("todos");
    setFiltroFoto("todos");
    setFiltroPrecio("todos");
  }

  const ejecutarBusqueda = useCallback(
    async (params: {
      q: string;
      alm: string;
      est: string;
      ord: string;
      cat: string;
      rot: string;
      fot: string;
      pre: string;
    }) => {
      setCargando(true);
      setError(null);

      const usarOffline = async (esFalloRed = false) => {
        const resOffline = await buscarArticulosOffline({
          termino: params.q,
          almacenId: params.alm,
          estado: params.est,
          orden: params.ord,
          categoria: params.cat,
          rotacion: params.rot,
          foto: params.fot,
          precio: params.pre,
          limite: 500,
        });
        setArticulos(resOffline);
        setSeleccionados(new Set());
        if (esFalloRed || !navigator.onLine) {
          setAviso(
            `Sin conexión: mostrando ${resOffline.length} resultado(s) desde la copia local offline.`
          );
        }
      };

      try {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          await usarOffline(true);
          return;
        }
        const supabase = createClient();
        const { data, error: rpcError } = await supabase.rpc("buscar_articulos", {
          p_termino: params.q,
          p_almacen_id: params.alm === "todos" ? undefined : params.alm,
          p_estado: params.est,
          p_limite: 500,
          p_orden: params.ord,
          p_categoria: params.cat,
          p_rotacion: params.rot,
          p_foto: params.fot,
          p_precio: params.pre,
        });
        if (rpcError) {
          const msg = rpcError.message.toLowerCase();
          if (msg.includes("fetch") || msg.includes("network") || !navigator.onLine) {
            await usarOffline(true);
            return;
          }
          setError(rpcError.message);
          return;
        }
        setArticulos((data ?? []) as unknown as ArticuloBusqueda[]);
        setSeleccionados(new Set());
      } catch {
        await usarOffline(true);
      } finally {
        setCargando(false);
      }
    },
    []
  );

  useEffect(() => {
    const esEstadoInicial =
      termino === "" &&
      almacenId === "todos" &&
      estado === "todos" &&
      orden === "frecuencia" &&
      categoria === "" &&
      filtroRotacion === "todos" &&
      filtroFoto === "todos" &&
      filtroPrecio === "todos" &&
      recargaKey === 0;
    if (esEstadoInicial) {
      if (!enLinea && totalArticulosCache > articulosIniciales.length) {
        const timerOff = setTimeout(() => {
          void ejecutarBusqueda({
            q: "",
            alm: "todos",
            est: "todos",
            ord: "frecuencia",
            cat: "",
            rot: "todos",
            fot: "todos",
            pre: "todos",
          });
        }, 40);
        return () => clearTimeout(timerOff);
      }
      return;
    }

    const timer = setTimeout(() => {
      void ejecutarBusqueda({
        q: termino,
        alm: almacenId,
        est: estado,
        ord: orden,
        cat: categoria,
        rot: filtroRotacion,
        fot: filtroFoto,
        pre: filtroPrecio,
      });
    }, 180);

    return () => clearTimeout(timer);
  }, [
    termino,
    almacenId,
    estado,
    orden,
    categoria,
    filtroRotacion,
    filtroFoto,
    filtroPrecio,
    recargaKey,
    enLinea,
    totalArticulosCache,
    articulosIniciales.length,
    ejecutarBusqueda,
  ]);

  function toggleSeleccion(id: string) {
    setSeleccionados((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleTodosVisibles() {
    if (seleccionados.size === articulos.length) {
      setSeleccionados(new Set());
    } else {
      setSeleccionados(new Set(articulos.map((a) => a.id)));
    }
  }

  async function manejarArchivarORestaurar(ids: string[], activo: boolean) {
    if (!ids.length) return;
    setEjecutandoAccion(true);
    setError(null);
    setAviso(null);
    try {
      const res = await cambiarEstadoArticulosAction(ids, activo);
      if (res.error) {
        setError(res.error);
        return;
      }
      setAviso(
        activo
          ? `${ids.length} artículo(s) restaurado(s) al catálogo activo.`
          : `${ids.length} artículo(s) archivado(s). Puedes verlos en el filtro "Archivados".`
      );
      setSeleccionados(new Set());
      setRecargaKey((k) => k + 1);
      router.refresh();
    } finally {
      setEjecutandoAccion(false);
    }
  }

  async function manejarEliminar(ids: string[], etiqueta?: string) {
    if (!ids.length || !esAdmin) return;
    const msg = etiqueta
      ? `¿Eliminar definitivamente "${etiqueta}"?\n\nSi el artículo tiene movimientos históricos, se archivará automáticamente para proteger la auditoría.`
      : `¿Eliminar definitivamente los ${ids.length} artículos seleccionados?\n\nLos que tengan historial de movimientos se archivarán automáticamente para no perder auditoría.`;
    if (!window.confirm(msg)) return;

    setEjecutandoAccion(true);
    setError(null);
    setAviso(null);
    try {
      const res = await eliminarArticulosAction(ids);
      if (res.error) {
        setError(res.error);
        return;
      }
      const partes: string[] = [];
      if (res.eliminados) {
        partes.push(`${res.eliminados} eliminado(s) definitivamente`);
      }
      if (res.archivadosPorHistorial) {
        partes.push(
          `${res.archivadosPorHistorial} archivado(s) por tener historial de movimientos`
        );
      }
      setAviso(partes.join(" · ") + ".");
      setSeleccionados(new Set());
      setRecargaKey((k) => k + 1);
      router.refresh();
    } finally {
      setEjecutandoAccion(false);
    }
  }

  const enArchivados = estado === "archivados";

  return (
    <div className="space-y-4">
      {/* Cabecera del Bloque 1 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-zinc-900 flex items-center gap-2">
            <span>Ubicación y Búsqueda Inteligente</span>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-zinc-200/80 text-zinc-700">
              {totalCatalogo} artículos
            </span>
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Busca por código, descripción, nombres alternos, características o ubicación física.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMostrarVistasFiltros((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
              mostrarVistasFiltros || filtrosActivosCount > 0
                ? "bg-red-50 text-[#E00010] border-[#E00010]"
                : "bg-white text-zinc-800 border-zinc-200 hover:border-zinc-400"
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Vistas y Filtros</span>
            {filtrosActivosCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-[#E00010] text-white">
                {filtrosActivosCount}
              </span>
            )}
          </button>

          {puedeOperar && (
            <>
              <button
                type="button"
                onClick={() => {
                  setModoAdmin((m) => !m);
                  setSeleccionados(new Set());
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                  modoAdmin
                    ? "bg-zinc-900 text-white border-zinc-900"
                    : "bg-white text-zinc-800 border-zinc-200 hover:border-zinc-400"
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{modoAdmin ? "Listo" : "Administrar"}</span>
              </button>
              <Link
                href="/inventario/importar"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-zinc-200 hover:border-[#E00010] text-xs font-semibold text-zinc-800 transition"
              >
                <Upload className="w-3.5 h-3.5 text-[#E00010]" />
                <span>Importar Excel</span>
              </Link>
              <button
                type="button"
                onClick={() => setModalNuevo(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E00010] hover:bg-[#B8000D] text-white text-xs font-semibold transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Nuevo artículo</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Panel desplegable: Vistas y Filtros avanzados */}
      {mostrarVistasFiltros && (
        <div className="bg-white rounded-2xl border border-zinc-200 p-4 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-zinc-100">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-[#E00010]" />
              <h2 className="text-xs sm:text-sm font-bold text-zinc-900">
                Vistas, Ordenamiento y Filtros de Catálogo
              </h2>
            </div>

            <div className="flex items-center gap-2">
              {/* Switch Tabla vs Tarjetas */}
              <div className="hidden md:inline-flex rounded-xl bg-zinc-100 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setModoVista("tabla")}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                    modoVista === "tabla"
                      ? "bg-white text-zinc-900 shadow-2xs"
                      : "text-zinc-500 hover:text-zinc-800"
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  <span>Tabla</span>
                </button>
                <button
                  type="button"
                  onClick={() => setModoVista("tarjetas")}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                    modoVista === "tarjetas"
                      ? "bg-white text-zinc-900 shadow-2xs"
                      : "text-zinc-500 hover:text-zinc-800"
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Catálogo</span>
                </button>
              </div>

              {filtrosActivosCount > 0 && (
                <button
                  type="button"
                  onClick={limpiarVistasFiltros}
                  className="text-xs font-semibold text-[#E00010] hover:underline cursor-pointer"
                >
                  Limpiar filtros
                </button>
              )}
            </div>
          </div>

          {/* Fila 1: Marcas / Líneas de repuestos */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wide text-zinc-500">
              Marca / Línea de repuestos
            </p>
            <div className="flex flex-wrap gap-1.5">
              {LINEAS_CATALOGO.map((lin) => (
                <button
                  key={lin.id || "todas"}
                  type="button"
                  onClick={() => setCategoria(lin.id)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border transition cursor-pointer ${
                    categoria === lin.id
                      ? "bg-[#E00010] text-white border-[#E00010]"
                      : "bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100"
                  }`}
                >
                  {lin.etiqueta}
                </button>
              ))}
            </div>
          </div>

          {/* Fila 2: Ordenar por + Rotación + Foto + Precio */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wide text-zinc-500 mb-1 flex items-center gap-1">
                <ArrowUpDown className="w-3 h-3" />
                Ordenar por
              </label>
              <select
                value={orden}
                onChange={(e) => setOrden(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-800 focus:outline-none focus:border-[#E00010]"
              >
                {OPCIONES_ORDEN.map((op) => (
                  <option key={op.id} value={op.id}>
                    {op.etiqueta}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wide text-zinc-500 mb-1">
                Rotación / Salidas
              </label>
              <select
                value={filtroRotacion}
                onChange={(e) => setFiltroRotacion(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-800 focus:outline-none focus:border-[#E00010]"
              >
                <option value="todos">Todos los artículos</option>
                <option value="con_salidas">Solo con salidas (activos)</option>
                <option value="sin_salidas">Sin salidas (estancados)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wide text-zinc-500 mb-1">
                Fotografía
              </label>
              <select
                value={filtroFoto}
                onChange={(e) => setFiltroFoto(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-800 focus:outline-none focus:border-[#E00010]"
              >
                <option value="todos">Con o sin foto</option>
                <option value="con_foto">Solo con foto</option>
                <option value="sin_foto">Sin foto (pendientes)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wide text-zinc-500 mb-1">
                Precio de referencia
              </label>
              <select
                value={filtroPrecio}
                onChange={(e) => setFiltroPrecio(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-800 focus:outline-none focus:border-[#E00010]"
              >
                <option value="todos">Todos los precios</option>
                <option value="con_precio">Solo con precio asignado</option>
                <option value="sin_precio">Sin precio ($0)</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Buscador + filtros de estado */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-3 sm:p-3.5 shadow-2xs space-y-2.5">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={termino}
              onChange={(e) => setTermino(e.target.value)}
              placeholder="Ej. MOT004, aros teflon, P2-08, LIBRE, empacadura…"
              className="w-full pl-10 pr-10 py-2.5 text-sm bg-white border border-zinc-200 rounded-xl shadow-2xs focus:outline-none focus:border-[#E00010]"
            />
            {cargando ? (
              <Loader2 className="w-4 h-4 text-[#E00010] animate-spin absolute right-3.5 top-1/2 -translate-y-1/2" />
            ) : (
              termino && (
                <button
                  type="button"
                  onClick={() => setTermino("")}
                  aria-label="Limpiar búsqueda"
                  className="p-1 text-zinc-400 hover:text-zinc-700 absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )
            )}
          </div>

          <div className="flex items-center gap-1.5 bg-white border border-zinc-200 rounded-xl px-3 py-1.5 shrink-0">
            <Warehouse className="w-4 h-4 text-zinc-400 shrink-0" />
            <select
              value={almacenId}
              onChange={(e) => setAlmacenId(e.target.value)}
              aria-label="Filtrar por almacén"
              className="text-xs font-medium text-zinc-800 bg-transparent focus:outline-none cursor-pointer"
            >
              <option value="todos">Todos los almacenes (S01 + S02)</option>
              {(() => {
                const { s01, s02 } = agruparAlmacenesPorSede(almacenes);
                return (
                  <>
                    {s01.length > 0 && (
                      <optgroup label="Sede Principal (S01)">
                        {s01.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.codigo} — {a.nombre}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {s02.length > 0 && (
                      <optgroup label="Sucursal 2 (S02)">
                        {s02.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.codigo} — {a.nombre}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </>
                );
              })()}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {filtrosEstado.map((f) => {
            const activo = estado === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setEstado(f.id)}
                className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap border transition cursor-pointer ${
                  activo
                    ? "bg-zinc-900 text-white border-zinc-900"
                    : f.id === "archivados"
                    ? "bg-zinc-100 text-zinc-600 border-zinc-300 hover:border-zinc-500"
                    : "bg-white text-zinc-700 border-zinc-200 hover:border-zinc-400"
                }`}
              >
                {f.etiqueta}
              </button>
            );
          })}
          <span className="ml-auto text-[11px] text-zinc-500 whitespace-nowrap pl-2 flex items-center gap-1.5">
            {categoria && (
              <span className="px-2 py-0.5 rounded-full bg-red-50 text-[#E00010] font-bold">
                {LINEAS_CATALOGO.find((l) => l.id === categoria)?.etiqueta ?? categoria}
              </span>
            )}
            <span>
              Mostrando <strong>{articulos.length}</strong> ·{" "}
              {OPCIONES_ORDEN.find((o) => o.id === orden)?.etiqueta}
            </span>
          </span>
        </div>

        {/* Barra de acciones masivas en modo Administrar */}
        {modoAdmin && puedeOperar && (
          <div className="bg-zinc-900 text-white rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={
                    articulos.length > 0 && seleccionadasTodas(seleccionados, articulos)
                  }
                  onChange={toggleTodosVisibles}
                  className="accent-[#E00010]"
                />
                <span>
                  {seleccionados.size > 0
                    ? `${seleccionados.size} seleccionado(s)`
                    : "Seleccionar visibles"}
                </span>
              </label>
            </div>

            <div className="flex items-center gap-2">
              {enArchivados ? (
                <button
                  type="button"
                  disabled={seleccionados.size === 0 || ejecutandoAccion}
                  onClick={() =>
                    manejarArchivarORestaurar(Array.from(seleccionados), true)
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restaurar</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={seleccionados.size === 0 || ejecutandoAccion}
                  onClick={() =>
                    manejarArchivarORestaurar(Array.from(seleccionados), false)
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-700 hover:bg-zinc-600 disabled:opacity-40 text-white font-semibold cursor-pointer"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>Archivar</span>
                </button>
              )}

              {esAdmin && (
                <button
                  type="button"
                  disabled={seleccionados.size === 0 || ejecutandoAccion}
                  onClick={() => manejarEliminar(Array.from(seleccionados))}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E00010] hover:bg-[#B8000D] disabled:opacity-40 text-white font-semibold cursor-pointer"
                >
                  {ejecutandoAccion ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  <span>Eliminar</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {aviso && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {aviso}
          </span>
          <button
            type="button"
            onClick={() => setAviso(null)}
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Estado vacío inicial */}
      {totalCatalogo === 0 && !enArchivados && !cargando ? (
        <div className="bg-white border border-dashed border-zinc-300 rounded-2xl p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-red-50 text-[#E00010] mx-auto flex items-center justify-center">
            <Sparkles className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-zinc-900">
            Tu catálogo está listo para cargarse
          </h2>
          <p className="text-xs sm:text-sm text-zinc-600 max-w-md mx-auto">
            Sube tu archivo actual de <strong>Reporte_Stock (.xlsx / .csv)</strong>{" "}
            o tu libro completo <strong>Libro_Historico.xlsx</strong>.
          </p>
          {puedeOperar && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              <Link
                href="/inventario/importar"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#E00010] hover:bg-[#B8000D] text-white text-xs font-semibold transition"
              >
                <Upload className="w-4 h-4" />
                <span>Importar ahora</span>
              </Link>
              <button
                type="button"
                onClick={() => setModalNuevo(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-zinc-200 hover:border-zinc-400 text-zinc-800 text-xs font-semibold transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Crear artículo manual</span>
              </button>
            </div>
          )}
        </div>
      ) : articulos.length === 0 && !cargando ? (
        <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center space-y-2">
          <Package className="w-8 h-8 text-zinc-300 mx-auto" />
          <p className="text-sm font-semibold text-zinc-700">
            {enArchivados
              ? "No hay artículos archivados"
              : "Sin coincidencias para tu búsqueda"}
          </p>
          <p className="text-xs text-zinc-500">
            {enArchivados
              ? "Los artículos que archives aparecerán aquí por si necesitas restaurarlos."
              : "Prueba con menos palabras, otro filtro de estado o limpia el buscador."}
          </p>
        </div>
      ) : (
        <>
          {/* Vista Móvil: tarjetas compactas */}
          <div className="grid grid-cols-1 gap-2.5 md:hidden">
            {articulos.map((art) => {
              const marcado = seleccionados.has(art.id);
              return (
                <div
                  key={art.id}
                  className={`bg-white border rounded-2xl p-3 flex items-center gap-3 transition ${
                    marcado ? "border-[#E00010] bg-red-50/30" : "border-zinc-200"
                  }`}
                >
                  {modoAdmin && (
                    <input
                      type="checkbox"
                      checked={marcado}
                      onChange={() => toggleSeleccion(art.id)}
                      className="w-4 h-4 accent-[#E00010] shrink-0"
                    />
                  )}

                  <Link
                    href={`/inventario/${art.id}`}
                    className="flex items-center gap-3 min-w-0 flex-1"
                  >
                    <div className="w-14 h-14 rounded-xl bg-zinc-100 border border-zinc-200/80 overflow-hidden shrink-0 flex items-center justify-center relative">
                      <ArticuloImagen
                        src={art.imagen_url}
                        alt={art.descripcion}
                        iconClassName="w-6 h-6 text-zinc-400"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-xs font-bold text-zinc-900">
                          {art.codigo_base}
                        </span>
                        {art.ubicacion_visible && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[10px] font-semibold">
                            <MapPin className="w-2.5 h-2.5" />
                            {art.ubicacion_visible}
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-medium text-zinc-800 line-clamp-2 mt-0.5 leading-snug">
                        {art.descripcion}
                      </p>
                      {art.nombres_alternos && (
                        <p className="text-[10px] text-zinc-500 truncate mt-0.5">
                          Alias: {art.nombres_alternos}
                        </p>
                      )}
                    </div>

                    <div className="text-right shrink-0 flex flex-col items-end gap-1">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-lg border text-xs font-bold ${estiloStock(
                          art.estado_stock
                        )}`}
                      >
                        {art.stock_visible} {art.unidad}
                      </span>
                      {Number(art.precio_ref) > 0 && (
                        <span className="text-[11px] font-semibold text-zinc-600">
                          ${Number(art.precio_ref).toFixed(2)}
                        </span>
                      )}
                    </div>
                  </Link>
                </div>
              );
            })}
          </div>

          {/* Vista Computadora: Catálogo de Tarjetas (cuando se elige modo tarjetas) */}
          {modoVista === "tarjetas" && (
            <div className="hidden md:grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {articulos.map((art) => {
                const marcado = seleccionados.has(art.id);
                return (
                  <div
                    key={art.id}
                    className={`bg-white border rounded-2xl overflow-hidden shadow-2xs hover:shadow-sm transition flex flex-col ${
                      marcado
                        ? "border-[#E00010] ring-1 ring-[#E00010]/30"
                        : "border-zinc-200 hover:border-zinc-300"
                    }`}
                  >
                    <Link
                      href={`/inventario/${art.id}`}
                      className="block relative h-36 bg-zinc-100 border-b border-zinc-100 flex items-center justify-center overflow-hidden"
                    >
                      <ArticuloImagen
                        src={art.imagen_url}
                        alt={art.descripcion}
                        iconClassName="w-10 h-10 text-zinc-300"
                      />
                      {(art.frecuencia_salidas ?? 0) > 0 && (
                        <span className="absolute top-2 left-2 inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-zinc-900/85 text-white text-[10px] font-bold">
                          <Flame className="w-3 h-3 text-amber-400" />
                          {art.frecuencia_salidas}× sal.
                        </span>
                      )}
                      <span
                        className={`absolute top-2 right-2 px-2 py-0.5 rounded-full border text-[10px] font-bold ${estiloStock(
                          art.estado_stock
                        )}`}
                      >
                        {art.stock_visible} {art.unidad}
                      </span>
                    </Link>
                    <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <Link
                            href={`/inventario/${art.id}`}
                            className="font-mono text-xs font-bold text-zinc-900 hover:text-[#E00010]"
                          >
                            {art.codigo_base}
                          </Link>
                          {modoAdmin && (
                            <input
                              type="checkbox"
                              checked={marcado}
                              onChange={() => toggleSeleccion(art.id)}
                              className="accent-[#E00010] cursor-pointer"
                            />
                          )}
                        </div>
                        <p className="text-xs font-medium text-zinc-700 line-clamp-2 mt-1">
                          {art.descripcion}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-100 text-[11px]">
                        {art.ubicacion_visible ? (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-semibold truncate">
                            <MapPin className="w-3 h-3 shrink-0" />
                            {art.ubicacion_visible}
                          </span>
                        ) : (
                          <span className="text-zinc-400">Sin ubicación</span>
                        )}
                        <span className="font-bold text-zinc-900 shrink-0">
                          {Number(art.precio_ref) > 0
                            ? `$${Number(art.precio_ref).toFixed(2)}`
                            : "—"}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Vista Computadora: tabla limpia sin recortes */}
          <div
            className={`${
              modoVista === "tabla" ? "hidden md:block" : "hidden"
            } bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-2xs`}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-zinc-900 text-white text-[11px] uppercase tracking-wider">
                    {modoAdmin && <th className="py-2.5 px-3 w-10"></th>}
                    <th className="py-2.5 px-3 w-14">Foto</th>
                    <th className="py-2.5 px-3 w-32">Código</th>
                    <th className="py-2.5 px-3">Descripción / Nombres alternos</th>
                    <th className="py-2.5 px-3 w-40">Ubicación</th>
                    <th className="py-2.5 px-3 w-24 text-right">Salidas</th>
                    <th className="py-2.5 px-3 w-28 text-right">Stock</th>
                    <th className="py-2.5 px-3 w-28">Estado</th>
                    <th className="py-2.5 px-3 w-24 text-right">Precio</th>
                    <th className="py-2.5 px-2 w-24 text-right">
                      {modoAdmin ? "Acciones" : ""}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-xs">
                  {articulos.map((art) => {
                    const marcado = seleccionados.has(art.id);
                    return (
                      <tr
                        key={art.id}
                        className={`transition group ${
                          marcado ? "bg-red-50/70" : "hover:bg-red-50/40"
                        }`}
                      >
                        {modoAdmin && (
                          <td className="py-2 px-3">
                            <input
                              type="checkbox"
                              checked={marcado}
                              onChange={() => toggleSeleccion(art.id)}
                              className="accent-[#E00010] cursor-pointer"
                            />
                          </td>
                        )}
                        <td className="py-2 px-3">
                          <Link
                            href={`/inventario/${art.id}`}
                            className="w-10 h-10 rounded-lg bg-zinc-100 border border-zinc-200 overflow-hidden flex items-center justify-center relative"
                          >
                            <ArticuloImagen
                              src={art.imagen_url}
                              alt={art.descripcion}
                              iconClassName="w-4 h-4 text-zinc-400"
                            />
                          </Link>
                        </td>
                        <td className="py-2 px-3 font-mono font-bold text-zinc-900">
                          <Link
                            href={`/inventario/${art.id}`}
                            className="hover:text-[#E00010]"
                          >
                            {art.codigo_base}
                          </Link>
                        </td>
                        <td className="py-2 px-3">
                          <Link
                            href={`/inventario/${art.id}`}
                            className="block font-medium text-zinc-900 group-hover:text-[#E00010]"
                          >
                            {art.descripcion}
                          </Link>
                          {(art.nombres_alternos || art.caracteristicas) && (
                            <p className="text-[11px] text-zinc-500 truncate max-w-xl mt-0.5">
                              {[art.nombres_alternos, art.caracteristicas]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          )}
                        </td>
                        <td className="py-2 px-3">
                          {art.ubicacion_visible ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-semibold text-[11px]">
                              <MapPin className="w-3 h-3 shrink-0" />
                              {art.ubicacion_visible}
                            </span>
                          ) : (
                            <span className="text-zinc-400">—</span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          {(art.frecuencia_salidas ?? 0) > 0 ? (
                            <span
                              title={`${art.frecuencia_salidas} despacho(s) · ${art.unidades_salidas ?? 0} unidades`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold tabular-nums"
                            >
                              <Flame className="w-3 h-3 text-[#E00010]" />
                              {art.frecuencia_salidas}×
                            </span>
                          ) : (
                            <span className="text-zinc-300 text-[11px]">—</span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right font-bold text-sm text-zinc-900 tabular-nums">
                          {art.stock_visible}
                          <span className="text-[10px] font-normal text-zinc-400 ml-1">
                            {art.unidad}
                          </span>
                        </td>
                        <td className="py-2 px-3">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full border text-[11px] font-semibold ${estiloStock(
                              art.estado_stock
                            )}`}
                          >
                            {etiquetaStock(art.estado_stock)}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right font-semibold text-zinc-700 tabular-nums">
                          {Number(art.precio_ref) > 0
                            ? `$${Number(art.precio_ref).toFixed(2)}`
                            : "—"}
                        </td>
                        <td className="py-2 px-2 text-right whitespace-nowrap">
                          {modoAdmin && puedeOperar ? (
                            <div className="inline-flex items-center gap-1">
                              {enArchivados ? (
                                <button
                                  type="button"
                                  title="Restaurar artículo"
                                  disabled={ejecutandoAccion}
                                  onClick={() =>
                                    manejarArchivarORestaurar([art.id], true)
                                  }
                                  className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  title="Archivar artículo"
                                  disabled={ejecutandoAccion}
                                  onClick={() =>
                                    manejarArchivarORestaurar([art.id], false)
                                  }
                                  className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer"
                                >
                                  <Archive className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {esAdmin && (
                                <button
                                  type="button"
                                  title="Eliminar definitivamente"
                                  disabled={ejecutandoAccion}
                                  onClick={() =>
                                    manejarEliminar(
                                      [art.id],
                                      `${art.codigo_base} — ${art.descripcion}`
                                    )
                                  }
                                  className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          ) : (
                            <Link
                              href={`/inventario/${art.id}`}
                              aria-label={`Ver ficha de ${art.codigo_base}`}
                              className="inline-flex p-1.5 rounded-lg text-zinc-400 hover:text-[#E00010] hover:bg-red-50"
                            >
                              <ChevronRight className="w-4 h-4" />
                            </Link>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {modalNuevo && (
        <NuevoArticuloModal
          almacenes={almacenes}
          almacenPorDefecto={
            almacenId !== "todos" ? almacenId : almacenes[0]?.id ?? ""
          }
          onCerrar={() => setModalNuevo(false)}
          onCreado={() => setRecargaKey((k) => k + 1)}
        />
      )}
    </div>
  );
}

function seleccionadasTodas(
  seleccionados: Set<string>,
  articulos: ArticuloBusqueda[]
): boolean {
  return articulos.every((a) => seleccionados.has(a.id));
}
