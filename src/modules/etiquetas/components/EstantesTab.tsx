"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  Plus,
  Minus,
  Trash2,
  Printer,
  FileDown,
  QrCode,
  MapPin,
  X,
  Loader2,
  Scissors,
  ExternalLink,
  FileText,
  Layers,
  Globe,
} from "lucide-react";
import type { AlmacenBasico } from "@/modules/inventario/types";
import {
  SEDES_INFO,
  sedeDesdeCodigoAlmacen,
  type CodigoSede,
  type SedeAsignada,
} from "@/lib/sedes";
import {
  extraerLetraUbicacion,
  type ModoContenidoQr,
} from "@/lib/qr-articulo";
import {
  FORMATOS_ESTANTE,
  generarPdfEstantes,
  renderCalcomaniaEstanteCanvas,
  type ColorQrEstante,
  type FormatoEstanteId,
  type ItemCalcomaniaEstante,
} from "../estantes-pdf";

export interface ArticuloEstanteCatalogo {
  id: string;
  codigo_base: string;
  descripcion: string;
  ubicaciones: {
    almacen_id: string;
    almacen_codigo: string;
    almacen_sede?: string | null;
    ubicacion: string;
    cantidad?: number;
  }[];
}

interface EstantesTabProps {
  articulos: ArticuloEstanteCatalogo[];
  almacenes: AlmacenBasico[];
  articuloPreseleccionadoId?: string | null;
  sedeUsuario?: SedeAsignada;
}

const URL_PRODUCCION_SUGERIDA = process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://tu-dominio.vercel.app";

