"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  ArrowRight,
  Sliders,
  Search,
  Plus,
  Minus,
  Trash2,
  FileDown,
  CheckCircle2,
  XCircle,
  Clock,
  Loader2,
  AlertTriangle,
  MapPin,
  ClipboardList,
  Send,
  FileText,
  User,
  Hash,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { agruparAlmacenesPorSede } from "@/lib/sedes";
import type { AlmacenBasico, ArticuloBusqueda } from "@/modules/inventario/types";
import {
  aprobarSolicitudAction,
  crearSolicitudAction,
  rechazarSolicitudAction,
} from "../actions";
import { exportarSolicitudPdf } from "../pdf-solicitud";
import type {
  EstadoSolicitud,
  ItemCarritoSolicitud,
  SolicitudItemListado,
  TipoSolicitud,
} from "../types";

interface SolicitudesViewProps {
  almacenes: AlmacenBasico[];
  solicitudesIniciales: SolicitudItemListado[];
  clientesSugeridos: string[];
  nombreUsuarioActual: string;
  puedeOperar: boolean;
  esAdmin: boolean;
}

function estiloEstado(estado: EstadoSolicitud) {
  switch (estado) {
    case "pendiente":
      return {
        clase: "bg-amber-50 text-amber-800 border-amber-200",
        texto: "Pendiente",
        Icono: Clock,
      };
    case "aplicada":
    case "aprobada":
      return {
        clase: "bg-emerald-50 text-emerald-700 border-emerald-200",
        texto: estado === "aplicada" ? "Aprobada y aplicada" : "Aprobada",
        Icono: CheckCircle2,
      };
    case "rechazada":
      return {
        clase: "bg-red-50 text-red-700 border-red-200",
        texto: "Rechazada",
        Icono: XCircle,
      };
  }
}

export function SolicitudesView({
  almacenes,
  solicitudesIniciales,
  clientesSugeridos,
  nombreUsuarioActual,
  puedeOperar,
  esAdmin,
}: SolicitudesViewProps) {
  const router = useRouter();
  const [pestana, setPestana] = useState<"bandeja" | "nueva">("bandeja");
  const [filtroEstado, setFiltroEstado] = useState<"todas" | EstadoSolicitud>(
    "todas"
  );

  // Almacén S011 (Principal / despacho a clientes) por defecto para ajustes
  const idS011 = useMemo(
    () =>
      almacenes.find((a) => a.codigo.toUpperCase() === "S011")?.id ??
      almacenes[0]?.id ??
      "",
    [almacenes]
  );
  const idOtroAlmacen = useMemo(
    () =>
      almacenes.find((a) => a.id !== idS011)?.id ?? almacenes[1]?.id ?? "",
    [almacenes, idS011]
  );

  // Estado de formulario nueva solicitud
  const [tipo, setTipo] = useState<TipoSolicitud>("traslado");
  const [almacenOrigenId, setAlmacenOrigenId] = useState(
    idOtroAlmacen || idS011
  );
  const [almacenDestinoId, setAlmacenDestinoId] = useState(idS011);
  const [documentoOrigen, setDocumentoOrigen] = useState("");
  const [clienteReferencia, setClienteReferencia] = useState(nombreUsuarioActual);
  const [motivo, setMotivo] = useState("");
  const [items, setItems] = useState<ItemCarritoSolicitud[]>([]);

  // Buscador de artículos + dirección para ajuste (ENTRA / SALE)
  const [busqueda, setBusqueda] = useState("");
  const [direccionAjuste, setDireccionAjuste] = useState<"entra" | "sale">(
    "entra"
  );
  const [cantidadInicial, setCantidadInicial] = useState(1);
  const [resultados, setResultados] = useState<ArticuloBusqueda[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [busquedaRealizada, setBusquedaRealizada] = useState(false);

  // Modal de aprobación exigiendo Correlativo de Profit
  const [solicitudPorAprobar, setSolicitudPorAprobar] =
    useState<SolicitudItemListado | null>(null);
  const [correlativoProfitModal, setCorrelativoProfitModal] = useState("");
  const [errorModal, setErrorModal] = useState<string | null>(null);

  // Mensajes y cargas
  const [enviando, setEnviando] = useState(false);
  const [procesandoId, setProcesandoId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const almacenOrigenObj = useMemo(
    () => almacenes.find((a) => a.id === almacenOrigenId) ?? null,
    [almacenes, almacenOrigenId]
  );
  const almacenDestinoObj = useMemo(
    () => almacenes.find((a) => a.id === almacenDestinoId) ?? null,
    [almacenes, almacenDestinoId]
  );

  useEffect(() => {
    const q = busqueda.trim();
    if (!q) return;

    let cancelado = false;
    const timer = setTimeout(async () => {
      setBuscando(true);
      try {
        const supabase = createClient();
        const { data, error } = await supabase.rpc("buscar_articulos", {
          p_termino: q,
          p_almacen_id: almacenOrigenId || undefined,
          p_estado: "todos",
          p_limite: 15,
        });
        if (!cancelado) {
          if (error) {
            setErrorMsg(`Error al buscar artículos: ${error.message}`);
            setResultados([]);
          } else {
            setResultados((data ?? []) as unknown as ArticuloBusqueda[]);
          }
          setBusquedaRealizada(true);
        }
      } finally {
        if (!cancelado) setBuscando(false);
      }
    }, 200);

    return () => {
      cancelado = true;
      clearTimeout(timer);
    };
  }, [busqueda, almacenOrigenId]);

  const solicitudesFiltradas = useMemo(() => {
    if (filtroEstado === "todas") return solicitudesIniciales;
    return solicitudesIniciales.filter((s) => s.estado === filtroEstado);
  }, [solicitudesIniciales, filtroEstado]);

  const pendientesCount = useMemo(
    () => solicitudesIniciales.filter((s) => s.estado === "pendiente").length,
    [solicitudesIniciales]
  );

  function cambiarTipo(nuevoTipo: TipoSolicitud) {
    setTipo(nuevoTipo);
    setErrorMsg(null);
    if (nuevoTipo === "ajuste") {
      // Por defecto S011 (despacho a clientes) para ajustes y cambios
      if (idS011) setAlmacenOrigenId(idS011);
    } else {
      // En traslados asegurar origen != destino y cantidades positivas
      setItems((prev) =>
        prev.map((it) => ({
          ...it,
          cantidad: Math.max(1, Math.abs(it.cantidad)),
        }))
      );
      if (almacenOrigenId === almacenDestinoId && idOtroAlmacen) {
        setAlmacenOrigenId(idOtroAlmacen);
        setAlmacenDestinoId(idS011);
      }
    }
  }

  function invertirRutaTraslado() {
    const prevOrigen = almacenOrigenId;
    setAlmacenOrigenId(almacenDestinoId);
    setAlmacenDestinoId(prevOrigen);
  }

  function agregarItem(art: ArticuloBusqueda) {
    const absCant = Math.max(1, Math.abs(Math.trunc(cantidadInicial || 1)));
    const cantAgregar =
      tipo === "traslado"
        ? absCant
        : direccionAjuste === "entra"
          ? absCant
          : -absCant;

    setItems((prev) => {
      const idx = prev.findIndex((x) => x.articulo_id === art.id);
      if (idx >= 0) {
        const copia = [...prev];
        const actual = copia[idx];
        const sumada = actual.cantidad + cantAgregar;
        copia[idx] = {
          ...actual,
          cantidad: sumada === 0 ? cantAgregar : sumada,
        };
        return copia;
      }
      return [
        ...prev,
        {
          articulo_id: art.id,
          codigo_base: art.codigo_base,
          descripcion: art.descripcion,
          unidad: art.unidad || "UNI",
          ubicacion: art.ubicacion_visible,
          stock_actual: art.stock_visible,
          cantidad: cantAgregar,
        },
      ];
    });
    setBusqueda("");
    setResultados([]);
    setBusquedaRealizada(false);
    setCantidadInicial(1);
    setErrorMsg(null);
  }

  function cambiarCantidadAbsoluta(
    articuloId: string,
    nuevaAbs: number,
    signo?: 1 | -1
  ) {
    if (!Number.isFinite(nuevaAbs)) return;
    const absVal = Math.max(1, Math.abs(Math.trunc(nuevaAbs)));
    setItems((prev) =>
      prev.map((it) => {
        if (it.articulo_id !== articuloId) return it;
        if (tipo === "traslado") return { ...it, cantidad: absVal };
        const s = signo ?? (it.cantidad < 0 ? -1 : 1);
        return { ...it, cantidad: s * absVal };
      })
    );
  }

  function quitarItem(articuloId: string) {
    setItems((prev) => prev.filter((it) => it.articulo_id !== articuloId));
  }

  async function enviarSolicitud(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setOkMsg(null);

    if (!items.length) {
      setErrorMsg("Agrega al menos un artículo antes de enviar la solicitud.");
      return;
    }
    if (items.some((it) => it.cantidad === 0)) {
      setErrorMsg("Ningún artículo puede tener cantidad 0.");
      return;
    }
    if (tipo === "traslado" && almacenOrigenId === almacenDestinoId) {
      setErrorMsg("El almacén DESDE y el almacén AL deben ser diferentes.");
      return;
    }
    if (!motivo.trim()) {
      setErrorMsg("Describe el detalle o motivo de la solicitud.");
      return;
    }

    setEnviando(true);
    try {
      const res = await crearSolicitudAction({
        tipo,
        almacen_origen_id: almacenOrigenId,
        almacen_destino_id: tipo === "traslado" ? almacenDestinoId : null,
        documento_origen: documentoOrigen,
        cliente_referencia: clienteReferencia,
        motivo,
        items: items.map((it) => ({
          articulo_id: it.articulo_id,
          cantidad: it.cantidad,
        })),
      });

      if (res.error) {
        setErrorMsg(res.error);
        return;
      }

      setOkMsg(
        `Solicitud ${res.solicitud?.correlativo ?? ""} registrada en estado pendiente.`
      );
      setItems([]);
      setDocumentoOrigen("");
      setMotivo("");
      setPestana("bandeja");
      router.refresh();
    } finally {
      setEnviando(false);
    }
  }

  function abrirModalAprobacion(sol: SolicitudItemListado) {
    setSolicitudPorAprobar(sol);
    setCorrelativoProfitModal("");
    setErrorModal(null);
  }

  async function confirmarAprobacion(e: React.FormEvent) {
    e.preventDefault();
    if (!solicitudPorAprobar) return;
    const corr = correlativoProfitModal.trim();
    if (!corr) {
      setErrorModal(
        "Debes ingresar el correlativo asignado por Profit para aprobar y aplicar."
      );
      return;
    }

    setErrorModal(null);
    setErrorMsg(null);
    setOkMsg(null);
    setProcesandoId(solicitudPorAprobar.id);
    try {
      const res = await aprobarSolicitudAction(solicitudPorAprobar.id, corr);
      if (res.error) {
        setErrorModal(res.error);
        return;
      }
      setOkMsg(
        `Solicitud ${solicitudPorAprobar.correlativo} aprobada y aplicada con Correlativo Profit ${corr}.`
      );
      setSolicitudPorAprobar(null);
      setCorrelativoProfitModal("");
      router.refresh();
    } finally {
      setProcesandoId(null);
    }
  }

  async function manejarRechazar(sol: SolicitudItemListado) {
    const razon = window.prompt(
      `Motivo del rechazo para ${sol.correlativo} (opcional):`
    );
    if (razon === null) return;

    setErrorMsg(null);
    setOkMsg(null);
    setProcesandoId(sol.id);
    try {
      const res = await rechazarSolicitudAction(sol.id, razon);
      if (res.error) {
        setErrorMsg(res.error);
        return;
      }
      setOkMsg(`Solicitud ${sol.correlativo} marcada como rechazada.`);
      router.refresh();
    } finally {
      setProcesandoId(null);
    }
  }

  const totalEntraForm = items
    .filter((i) => i.cantidad > 0)
    .reduce((acc, i) => acc + i.cantidad, 0);
  const totalSaleForm = items
    .filter((i) => i.cantidad < 0)
    .reduce((acc, i) => acc + Math.abs(i.cantidad), 0);

  return (
    <div className="space-y-4">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 flex items-center gap-2">
            <ClipboardList className="w-6 h-6 text-[#E00010]" />
            Solicitudes de Traslados y Ajustes
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 mt-0.5">
            Traslados entre almacenes, cambios de producto o variantes de kit, con correlativo Profit obligatorio al aprobar y comprobante PDF.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPestana("bandeja")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
              pestana === "bandeja"
                ? "bg-zinc-900 text-white border-zinc-900"
                : "bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50"
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            <span>Bandeja</span>
            {pendientesCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#E00010] text-white">
                {pendientesCount}
              </span>
            )}
          </button>

          {puedeOperar && (
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setOkMsg(null);
                setPestana("nueva");
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#E00010] text-white hover:bg-[#b8000d] transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Nueva solicitud</span>
            </button>
          )}
        </div>
      </div>

      {/* Alertas de estado */}
      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-xs sm:text-sm flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {okMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 text-xs sm:text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{okMsg}</span>
        </div>
      )}

      {/* PESTAÑA: NUEVA SOLICITUD */}
      {pestana === "nueva" && puedeOperar && (
        <form onSubmit={enviarSolicitud} className="space-y-4">
          <div className="bg-white rounded-2xl border border-zinc-200 p-4 sm:p-5 space-y-4">
            {/* Selector de tipo */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => cambiarTipo("traslado")}
                className={`flex items-start gap-3 p-3.5 rounded-xl border text-left transition cursor-pointer ${
                  tipo === "traslado"
                    ? "bg-blue-700 text-white border-blue-700 shadow-sm"
                    : "bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50"
                }`}
              >
                <ArrowLeftRight className="w-5 h-5 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold">Solicitud de Traslado</p>
                  <p
                    className={`text-xs mt-0.5 ${
                      tipo === "traslado" ? "text-blue-100" : "text-zinc-500"
                    }`}
                  >
                    Mover mercancía indicando claramente DESDE qué almacén sale y AL almacén que llega.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => cambiarTipo("ajuste")}
                className={`flex items-start gap-3 p-3.5 rounded-xl border text-left transition cursor-pointer ${
                  tipo === "ajuste"
                    ? "bg-amber-600 text-white border-amber-600 shadow-sm"
                    : "bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50"
                }`}
              >
                <Sliders className="w-5 h-5 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold">
                    Solicitud de Ajuste / Cambio de Producto
                  </p>
                  <p
                    className={`text-xs mt-0.5 ${
                      tipo === "ajuste" ? "text-amber-100" : "text-zinc-500"
                    }`}
                  >
                    Cambios de producto, variantes de kit o conteo físico: define claramente qué ENTRA y qué SALE (S011 por defecto).
                  </p>
                </div>
              </button>
            </div>

            {/* BLOQUE RUTA CLARA (TRASLADO) vs ALMACÉN PRINCIPAL S011 (AJUSTE) */}
            {tipo === "traslado" ? (
              <div className="rounded-xl bg-blue-50/70 border border-blue-200 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-blue-900">
                    Ruta del traslado
                  </span>
                  {almacenOrigenObj && almacenDestinoObj && (
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-blue-200 text-xs font-bold">
                      <span className="text-zinc-500 font-semibold">DESDE</span>
                      <span className="text-[#E00010]">
                        {almacenOrigenObj.codigo}
                      </span>
                      <ArrowRight className="w-4 h-4 text-blue-600" />
                      <span className="text-zinc-500 font-semibold">AL</span>
                      <span className="text-emerald-700">
                        {almacenDestinoObj.codigo}
                      </span>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-end gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1">
                      DESDE (Almacén de origen)
                    </label>
                    <select
                      value={almacenOrigenId}
                      onChange={(e) => setAlmacenOrigenId(e.target.value)}
                      className="w-full rounded-xl border border-blue-200 px-3 py-2 text-sm bg-white font-medium focus:outline-none focus:border-blue-600"
                    >
                      {(() => {
                        const { s01, s02 } = agruparAlmacenesPorSede(almacenes);
                        return (
                          <>
                            {s01.length > 0 && (
                              <optgroup label="Sede Principal (S01)">
                                {s01.map((al) => (
                                  <option key={al.id} value={al.id}>
                                    {al.codigo} · {al.nombre}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {s02.length > 0 && (
                              <optgroup label="Sucursal 2 (S02)">
                                {s02.map((al) => (
                                  <option key={al.id} value={al.id}>
                                    {al.codigo} · {al.nombre}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                          </>
                        );
                      })()}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={invertirRutaTraslado}
                    title="Invertir origen y destino"
                    className="h-9 px-3 rounded-xl border border-blue-200 bg-white text-blue-700 hover:bg-blue-100 inline-flex items-center justify-center gap-1 text-xs font-semibold cursor-pointer"
                  >
                    <ArrowLeftRight className="w-4 h-4" />
                    <span className="md:hidden">Invertir ruta</span>
                  </button>

                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1">
                      AL (Almacén de destino)
                    </label>
                    <select
                      value={almacenDestinoId}
                      onChange={(e) => setAlmacenDestinoId(e.target.value)}
                      className="w-full rounded-xl border border-blue-200 px-3 py-2 text-sm bg-white font-medium focus:outline-none focus:border-blue-600"
                    >
                      {(() => {
                        const { s01, s02 } = agruparAlmacenesPorSede(almacenes);
                        return (
                          <>
                            {s01.length > 0 && (
                              <optgroup label="Sede Principal (S01)">
                                {s01.map((al) => (
                                  <option key={al.id} value={al.id}>
                                    {al.codigo} · {al.nombre}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {s02.length > 0 && (
                              <optgroup label="Sucursal 2 (S02)">
                                {s02.map((al) => (
                                  <option key={al.id} value={al.id}>
                                    {al.codigo} · {al.nombre}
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
              </div>
            ) : (
              <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-3.5 grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-zinc-700 mb-1">
                    Almacén donde se aplica el ajuste / cambio
                  </label>
                  <select
                    value={almacenOrigenId}
                    onChange={(e) => setAlmacenOrigenId(e.target.value)}
                    className="w-full rounded-xl border border-amber-200 px-3 py-2 text-sm bg-white font-medium focus:outline-none focus:border-amber-600"
                  >
                    {(() => {
                      const { s01, s02 } = agruparAlmacenesPorSede(almacenes);
                      return (
                        <>
                          {s01.length > 0 && (
                            <optgroup label="Sede Principal (S01)">
                              {s01.map((al) => (
                                <option key={al.id} value={al.id}>
                                  {al.codigo} · {al.nombre}
                                  {al.codigo.toUpperCase() === "S011"
                                    ? " (Despacho clientes)"
                                    : ""}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          {s02.length > 0 && (
                            <optgroup label="Sucursal 2 (S02)">
                              {s02.map((al) => (
                                <option key={al.id} value={al.id}>
                                  {al.codigo} · {al.nombre}
                                  {al.codigo.toUpperCase() === "S021"
                                    ? " (Despacho clientes)"
                                    : ""}
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </>
                      );
                    })()}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-zinc-700 mb-1">
                    Documento Origen (Nota de entrega / Factura)
                  </label>
                  <div className="relative">
                    <FileText className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={documentoOrigen}
                      onChange={(e) => setDocumentoOrigen(e.target.value)}
                      placeholder="Ej: N/E 36001167"
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-amber-200 bg-white text-sm focus:outline-none focus:border-amber-600"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Cliente y/o Solicitante + Detalle / Motivo */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Cliente y/o Solicitante
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    list="lista-clientes-solicitudes"
                    value={clienteReferencia}
                    onChange={(e) => setClienteReferencia(e.target.value)}
                    placeholder="Nombre del cliente o solicitante..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-[#E00010]"
                  />
                  <datalist id="lista-clientes-solicitudes">
                    <option value={nombreUsuarioActual} />
                    {clientesSugeridos.map((nom) => (
                      <option key={nom} value={nom} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Detalle / Motivo <span className="text-[#E00010]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  placeholder={
                    tipo === "traslado"
                      ? "Ej: Venta realizada desde exhibidor"
                      : "Ej: Cliente solicita cambio de producto / variante de kit"
                  }
                  className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm focus:outline-none focus:border-[#E00010]"
                />
              </div>
            </div>

            {/* Buscador inteligente de artículos + ENTRA/SALE + Cantidad */}
            <div className="relative">
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                {tipo === "ajuste"
                  ? "Agregar artículos que ENTRAN o SALEN"
                  : "Agregar artículos al traslado"}
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                {tipo === "ajuste" && (
                  <div className="inline-flex rounded-xl border border-zinc-200 bg-zinc-50 p-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setDireccionAjuste("entra")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                        direccionAjuste === "entra"
                          ? "bg-emerald-600 text-white shadow-xs"
                          : "text-zinc-600 hover:text-zinc-900"
                      }`}
                    >
                      + ENTRA
                    </button>
                    <button
                      type="button"
                      onClick={() => setDireccionAjuste("sale")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                        direccionAjuste === "sale"
                          ? "bg-[#E00010] text-white shadow-xs"
                          : "text-zinc-600 hover:text-zinc-900"
                      }`}
                    >
                      − SALE
                    </button>
                  </div>
                )}

                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={busqueda}
                    onChange={(e) => {
                      const v = e.target.value;
                      setBusqueda(v);
                      if (!v.trim()) {
                        setResultados([]);
                        setBusquedaRealizada(false);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && resultados.length > 0) {
                        e.preventDefault();
                        agregarItem(resultados[0]);
                      }
                    }}
                    placeholder="Busca por código, descripción, nombre alterno o ubicación..."
                    className="w-full pl-9 pr-9 py-2.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-[#E00010]"
                  />
                  {buscando && (
                    <Loader2 className="w-4 h-4 text-zinc-400 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <label className="text-xs font-semibold text-zinc-600 whitespace-nowrap">
                    Cant.:
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={cantidadInicial}
                    onChange={(e) =>
                      setCantidadInicial(Math.max(1, Number(e.target.value) || 1))
                    }
                    className="w-20 text-center rounded-xl border border-zinc-200 py-2.5 text-sm font-bold focus:outline-none focus:border-[#E00010]"
                  />
                </div>
              </div>

              {resultados.length > 0 && (
                <div className="mt-1.5 bg-white border border-zinc-200 rounded-xl shadow-lg max-h-64 overflow-y-auto divide-y divide-zinc-100">
                  {resultados.map((art) => (
                    <button
                      key={art.id}
                      type="button"
                      onClick={() => agregarItem(art)}
                      className="w-full px-3 py-2.5 text-left hover:bg-red-50/60 flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-zinc-900 font-mono">
                            {art.codigo_base}
                          </span>
                          {art.ubicacion_visible && (
                            <span className="inline-flex items-center gap-0.5 text-[11px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-700">
                              <MapPin className="w-3 h-3" />
                              {art.ubicacion_visible}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-600 truncate mt-0.5">
                          {art.descripcion}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <span className="text-xs font-bold text-zinc-800 block">
                          {almacenOrigenObj?.codigo ?? "Stock"}:{" "}
                          {art.stock_visible} {art.unidad}
                          {art.stock_total !== art.stock_visible && (
                            <span className="text-[10px] font-normal text-zinc-400 ml-1">
                              (Tot: {art.stock_total})
                            </span>
                          )}
                        </span>
                        <span
                          className={`inline-block text-[11px] font-bold ${
                            tipo === "ajuste" && direccionAjuste === "entra"
                              ? "text-emerald-700"
                              : "text-[#E00010]"
                          }`}
                        >
                          {tipo === "ajuste"
                            ? direccionAjuste === "entra"
                              ? `+ ENTRA (${cantidadInicial || 1})`
                              : `− SALE (${cantidadInicial || 1})`
                            : `+ Agregar (${cantidadInicial || 1})`}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {busquedaRealizada &&
                !buscando &&
                resultados.length === 0 &&
                busqueda.trim() && (
                  <div className="mt-1.5 bg-zinc-50 border border-zinc-200 rounded-xl px-3.5 py-2.5 text-xs text-zinc-500">
                    No se encontraron artículos activos que coincidan con &ldquo;
                    {busqueda.trim()}&rdquo;.
                  </div>
                )}
            </div>

            {/* Tabla clara de artículos seleccionados */}
            <div className="border border-zinc-200 rounded-xl overflow-hidden">
              <div className="bg-zinc-900 text-white px-3.5 py-2 text-xs font-semibold flex flex-wrap items-center justify-between gap-2">
                <span>Artículos en la solicitud ({items.length})</span>
                {tipo === "ajuste" ? (
                  <span className="text-[11px] font-normal flex items-center gap-3">
                    <span className="text-emerald-300 font-bold">
                      ENTRA: {totalEntraForm} u.
                    </span>
                    <span className="text-red-300 font-bold">
                      SALE: {totalSaleForm} u.
                    </span>
                  </span>
                ) : (
                  <span className="text-[11px] text-zinc-300 font-normal">
                    Ruta: {almacenOrigenObj?.codigo ?? "?"} →{" "}
                    {almacenDestinoObj?.codigo ?? "?"} · Total:{" "}
                    {items.reduce((acc, it) => acc + Math.abs(it.cantidad), 0)} u.
                  </span>
                )}
              </div>

              {items.length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-500">
                  {tipo === "ajuste"
                    ? "Selecciona si el artículo ENTRA o SALE y agrégalo con el buscador de arriba."
                    : "Usa el buscador de arriba para agregar los artículos a trasladar."}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-zinc-50 border-b border-zinc-200 text-zinc-600">
                        <th className="text-left px-3 py-2 font-semibold">
                          Artículo
                        </th>
                        {tipo === "traslado" ? (
                          <>
                            <th className="text-center px-2 py-2 font-semibold">
                              DESDE
                            </th>
                            <th className="text-center px-2 py-2 font-semibold">
                              AL
                            </th>
                            <th className="text-center px-3 py-2 font-semibold">
                              CANT.
                            </th>
                          </>
                        ) : (
                          <>
                            <th className="text-center px-2 py-2 font-semibold text-emerald-700">
                              ENTRA
                            </th>
                            <th className="text-center px-2 py-2 font-semibold text-[#E00010]">
                              SALE
                            </th>
                            <th className="text-center px-3 py-2 font-semibold">
                              AJUSTAR
                            </th>
                          </>
                        )}
                        <th className="px-2 py-2 w-9" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {items.map((it) => {
                        const esEntra = it.cantidad > 0;
                        const absCant = Math.abs(it.cantidad);
                        const stockResultante =
                          tipo === "traslado"
                            ? it.stock_actual - absCant
                            : it.stock_actual + it.cantidad;

                        return (
                          <tr key={it.articulo_id}>
                            <td className="px-3 py-2.5 min-w-[200px]">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono font-bold text-zinc-900">
                                  {it.codigo_base}
                                </span>
                                <span className="text-[11px] text-zinc-500">
                                  {almacenOrigenObj?.codigo ?? "Stock"}:{" "}
                                  <strong>{it.stock_actual}</strong> →{" "}
                                  <strong
                                    className={
                                      stockResultante < 0
                                        ? "text-[#E00010]"
                                        : "text-zinc-900"
                                    }
                                  >
                                    {stockResultante}
                                  </strong>
                                </span>
                              </div>
                              <p className="text-[11px] text-zinc-600 truncate max-w-sm">
                                {it.descripcion}
                              </p>
                            </td>

                            {tipo === "traslado" ? (
                              <>
                                <td className="px-2 py-2.5 text-center whitespace-nowrap">
                                  <span className="inline-block px-2 py-0.5 rounded bg-red-50 text-[#E00010] font-bold">
                                    {almacenOrigenObj?.codigo ?? "—"}
                                  </span>
                                </td>
                                <td className="px-2 py-2.5 text-center whitespace-nowrap">
                                  <span className="inline-block px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold">
                                    {almacenDestinoObj?.codigo ?? "—"}
                                  </span>
                                </td>
                                <td className="px-3 py-2.5">
                                  <div className="flex items-center justify-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        cambiarCantidadAbsoluta(
                                          it.articulo_id,
                                          absCant - 1
                                        )
                                      }
                                      className="w-7 h-7 rounded-lg border border-zinc-200 flex items-center justify-center hover:bg-zinc-100 cursor-pointer"
                                    >
                                      <Minus className="w-3.5 h-3.5" />
                                    </button>
                                    <input
                                      type="number"
                                      min={1}
                                      value={absCant}
                                      onChange={(e) =>
                                        cambiarCantidadAbsoluta(
                                          it.articulo_id,
                                          Number(e.target.value)
                                        )
                                      }
                                      className="w-14 text-center rounded-lg border border-zinc-200 py-1 text-sm font-bold"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        cambiarCantidadAbsoluta(
                                          it.articulo_id,
                                          absCant + 1
                                        )
                                      }
                                      className="w-7 h-7 rounded-lg border border-zinc-200 flex items-center justify-center hover:bg-zinc-100 cursor-pointer"
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </>
                            ) : (
                              <>
                                <td className="px-2 py-2.5 text-center whitespace-nowrap">
                                  {esEntra ? (
                                    <span className="inline-block px-2.5 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 font-extrabold text-sm">
                                      +{absCant}
                                    </span>
                                  ) : (
                                    <span className="text-zinc-300">—</span>
                                  )}
                                </td>
                                <td className="px-2 py-2.5 text-center whitespace-nowrap">
                                  {!esEntra ? (
                                    <span className="inline-block px-2.5 py-0.5 rounded-lg bg-red-50 text-[#E00010] font-extrabold text-sm">
                                      {absCant}
                                    </span>
                                  ) : (
                                    <span className="text-zinc-300">—</span>
                                  )}
                                </td>
                                <td className="px-3 py-2.5">
                                  <div className="flex items-center justify-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        cambiarCantidadAbsoluta(
                                          it.articulo_id,
                                          absCant,
                                          esEntra ? -1 : 1
                                        )
                                      }
                                      className={`px-2 h-7 rounded-lg text-[11px] font-bold border cursor-pointer ${
                                        esEntra
                                          ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                                          : "bg-red-50 text-[#E00010] border-red-200 hover:bg-red-100"
                                      }`}
                                      title="Cambiar entre ENTRA y SALE"
                                    >
                                      {esEntra ? "ENTRA" : "SALE"}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        cambiarCantidadAbsoluta(
                                          it.articulo_id,
                                          absCant - 1
                                        )
                                      }
                                      className="w-7 h-7 rounded-lg border border-zinc-200 flex items-center justify-center hover:bg-zinc-100 cursor-pointer"
                                    >
                                      <Minus className="w-3.5 h-3.5" />
                                    </button>
                                    <input
                                      type="number"
                                      min={1}
                                      value={absCant}
                                      onChange={(e) =>
                                        cambiarCantidadAbsoluta(
                                          it.articulo_id,
                                          Number(e.target.value)
                                        )
                                      }
                                      className="w-14 text-center rounded-lg border border-zinc-200 py-1 text-sm font-bold"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        cambiarCantidadAbsoluta(
                                          it.articulo_id,
                                          absCant + 1
                                        )
                                      }
                                      className="w-7 h-7 rounded-lg border border-zinc-200 flex items-center justify-center hover:bg-zinc-100 cursor-pointer"
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </>
                            )}

                            <td className="px-2 py-2.5 text-center">
                              <button
                                type="button"
                                onClick={() => quitarItem(it.articulo_id)}
                                className="w-7 h-7 rounded-lg text-zinc-400 hover:text-red-600 hover:bg-red-50 inline-flex items-center justify-center cursor-pointer"
                                title="Quitar"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPestana("bandeja")}
                className="px-4 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={enviando || items.length === 0}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#E00010] text-white text-xs font-bold hover:bg-[#b8000d] disabled:opacity-50 cursor-pointer"
              >
                {enviando ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>Enviar solicitud</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* PESTAÑA: BANDEJA DE SOLICITUDES */}
      {pestana === "bandeja" && (
        <div className="space-y-3">
          {/* Filtros de estado */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "todas", label: `Todas (${solicitudesIniciales.length})` },
                { id: "pendiente", label: `Pendientes (${pendientesCount})` },
                { id: "aplicada", label: "Aprobadas y aplicadas" },
                { id: "rechazada", label: "Rechazadas" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFiltroEstado(f.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                  filtroEstado === f.id
                    ? "bg-zinc-900 text-white border-zinc-900"
                    : "bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-50"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {solicitudesFiltradas.length === 0 ? (
            <div className="bg-white rounded-2xl border border-zinc-200 p-10 text-center space-y-2">
              <ClipboardList className="w-9 h-9 text-zinc-300 mx-auto" />
              <p className="text-sm font-semibold text-zinc-700">
                No hay solicitudes en esta vista
              </p>
              <p className="text-xs text-zinc-500">
                Crea una nueva solicitud de traslado o ajuste/cambio para llevar registro auditable y generar su comprobante PDF.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {solicitudesFiltradas.map((sol) => {
                const st = estiloEstado(sol.estado);
                const IconoEstado = st.Icono;
                const estaCargando = procesandoId === sol.id;

                return (
                  <div
                    key={sol.id}
                    className="bg-white rounded-2xl border border-zinc-200 p-4 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-zinc-900">
                            {sol.correlativo}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                              sol.tipo === "traslado"
                                ? "bg-blue-50 text-blue-700 border-blue-200"
                                : "bg-amber-50 text-amber-800 border-amber-200"
                            }`}
                          >
                            {sol.tipo === "traslado" ? (
                              <ArrowLeftRight className="w-3 h-3" />
                            ) : (
                              <Sliders className="w-3 h-3" />
                            )}
                            {sol.tipo === "traslado"
                              ? "Traslado"
                              : "Ajuste / Cambio"}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${st.clase}`}
                          >
                            <IconoEstado className="w-3 h-3" />
                            {st.texto}
                          </span>
                          {sol.correlativo_profit && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-zinc-900 text-white font-mono">
                              <Hash className="w-3 h-3 text-red-400" />
                              Profit: {sol.correlativo_profit}
                            </span>
                          )}
                        </div>

                        {/* Ruta visual destacada o Almacén del ajuste */}
                        {sol.tipo === "traslado" ? (
                          <div className="inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50/70 border border-blue-200/80 text-xs">
                            <span className="text-zinc-500 font-semibold">
                              DESDE:
                            </span>
                            <span className="font-bold text-[#E00010]">
                              {sol.almacen_origen
                                ? `${sol.almacen_origen.codigo} · ${sol.almacen_origen.nombre}`
                                : "—"}
                            </span>
                            <ArrowRight className="w-3.5 h-3.5 text-blue-600" />
                            <span className="text-zinc-500 font-semibold">
                              AL:
                            </span>
                            <span className="font-bold text-emerald-700">
                              {sol.almacen_destino
                                ? `${sol.almacen_destino.codigo} · ${sol.almacen_destino.nombre}`
                                : "—"}
                            </span>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-700">
                            <span>
                              <strong className="text-zinc-500">Almacén:</strong>{" "}
                              <strong className="text-zinc-900">
                                {sol.almacen_origen
                                  ? `${sol.almacen_origen.codigo} · ${sol.almacen_origen.nombre}`
                                  : "—"}
                              </strong>
                            </span>
                            {sol.documento_origen && (
                              <span>
                                <strong className="text-zinc-500">
                                  Doc. origen:
                                </strong>{" "}
                                <strong className="font-mono text-zinc-900">
                                  {sol.documento_origen}
                                </strong>
                              </span>
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-600">
                          {sol.cliente_referencia && (
                            <span>
                              <strong className="text-zinc-700">
                                Cliente / Solicitante:
                              </strong>{" "}
                              {sol.cliente_referencia}
                            </span>
                          )}
                          <span>
                            <strong className="text-zinc-700">Detalle:</strong>{" "}
                            {sol.motivo}
                          </span>
                        </div>

                        <p className="text-[11px] text-zinc-400">
                          Registrado por{" "}
                          <span className="text-zinc-600 font-medium">
                            {sol.solicitante?.nombre ?? "Usuario"}
                          </span>{" "}
                          el {new Date(sol.fecha).toLocaleString("es-VE")}
                          {sol.aprobador?.nombre && sol.resuelto_en && (
                            <>
                              {" "}
                              · Resuelto por{" "}
                              <span className="text-zinc-600 font-medium">
                                {sol.aprobador.nombre}
                              </span>{" "}
                              el {new Date(sol.resuelto_en).toLocaleString("es-VE")}
                            </>
                          )}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => exportarSolicitudPdf(sol)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-700 hover:border-zinc-400 hover:bg-zinc-50 cursor-pointer"
                        >
                          <FileDown className="w-3.5 h-3.5 text-[#E00010]" />
                          <span>PDF</span>
                        </button>

                        {esAdmin && sol.estado === "pendiente" && (
                          <>
                            <button
                              type="button"
                              disabled={estaCargando}
                              onClick={() => abrirModalAprobacion(sol)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                            >
                              {estaCargando ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              )}
                              <span>Aprobar y aplicar</span>
                            </button>
                            <button
                              type="button"
                              disabled={estaCargando}
                              onClick={() => manejarRechazar(sol)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 disabled:opacity-50 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Rechazar</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Tabla de detalle diferenciada: DESDE/AL para Traslados vs ENTRA/SALE para Ajustes */}
                    <div className="bg-zinc-50 rounded-xl border border-zinc-200/70 overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-zinc-200/80 text-zinc-500">
                            <th className="text-left px-3 py-1.5 font-semibold">
                              Código
                            </th>
                            <th className="text-left px-3 py-1.5 font-semibold">
                              Descripción
                            </th>
                            {sol.tipo === "traslado" ? (
                              <>
                                <th className="text-center px-2 py-1.5 font-semibold">
                                  DESDE
                                </th>
                                <th className="text-center px-2 py-1.5 font-semibold">
                                  AL
                                </th>
                                <th className="text-right px-3 py-1.5 font-semibold">
                                  Cant.
                                </th>
                              </>
                            ) : (
                              <>
                                <th className="text-right px-3 py-1.5 font-semibold text-emerald-700">
                                  ENTRA
                                </th>
                                <th className="text-right px-3 py-1.5 font-semibold text-[#E00010]">
                                  SALE
                                </th>
                              </>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-200/60">
                          {sol.detalles.map((d) => (
                            <tr key={d.id}>
                              <td className="px-3 py-1.5 font-mono font-semibold text-zinc-900 whitespace-nowrap">
                                {d.articulo?.codigo_base ?? "—"}
                              </td>
                              <td className="px-3 py-1.5 text-zinc-700">
                                {d.articulo?.descripcion ?? "Artículo"}
                              </td>
                              {sol.tipo === "traslado" ? (
                                <>
                                  <td className="px-2 py-1.5 text-center font-bold text-[#E00010] whitespace-nowrap">
                                    {sol.almacen_origen?.codigo ?? "—"}
                                  </td>
                                  <td className="px-2 py-1.5 text-center font-bold text-emerald-700 whitespace-nowrap">
                                    {sol.almacen_destino?.codigo ?? "—"}
                                  </td>
                                  <td className="px-3 py-1.5 text-right font-bold text-zinc-900 whitespace-nowrap">
                                    {Math.abs(d.cantidad)}{" "}
                                    {d.articulo?.unidad ?? "UNI"}
                                  </td>
                                </>
                              ) : (
                                <>
                                  <td className="px-3 py-1.5 text-right font-extrabold text-emerald-700 whitespace-nowrap">
                                    {d.cantidad > 0 ? d.cantidad : ""}
                                  </td>
                                  <td className="px-3 py-1.5 text-right font-extrabold text-[#E00010] whitespace-nowrap">
                                    {d.cantidad < 0 ? Math.abs(d.cantidad) : ""}
                                  </td>
                                </>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODAL DE APROBACIÓN: EXIGE CORRELATIVO DE PROFIT */}
      {solicitudPorAprobar && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-zinc-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="bg-zinc-900 text-white px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                <h3 className="text-sm font-bold">
                  Aprobar y Aplicar {solicitudPorAprobar.correlativo}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSolicitudPorAprobar(null)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={confirmarAprobacion} className="p-5 space-y-4">
              <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-3 text-xs space-y-1">
                <p className="font-bold text-zinc-900">
                  {solicitudPorAprobar.tipo === "traslado"
                    ? `Traslado DESDE ${solicitudPorAprobar.almacen_origen?.codigo ?? "—"} → AL ${solicitudPorAprobar.almacen_destino?.codigo ?? "—"}`
                    : `Ajuste / Cambio en ${solicitudPorAprobar.almacen_origen?.codigo ?? "S011"}`}
                </p>
                <p className="text-zinc-600">
                  {solicitudPorAprobar.detalles.length} renglón(es) ·{" "}
                  {solicitudPorAprobar.motivo}
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-800 mb-1">
                  Correlativo asignado por Profit{" "}
                  <span className="text-[#E00010]">*</span>
                </label>
                <div className="relative">
                  <Hash className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    autoFocus
                    value={correlativoProfitModal}
                    onChange={(e) => {
                      setCorrelativoProfitModal(e.target.value);
                      if (errorModal) setErrorModal(null);
                    }}
                    placeholder={
                      solicitudPorAprobar.tipo === "traslado"
                        ? "Ej: TR-000105"
                        : "Ej: AJ-000189"
                    }
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-zinc-300 text-sm font-mono font-bold focus:outline-none focus:border-[#E00010]"
                  />
                </div>
                <p className="text-[11px] text-zinc-500 mt-1">
                  Obligatorio. Se guardará en esta solicitud y en el movimiento real de la bitácora de inventario.
                </p>
              </div>

              {errorModal && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{errorModal}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSolicitudPorAprobar(null)}
                  className="px-4 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={
                    procesandoId === solicitudPorAprobar.id ||
                    !correlativoProfitModal.trim()
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  {procesandoId === solicitudPorAprobar.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>Confirmar y aplicar al stock</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