export function EstantesTab({
  articulos,
  almacenes,
  articuloPreseleccionadoId,
  sedeUsuario,
}: EstantesTabProps) {
  const listaSedes = useMemo(() => Object.values(SEDES_INFO), []);
  const [busqueda, setBusqueda] = useState("");
  const [filtroSede, setFiltroSede] = useState<"TODAS" | CodigoSede>(() =>
    sedeUsuario && sedeUsuario !== "TODAS" ? sedeUsuario : "TODAS"
  );
  const [almacenId, setAlmacenId] = useState<string>("todos");
  const [soloConStockOUbicacion, setSoloConStockOUbicacion] =
    useState<boolean>(false);
  const [filtroPasillo, setFiltroPasillo] = useState<string>("todos");

  const [cola, setCola] = useState<ItemCalcomaniaEstante[]>(() => {
    if (!articuloPreseleccionadoId) return [];
    const art = articulos.find((a) => a.id === articuloPreseleccionadoId);
    if (!art) return [];
    const u = art.ubicaciones[0]?.ubicacion ?? "";
    return [
      {
        articuloId: art.id,
        codigo: art.codigo_base,
        descripcion: art.descripcion,
        ubicacionCompleta: u,
        letraUbicacion: extraerLetraUbicacion(u),
        copias: 1,
      },
    ];
  });

  const [previewId, setPreviewId] = useState<string | null>(
    articuloPreseleccionadoId ?? null
  );

  // Configuración visual y de QR
  const [formato, setFormato] = useState<FormatoEstanteId>("estandar");
  const [colorQr, setColorQr] = useState<ColorQrEstante>("#111111");
  const [modoQr, setModoQr] = useState<ModoContenidoQr>("url");
  const [baseUrl, setBaseUrl] = useState<string>(() =>
    typeof window !== "undefined" ? window.location.origin : URL_PRODUCCION_SUGERIDA
  );
  const [mostrarUbicacionCompleta, setMostrarUbicacionCompleta] = useState(true);

  // Modal de impresión directa
  const [modalAbierto, setModalAbierto] = useState(false);
  const [modoImpresion, setModoImpresion] = useState<"a4" | "termica">("a4");
  const [guiasCorte, setGuiasCorte] = useState(true);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [totalCalcomanias, setTotalCalcomanias] = useState(0);
  const [totalPaginas, setTotalPaginas] = useState(1);
  const [generandoPdf, setGenerandoPdf] = useState(false);

  const canvasPreviewRef = useRef<HTMLCanvasElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const lastBlobUrlRef = useRef<string | null>(null);

  const almacenesVisibles = useMemo(() => {
    if (filtroSede === "TODAS") return almacenes;
    return almacenes.filter(
      (a) => (a.sede ?? sedeDesdeCodigoAlmacen(a.codigo)) === filtroSede
    );
  }, [almacenes, filtroSede]);

  const idsAlmacenesSede = useMemo(
    () => new Set(almacenesVisibles.map((a) => a.id)),
    [almacenesVisibles]
  );

  // Extraer prefijos de pasillo/estante existentes (ej. P1, P2, P3...)
  const pasillosDisponibles = useMemo(() => {
    const set = new Set<string>();
    for (const a of articulos) {
      for (const u of a.ubicaciones) {
        if (almacenId !== "todos" && u.almacen_id !== almacenId) continue;
        if (
          almacenId === "todos" &&
          filtroSede !== "TODAS" &&
          !idsAlmacenesSede.has(u.almacen_id)
        ) {
          continue;
        }
        const limpio = u.ubicacion.trim().toUpperCase();
        if (!limpio) continue;
        const pref = limpio.split(/[\s\-_/]+/)[0];
        if (pref && pref.length <= 5) set.add(pref);
      }
    }
    return Array.from(set).sort().slice(0, 18);
  }, [articulos, almacenId, filtroSede, idsAlmacenesSede]);

  const articulosConUbicacionFiltrada = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return articulos
      .map((a) => {
        const ubicacionesEnAmbito =
          almacenId !== "todos"
            ? a.ubicaciones.filter((u) => u.almacen_id === almacenId)
            : filtroSede !== "TODAS"
            ? a.ubicaciones.filter((u) => idsAlmacenesSede.has(u.almacen_id))
            : a.ubicaciones;

        const ubiElegida =
          ubicacionesEnAmbito.find((u) => u.ubicacion.trim()) ??
          ubicacionesEnAmbito.find((u) => (u.cantidad ?? 0) > 0) ??
          ubicacionesEnAmbito[0];

        const ubicacionStr = ubiElegida?.ubicacion?.trim() ?? "";
        const stockEnAmbito = ubicacionesEnAmbito.reduce(
          (sum, u) => sum + Number(u.cantidad ?? 0),
          0
        );
        const tienePresenciaEnAmbito =
          ubicacionStr.length > 0 || stockEnAmbito !== 0;

        return {
          ...a,
          ubicacionStr,
          almacenCodigoElegido: ubiElegida?.almacen_codigo ?? "",
          stockEnAmbito,
          tienePresenciaEnAmbito,
          letraSugerida: extraerLetraUbicacion(ubicacionStr),
        };
      })
      .filter((a) => {
        if (soloConStockOUbicacion && !a.tienePresenciaEnAmbito) {
          return false;
        }
        if (filtroPasillo !== "todos") {
          if (!a.ubicacionStr.toUpperCase().startsWith(filtroPasillo)) return false;
        }
        if (!q) return true;
        return (
          a.codigo_base.toLowerCase().includes(q) ||
          a.descripcion.toLowerCase().includes(q) ||
          a.ubicacionStr.toLowerCase().includes(q)
        );
      });
  }, [
    articulos,
    almacenId,
    filtroSede,
    idsAlmacenesSede,
    soloConStockOUbicacion,
    filtroPasillo,
    busqueda,
  ]);

  const itemPreview: ItemCalcomaniaEstante = useMemo(() => {
    const encontrado =
      cola.find((c) => c.articuloId === previewId) ?? cola[0];
    if (encontrado) return encontrado;
    const sample =
      articulosConUbicacionFiltrada.find((a) => a.ubicacionStr) ??
      articulosConUbicacionFiltrada[0];
    if (sample) {
      return {
        articuloId: sample.id,
        codigo: sample.codigo_base,
        descripcion: sample.descripcion,
        ubicacionCompleta: sample.ubicacionStr,
        letraUbicacion: sample.letraSugerida === "-" ? "E" : sample.letraSugerida,
        copias: 1,
      };
    }
    return {
      articuloId: "00000000-0000-0000-0000-000000000000",
      codigo: "MOT061",
      descripcion: "ASPA DE PLASTICO TRACTOR BELARUS 1221-1523",
      ubicacionCompleta: "P1-02-03-E",
      letraUbicacion: "E",
      copias: 1,
    };
  }, [cola, previewId, articulosConUbicacionFiltrada]);

  // Renderizado en vivo del Canvas de vista previa 1:1
  useEffect(() => {
    let cancelado = false;
    const canvas = canvasPreviewRef.current;
    if (!canvas) return;
    const timer = setTimeout(() => {
      if (cancelado || !canvasPreviewRef.current) return;
      void renderCalcomaniaEstanteCanvas(canvasPreviewRef.current, itemPreview, {
        formato,
        modoQr,
        baseUrl,
        colorQr,
        mostrarUbicacionCompleta,
      });
    }, 40);
    return () => {
      cancelado = true;
      clearTimeout(timer);
    };
  }, [itemPreview, formato, modoQr, baseUrl, colorQr, mostrarUbicacionCompleta]);

  // Generar PDF dentro del modal cuando está abierto
  useEffect(() => {
    if (!modalAbierto || cola.length === 0) return;
    let cancelado = false;

    async function construir() {
      setGenerandoPdf(true);
      try {
        const res = await generarPdfEstantes(cola, {
          modo: modoImpresion,
          formato,
          modoQr,
          baseUrl,
          colorQr,
          mostrarUbicacionCompleta,
          guiasCorte: modoImpresion === "a4" && guiasCorte,
        });
        if (cancelado) {
          URL.revokeObjectURL(res.blobUrl);
          return;
        }
        if (lastBlobUrlRef.current) URL.revokeObjectURL(lastBlobUrlRef.current);
        lastBlobUrlRef.current = res.blobUrl;
        setPdfUrl(res.blobUrl);
        setTotalCalcomanias(res.totalCalcomanias);
        setTotalPaginas(res.totalPaginas);
      } finally {
        if (!cancelado) setGenerandoPdf(false);
      }
    }

    void construir();
    return () => {
      cancelado = true;
    };
  }, [
    modalAbierto,
    cola,
    modoImpresion,
    formato,
    modoQr,
    baseUrl,
    colorQr,
    mostrarUbicacionCompleta,
    guiasCorte,
  ]);

  useEffect(() => {
    return () => {
      if (lastBlobUrlRef.current) {
        URL.revokeObjectURL(lastBlobUrlRef.current);
        lastBlobUrlRef.current = null;
      }
    };
  }, []);

  function agregarACola(art: (typeof articulosConUbicacionFiltrada)[number]) {
    setCola((prev) => {
      const idx = prev.findIndex((i) => i.articuloId === art.id);
      if (idx !== -1) {
        const copia = [...prev];
        copia[idx] = { ...copia[idx], copias: Math.min(50, copia[idx].copias + 1) };
        return copia;
      }
      return [
        ...prev,
        {
          articuloId: art.id,
          codigo: art.codigo_base,
          descripcion: art.descripcion,
          ubicacionCompleta: art.ubicacionStr,
          letraUbicacion: art.letraSugerida,
          copias: 1,
        },
      ];
    });
    setPreviewId(art.id);
  }

  function agregarFiltradosLote() {
    const candidatos = articulosConUbicacionFiltrada;
    setCola((prev) => {
      const existentes = new Set(prev.map((p) => p.articuloId));
      const nuevos: ItemCalcomaniaEstante[] = [];
      for (const art of candidatos) {
        if (!existentes.has(art.id)) {
          nuevos.push({
            articuloId: art.id,
            codigo: art.codigo_base,
            descripcion: art.descripcion,
            ubicacionCompleta: art.ubicacionStr,
            letraUbicacion: art.letraSugerida,
            copias: 1,
          });
        }
      }
      return [...prev, ...nuevos];
    });
  }

  function actualizarItemCola(
    articuloId: string,
    patch: Partial<ItemCalcomaniaEstante>
  ) {
    setCola((prev) =>
      prev.map((it) => (it.articuloId === articuloId ? { ...it, ...patch } : it))
    );
  }

  function quitarDeCola(articuloId: string) {
    setCola((prev) => prev.filter((it) => it.articuloId !== articuloId));
  }

  function imprimirAhora() {
    if (!pdfUrl) return;
    try {
      const win = iframeRef.current?.contentWindow;
      if (win) {
        win.focus();
        win.print();
        return;
      }
    } catch {
      // Fallback en nueva pestaña
    }
    const w = window.open(pdfUrl, "_blank");
    if (w) {
      w.focus();
      setTimeout(() => {
        try {
          w.print();
        } catch {
          // Usuario presiona Ctrl+P
        }
      }, 650);
    }
  }

  function descargarPdfActual() {
    if (!pdfUrl) return;
    const a = document.createElement("a");
    a.href = pdfUrl;
    a.download = `Calcomanias_Estantes_${cola.length}.pdf`;
    a.click();
  }

  const fmtActual = FORMATOS_ESTANTE[formato];
  const totalUnidadesCola = cola.reduce((s, c) => s + c.copias, 0);
  const enColaIds = new Set(cola.map((c) => c.articuloId));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Izquierda: Buscador por estante/artículo + Cola */}
      <div className="lg:col-span-7 space-y-4">
        <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-zinc-800 uppercase tracking-wide">
                1 · Seleccionar artículos del estante ({articulosConUbicacionFiltrada.length} disponible{articulosConUbicacionFiltrada.length === 1 ? "" : "s"})
              </p>
              <p className="text-[11px] text-zinc-500">
                Filtra por sede, almacén o pasillo para imprimir calcomanías individuales o sacar todas las de una sede completa.
              </p>
            </div>
            {articulosConUbicacionFiltrada.length > 0 && (
              <button
                type="button"
                onClick={agregarFiltradosLote}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-[11px] font-bold shrink-0 cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>
                  Agregar todos ({articulosConUbicacionFiltrada.length})
                </span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-zinc-500">
                Sede:
              </span>
              <button
                type="button"
                onClick={() => {
                  setFiltroSede("TODAS");
                  setAlmacenId("todos");
                  setFiltroPasillo("todos");
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                  filtroSede === "TODAS"
                    ? "bg-[#E00010] text-white border-[#E00010]"
                    : "bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100"
                }`}
              >
                Todas las sedes
              </button>
              {listaSedes.map((s) => (
                <button
                  key={s.codigo}
                  type="button"
                  onClick={() => {
                    setFiltroSede(s.codigo);
                    setAlmacenId("todos");
                    setFiltroPasillo("todos");
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                    filtroSede === s.codigo
                      ? "bg-[#E00010] text-white border-[#E00010]"
                      : "bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100"
                  }`}
                >
                  {s.nombre} ({s.codigo})
                </button>
              ))}
            </div>

            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-600 cursor-pointer">
              <input
                type="checkbox"
                checked={soloConStockOUbicacion}
                onChange={(e) => setSoloConStockOUbicacion(e.target.checked)}
                className="accent-[#E00010]"
              />
              <span>Solo con stock o ubicación en sede</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="sm:col-span-2 relative">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar código, descripción o ubicación…"
                className="w-full pl-9 pr-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
              />
            </div>

            <select
              value={almacenId}
              onChange={(e) => {
                setAlmacenId(e.target.value);
                setFiltroPasillo("todos");
              }}
              className="px-3 py-2 text-xs font-semibold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010]"
            >
              <option value="todos">
                {filtroSede === "TODAS"
                  ? "Todos los almacenes"
                  : `Todos los almacenes (${filtroSede})`}
              </option>
              {almacenesVisibles.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.codigo} — {a.nombre}
                </option>
              ))}
            </select>
          </div>

          {pasillosDisponibles.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <span className="text-[11px] font-semibold text-zinc-500 shrink-0">
                Pasillo:
              </span>
              <button
                type="button"
                onClick={() => setFiltroPasillo("todos")}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border shrink-0 cursor-pointer ${
                  filtroPasillo === "todos"
                    ? "bg-[#E00010] text-white border-[#E00010]"
                    : "bg-zinc-50 text-zinc-700 border-zinc-200"
                }`}
              >
                Todos
              </button>
              {pasillosDisponibles.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setFiltroPasillo(p)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-bold border shrink-0 cursor-pointer ${
                    filtroPasillo === p
                      ? "bg-zinc-900 text-white border-zinc-900"
                      : "bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          )}

          {/* Lista completa de resultados sin tope artificial */}
          <div className="border border-zinc-200 rounded-xl max-h-72 overflow-y-auto divide-y divide-zinc-100">
            {articulosConUbicacionFiltrada.map((art) => {
              const enCola = enColaIds.has(art.id);
              return (
                <div
                  key={art.id}
                  className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-zinc-50"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-extrabold text-zinc-900">
                        {art.codigo_base}
                      </span>
                      {art.almacenCodigoElegido && (
                        <span className="px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-700 text-[10px] font-bold">
                          {art.almacenCodigoElegido}
                        </span>
                      )}
                      {art.ubicacionStr ? (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-bold">
                          <MapPin className="w-2.5 h-2.5" />
                          {art.ubicacionStr} (Letra: {art.letraSugerida})
                        </span>
                      ) : (
                        <span className="text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                          Sin ubicación asignada
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-zinc-600 truncate">
                      {art.descripcion}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => agregarACola(art)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer transition ${
                      enCola
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                        : "bg-[#E00010] hover:bg-[#B8000D] text-white"
                    }`}
                  >
                    {enCola ? "+ 1 más" : "+ Agregar"}
                  </button>
                </div>
              );
            })}
            {articulosConUbicacionFiltrada.length === 0 && (
              <p className="p-6 text-center text-xs text-zinc-500">
                No se encontraron artículos con esos filtros.
              </p>
            )}
          </div>
        </div>

        {/* 2. Cola editable de impresión */}
        <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-zinc-800 uppercase tracking-wide">
              2 · Cola de calcomanías ({cola.length} art. · {totalUnidadesCola}{" "}
              etiqueta{totalUnidadesCola === 1 ? "" : "s"})
            </p>
            {cola.length > 0 && (
              <button
                type="button"
                onClick={() => setCola([])}
                className="text-[11px] font-semibold text-zinc-500 hover:text-red-600 cursor-pointer"
              >
                Vaciar cola
              </button>
            )}
          </div>

          {cola.length === 0 ? (
            <div className="py-8 text-center bg-zinc-50 border border-dashed border-zinc-200 rounded-xl space-y-1">
              <QrCode className="w-7 h-7 text-zinc-300 mx-auto" />
              <p className="text-xs font-semibold text-zinc-600">
                Tu cola de estantes está vacía
              </p>
              <p className="text-[11px] text-zinc-500">
                Agrega repuestos arriba; puedes personalizar la letra de ubicación antes de imprimir.
              </p>
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {cola.map((it) => {
                const esPreview = itemPreview.articuloId === it.articuloId;
                return (
                  <div
                    key={it.articuloId}
                    onClick={() => setPreviewId(it.articuloId)}
                    className={`p-2.5 rounded-xl border transition cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                      esPreview
                        ? "bg-red-50/40 border-[#E00010]"
                        : "bg-zinc-50 border-zinc-200 hover:border-zinc-300"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-zinc-900 truncate">
                        <span className="font-mono text-[#E00010]">
                          {it.codigo}
                        </span>{" "}
                        · {it.descripcion}
                      </p>
                      <div
                        className="flex items-center gap-2 mt-1.5 flex-wrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <label className="text-[10px] font-semibold text-zinc-600 flex items-center gap-1">
                          Letra:
                          <input
                            type="text"
                            maxLength={4}
                            value={it.letraUbicacion}
                            onChange={(e) =>
                              actualizarItemCola(it.articuloId, {
                                letraUbicacion: e.target.value.toUpperCase(),
                              })
                            }
                            className="w-12 px-1.5 py-0.5 text-center text-xs font-extrabold uppercase bg-white border border-zinc-300 rounded-md"
                          />
                        </label>
                        <label className="text-[10px] font-semibold text-zinc-600 flex items-center gap-1">
                          Ubic.:
                          <input
                            type="text"
                            value={it.ubicacionCompleta}
                            onChange={(e) =>
                              actualizarItemCola(it.articuloId, {
                                ubicacionCompleta: e.target.value.toUpperCase(),
                              })
                            }
                            placeholder="P1-02-03-E"
                            className="w-28 px-2 py-0.5 text-[11px] font-mono uppercase bg-white border border-zinc-300 rounded-md"
                          />
                        </label>
                      </div>
                    </div>

                    <div
                      className="flex items-center gap-1 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          actualizarItemCola(it.articuloId, {
                            copias: Math.max(1, it.copias - 1),
                          })
                        }
                        className="w-7 h-7 rounded-lg bg-white border border-zinc-200 flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={it.copias}
                        onChange={(e) =>
                          actualizarItemCola(it.articuloId, {
                            copias: Math.max(
                              1,
                              Math.min(50, Number(e.target.value) || 1)
                            ),
                          })
                        }
                        className="w-11 h-7 text-center text-xs font-bold bg-white border border-zinc-200 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          actualizarItemCola(it.articuloId, {
                            copias: Math.min(50, it.copias + 1),
                          })
                        }
                        className="w-7 h-7 rounded-lg bg-white border border-zinc-200 flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => quitarDeCola(it.articuloId)}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600 hover:bg-red-50 ml-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Derecha (sticky): Vista previa 1:1 AirStrike + Config QR + Imprimir */}
      <div className="lg:col-span-5 lg:sticky lg:top-32 space-y-4">
        <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] text-zinc-500">
              <span className="font-bold text-zinc-800">
                Vista previa calcomanía ({fmtActual.nombre})
              </span>
              <span className="font-mono">
                {fmtActual.anchoMm} × {fmtActual.altoMm} mm
              </span>
            </div>

            <div className="w-full rounded-xl bg-zinc-100 border border-zinc-200 p-3 flex items-center justify-center">
              <canvas
                ref={canvasPreviewRef}
                className="paper-preview w-full max-w-[470px] h-auto bg-white shadow-sm block"
                style={{
                  aspectRatio: `${fmtActual.anchoMm} / ${fmtActual.altoMm}`,
                }}
              />
            </div>
            {cola.length === 0 && (
              <p className="text-[10px] text-zinc-400 text-center">
                Mostrando ejemplo de vista previa · Agrega artículos a la cola para imprimir.
              </p>
            )}
          </div>

          {/* Tamaño */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-bold text-zinc-700 uppercase tracking-wide">
              Tamaño de calcomanía
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(FORMATOS_ESTANTE) as FormatoEstanteId[]).map(
                (fId) => {
                  const f = FORMATOS_ESTANTE[fId];
                  const activo = formato === fId;
                  return (
                    <button
                      key={fId}
                      type="button"
                      onClick={() => setFormato(fId)}
                      className={`p-2 rounded-xl border text-left cursor-pointer transition ${
                        activo
                          ? "bg-zinc-900 text-white border-zinc-900"
                          : "bg-zinc-50 text-zinc-800 border-zinc-200 hover:border-zinc-400"
                      }`}
                    >
                      <p className="text-[11px] font-bold leading-tight">
                        {f.nombre}
                      </p>
                      <p
                        className={`text-[10px] mt-0.5 ${
                          activo ? "text-zinc-300" : "text-zinc-500"
                        }`}
                      >
                        {f.anchoMm}×{f.altoMm} mm
                      </p>
                    </button>
                  );
                }
              )}
            </div>
          </div>

          {/* Color y Modo de QR */}
          <div className="space-y-2.5 pt-2 border-t border-zinc-100">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-zinc-700 uppercase tracking-wide">
                Color del QR
              </span>
              <div className="flex items-center gap-1.5">
                {(
                  [
                    ["#111111", "Negro"],
                    ["#004C97", "Azul"],
                    ["#B8000D", "Rojo"],
                  ] as [ColorQrEstante, string][]
                ).map(([hex, lbl]) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setColorQr(hex)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                      colorQr === hex
                        ? "border-zinc-900 bg-zinc-900 text-white"
                        : "border-zinc-200 bg-zinc-50 text-zinc-700"
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-white/50"
                      style={{ backgroundColor: hex }}
                    />
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] font-bold text-zinc-700 uppercase tracking-wide block">
                Contenido del código QR
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setModoQr("url")}
                  className={`p-2 rounded-xl border text-left cursor-pointer ${
                    modoQr === "url"
                      ? "bg-[#E00010] text-white border-[#E00010]"
                      : "bg-zinc-50 text-zinc-700 border-zinc-200"
                  }`}
                >
                  <p className="text-[11px] font-bold">Enlace + Código</p>
                  <p
                    className={`text-[10px] ${
                      modoQr === "url" ? "text-red-100" : "text-zinc-500"
                    }`}
                  >
                    Cámara nativa y escáner web
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setModoQr("codigo")}
                  className={`p-2 rounded-xl border text-left cursor-pointer ${
                    modoQr === "codigo"
                      ? "bg-[#E00010] text-white border-[#E00010]"
                      : "bg-zinc-50 text-zinc-700 border-zinc-200"
                  }`}
                >
                  <p className="text-[11px] font-bold">Código interno</p>
                  <p
                    className={`text-[10px] ${
                      modoQr === "codigo" ? "text-red-100" : "text-zinc-500"
                    }`}
                  >
                    Funciona en local y nube
                  </p>
                </button>
              </div>

              {modoQr === "url" && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] font-semibold text-zinc-500 flex items-center gap-1">
                      <Globe className="w-3 h-3" />
                      Dominio base del QR:
                    </label>
                    <button
                      type="button"
                      onClick={() => setBaseUrl(URL_PRODUCCION_SUGERIDA)}
                      className="text-[10px] font-semibold text-[#E00010] hover:underline cursor-pointer"
                    >
                      Usar dominio Producción
                    </button>
                  </div>
                  <input
                    type="url"
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-[11px] font-mono bg-zinc-50 border border-zinc-200 rounded-lg"
                  />
                </div>
              )}
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-zinc-700 cursor-pointer">
              <input
                type="checkbox"
                checked={mostrarUbicacionCompleta}
                onChange={(e) => setMostrarUbicacionCompleta(e.target.checked)}
                className="accent-[#E00010]"
              />
              <span>Mostrar código de ubicación completo debajo de la letra</span>
            </label>
          </div>

          <button
            type="button"
            disabled={cola.length === 0}
            onClick={() => setModalAbierto(true)}
            className="w-full py-3 px-4 rounded-xl bg-[#E00010] hover:bg-[#B8000D] disabled:opacity-45 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>
              Vista previa e Imprimir ({totalUnidadesCola} calcomanía
              {totalUnidadesCola === 1 ? "" : "s"})
            </span>
          </button>
        </div>
      </div>

      {/* Modal de Impresión Directa de Estantes */}
      {modalAbierto && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4">
          <div className="bg-white border border-zinc-200 rounded-2xl shadow-2xl w-full max-w-6xl h-[92vh] flex flex-col overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-zinc-200 flex items-center justify-between gap-3 bg-zinc-50">
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-extrabold text-zinc-900 flex items-center gap-2">
                  <Printer className="w-4 h-4 text-[#E00010]" />
                  <span>Imprimir Calcomanías de Estante</span>
                </h2>
                <p className="text-[11px] text-zinc-500">
                  {totalCalcomanias} calcomanía(s) · {totalPaginas}{" "}
                  {modoImpresion === "a4" ? "hoja(s) A4" : "etiqueta(s) térmicas"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalAbierto(false)}
                className="p-2 rounded-xl border border-zinc-200 bg-white text-zinc-600 hover:text-zinc-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
              <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-zinc-200 p-4 space-y-4 overflow-y-auto">
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold text-zinc-700 uppercase tracking-wide">
                    Tipo de papel
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setModoImpresion("a4")}
                      className={`p-2.5 rounded-xl border text-left cursor-pointer ${
                        modoImpresion === "a4"
                          ? "bg-[#E00010] text-white border-[#E00010]"
                          : "bg-zinc-50 text-zinc-800 border-zinc-200"
                      }`}
                    >
                      <p className="text-xs font-bold">Hoja A4 (Adhesivo)</p>
                      <p
                        className={`text-[10px] ${
                          modoImpresion === "a4" ? "text-red-100" : "text-zinc-500"
                        }`}
                      >
                        {fmtActual.colsA4 * fmtActual.rowsA4} por hoja
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setModoImpresion("termica")}
                      className={`p-2.5 rounded-xl border text-left cursor-pointer ${
                        modoImpresion === "termica"
                          ? "bg-[#E00010] text-white border-[#E00010]"
                          : "bg-zinc-50 text-zinc-800 border-zinc-200"
                      }`}
                    >
                      <p className="text-xs font-bold">Tamaño exacto</p>
                      <p
                        className={`text-[10px] ${
                          modoImpresion === "termica"
                            ? "text-red-100"
                            : "text-zinc-500"
                        }`}
                      >
                        {fmtActual.anchoMm}×{fmtActual.altoMm} mm
                      </p>
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold text-zinc-700 uppercase tracking-wide">
                    Formato
                  </p>
                  <div className="grid grid-cols-1 gap-1.5">
                    {(Object.keys(FORMATOS_ESTANTE) as FormatoEstanteId[]).map(
                      (fId) => {
                        const f = FORMATOS_ESTANTE[fId];
                        return (
                          <button
                            key={fId}
                            type="button"
                            onClick={() => setFormato(fId)}
                            className={`px-3 py-2 rounded-xl border text-left text-xs cursor-pointer flex items-center justify-between ${
                              formato === fId
                                ? "bg-zinc-900 text-white border-zinc-900"
                                : "bg-zinc-50 text-zinc-800 border-zinc-200"
                            }`}
                          >
                            <span className="font-bold">{f.nombre}</span>
                            <span className="text-[11px] opacity-80">
                              {f.descripcion}
                            </span>
                          </button>
                        );
                      }
                    )}
                  </div>
                </div>

                {modoImpresion === "a4" && (
                  <label className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-50 border border-zinc-200 text-xs font-medium text-zinc-800 cursor-pointer">
                    <span className="flex items-center gap-2">
                      <Scissors className="w-3.5 h-3.5 text-zinc-600" />
                      Guías de corte entre calcomanías
                    </span>
                    <input
                      type="checkbox"
                      checked={guiasCorte}
                      onChange={(e) => setGuiasCorte(e.target.checked)}
                      className="accent-[#E00010]"
                    />
                  </label>
                )}

                <div className="space-y-2 pt-2">
                  <button
                    type="button"
                    disabled={generandoPdf || !pdfUrl}
                    onClick={imprimirAhora}
                    className="w-full py-3 px-4 rounded-xl bg-[#E00010] hover:bg-[#B8000D] disabled:opacity-45 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {generandoPdf ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Printer className="w-4 h-4" />
                    )}
                    <span>Imprimir ahora (elegir impresora)</span>
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={generandoPdf || !pdfUrl}
                      onClick={descargarPdfActual}
                      className="py-2 px-3 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      <span>Descargar PDF</span>
                    </button>
                    <button
                      type="button"
                      disabled={!pdfUrl}
                      onClick={() => pdfUrl && window.open(pdfUrl, "_blank")}
                      className="py-2 px-3 rounded-xl bg-white border border-zinc-200 hover:border-zinc-400 text-zinc-700 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Abrir pestaña</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-8 bg-zinc-800 flex flex-col min-h-[380px]">
                <div className="px-3.5 py-2 bg-zinc-900 text-zinc-300 text-[11px] flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-semibold">
                    <FileText className="w-3.5 h-3.5 text-[#E00010]" />
                    Vista previa real PDF (Calcomanías de estante)
                  </span>
                  {generandoPdf && (
                    <span className="inline-flex items-center gap-1 text-amber-300">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Generando…
                    </span>
                  )}
                </div>
                {pdfUrl ? (
                  <iframe
                    ref={iframeRef}
                    src={pdfUrl}
                    title="Vista previa PDF de calcomanías"
                    className="w-full flex-1 border-0 bg-zinc-700"
                  />
                ) : (
                  <div className="flex-1 flex items-center justify-center text-zinc-300 text-xs gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Generando hoja…
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
