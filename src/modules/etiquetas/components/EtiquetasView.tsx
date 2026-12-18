"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { EMPRESA } from "@/lib/empresa";
import {
  Tag,
  History,
  Settings2,
  Printer,
  FileDown,
  Copy,
  Check,
  Search,
  Trash2,
  RotateCcw,
  CopyPlus,
  CheckCircle2,
  AlertTriangle,
  X,
  Loader2,
  FileSpreadsheet,
  SlidersHorizontal,
  UserCheck,
  Plus,
  Package,
  QrCode,
  Barcode,
  ShieldAlert,
  ArrowUp,
} from "lucide-react";
import type { ClienteRow } from "@/modules/clientes/types";
import type { AlmacenBasico } from "@/modules/inventario/types";
import type { SedeAsignada } from "@/lib/sedes";
import {
  AGENCIAS_SUGERIDAS,
  ESTADOS_ENVIO,
  FORMATOS_ETIQUETA,
  TIPOS_ENVIO,
  codigoPorTipoEnvio,
  textoResumenWhatsApp,
  type EstadoEnvio,
  type EtiquetaDraft,
  type EtiquetaEnvioRow,
  type FormatoEtiquetaId,
  type PerfilRemitenteRow,
  type PrellenadoMovimiento,
  type TipoEnvio,
} from "../types";
import {
  actualizarEstadoEtiquetasAction,
  crearEtiquetaAction,
  duplicarEtiquetaAction,
  eliminarDefinitivoEtiquetaAction,
  eliminarPerfilRemitenteAction,
  guardarPerfilRemitenteAction,
  moverPapeleraEtiquetaAction,
} from "../actions";
import {
  descargarEtiquetaPdfIndividual,
  descargarHojaA4Pdf,
  descargarHojaCalibracionPdf,
  exportarEtiquetasExcel,
} from "../pdf-etiqueta";
import { EtiquetaPreview } from "./EtiquetaPreview";
import { ModalImpresionEtiqueta } from "./ModalImpresionEtiqueta";
import { EstantesTab, type ArticuloEstanteCatalogo } from "./EstantesTab";

interface EtiquetasViewProps {
  remitentesIniciales: PerfilRemitenteRow[];
  etiquetasIniciales: EtiquetaEnvioRow[];
  clientes: ClienteRow[];
  articulosEstante: ArticuloEstanteCatalogo[];
  almacenesEstante: AlmacenBasico[];
  tabInicial?: "estantes";
  articuloPreseleccionadoId?: string | null;
  proximoCorrelativo: number;
  prellenado: PrellenadoMovimiento | null;
  sedeUsuario?: SedeAsignada;
  puedeOperar: boolean;
  esAdmin: boolean;
}

function badgeEstado(estado: EstadoEnvio): string {
  switch (estado) {
    case "Entregado":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "Enviado":
      return "bg-blue-50 text-blue-700 border-blue-200";
    case "Devuelto":
      return "bg-amber-50 text-amber-800 border-amber-200";
    case "Cancelado":
      return "bg-red-50 text-red-700 border-red-200";
    default:
      return "bg-zinc-100 text-zinc-700 border-zinc-200";
  }
}

export function EtiquetasView({
  remitentesIniciales,
  etiquetasIniciales,
  clientes,
  articulosEstante,
  almacenesEstante,
  tabInicial,
  articuloPreseleccionadoId,
  proximoCorrelativo,
  prellenado,
  sedeUsuario,
  puedeOperar,
  esAdmin,
}: EtiquetasViewProps) {
  const router = useRouter();
  const [pestana, setPestana] = useState<
    "nueva" | "historial" | "estantes" | "remitentes"
  >(
    tabInicial === "estantes"
      ? "estantes"
      : puedeOperar
      ? "nueva"
      : "historial"
  );

  const perfilDefault =
    (sedeUsuario && sedeUsuario !== "TODAS"
      ? remitentesIniciales.find((r) => r.sede === sedeUsuario)
      : undefined) ??
    remitentesIniciales.find((r) => r.es_default) ??
    remitentesIniciales[0];

  // Estado del formulario Nueva Etiqueta
  const [perfilRemId, setPerfilRemId] = useState(perfilDefault?.id ?? "");
  const [tipoEnvio, setTipoEnvio] = useState<TipoEnvio>("Envío regular");
  const [agencia, setAgencia] = useState("");
  const [pedido, setPedido] = useState(prellenado?.correlativo_profit ?? "");
  const [movimientoId, setMovimientoId] = useState<string | null>(
    prellenado?.movimiento_id ?? null
  );
  const [clienteId, setClienteId] = useState<string | null>(
    prellenado?.cliente_id ?? null
  );
  const [fecha, setFecha] = useState(
    prellenado?.fecha?.slice(0, 10) || new Date().toISOString().slice(0, 10)
  );
  const [peso, setPeso] = useState("");
  const [bultos, setBultos] = useState(1);

  const [remNombre, setRemNombre] = useState(
    perfilDefault?.nombre ?? EMPRESA.nombreLegal
  );
  const [remRif, setRemRif] = useState(perfilDefault?.rif ?? EMPRESA.rif);
  const [remTelefono, setRemTelefono] = useState(
    perfilDefault?.telefono ?? EMPRESA.telefono
  );
  const [remDireccion, setRemDireccion] = useState(
    perfilDefault?.direccion ??
      EMPRESA.direccion
  );

  const [destNombre, setDestNombre] = useState(prellenado?.dest_nombre ?? "");
  const [destCedula, setDestCedula] = useState(prellenado?.dest_cedula ?? "");
  const [destTelefono, setDestTelefono] = useState(
    prellenado?.dest_telefono ?? ""
  );
  const [destCiudad, setDestCiudad] = useState(prellenado?.dest_ciudad ?? "");
  const [destDireccion, setDestDireccion] = useState(
    prellenado?.dest_direccion ?? ""
  );
  const [nota, setNota] = useState(prellenado?.nota ?? "");

  const [formato, setFormato] = useState<FormatoEtiquetaId>("16:9");
  const [fragil, setFragil] = useState(true);
  const [ladoArriba, setLadoArriba] = useState(true);
  const [mostrarQr, setMostrarQr] = useState(true);
  const [qrUrl, setQrUrl] = useState(
    perfilDefault?.qr_url ?? EMPRESA.webUrl
  );
  const [mostrarBarcode, setMostrarBarcode] = useState(true);
  const [guardarEnClientes, setGuardarEnClientes] = useState(true);

  // Buscador rápido de clientes
  const [busquedaCliente, setBusquedaCliente] = useState("");
  const [mostrarSugClientes, setMostrarSugClientes] = useState(false);

  // Feedback y estados de carga
  const [guardando, setGuardando] = useState(false);
  const [imprimiendoId, setImprimiendoId] = useState<string | null>(null);
  const [copiadoId, setCopiadoId] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Modal de impresión directa con vista previa PDF + selector de tamaño e impresora
  const [modalImpresion, setModalImpresion] = useState<{
    etiquetas: EtiquetaEnvioRow[];
    formatoInicial: FormatoEtiquetaId;
    modoInicial?: "a4" | "termica";
    sinQrInicial?: boolean;
  } | null>(null);

  // Estado del Historial / Papelera
  const [verPapelera, setVerPapelera] = useState(false);
  const [busquedaHist, setBusquedaHist] = useState("");
  const [filtroEstado, setFiltroEstado] = useState<string>("todos");
  const [seleccionadas, setSeleccionadas] = useState<Set<string>>(new Set());
  const [formatoLote, setFormatoLote] = useState<FormatoEtiquetaId>("16:9");
  const [sinQrLote, setSinQrLote] = useState(false);
  const [estadoMasivo, setEstadoMasivo] = useState<EstadoEnvio>("Enviado");

  // Estado del formulario de Remitentes
  const [editRemId, setEditRemId] = useState<string | undefined>(undefined);
  const [fRemEtiqueta, setFRemEtiqueta] = useState("");
  const [fRemNombre, setFRemNombre] = useState("");
  const [fRemRif, setFRemRif] = useState("");
  const [fRemTel, setFRemTel] = useState("");
  const [fRemDir, setFRemDir] = useState("");
  const [fRemQr, setFRemQr] = useState(EMPRESA.webUrl);
  const [fRemDefault, setFRemDefault] = useState(false);
  const [guardandoRem, setGuardandoRem] = useState(false);

  const trackingPreview = `${codigoPorTipoEnvio(tipoEnvio)}-${String(
    proximoCorrelativo
  ).padStart(5, "0")}`;

  const draft: EtiquetaDraft = useMemo(
    () => ({
      trackingPreview,
      tipo_envio: tipoEnvio,
      agencia,
      pedido,
      movimiento_id: movimientoId,
      cliente_id: clienteId,
      fecha,
      peso,
      bultos,
      rem_nombre: remNombre,
      rem_rif: remRif,
      rem_telefono: remTelefono,
      rem_direccion: remDireccion,
      dest_nombre: destNombre,
      dest_cedula: destCedula,
      dest_telefono: destTelefono,
      dest_ciudad: destCiudad,
      dest_direccion: destDireccion,
      nota,
      formato,
      fragil,
      lado_arriba: ladoArriba,
      mostrar_qr: mostrarQr,
      qr_url: qrUrl,
      mostrar_barcode: mostrarBarcode,
    }),
    [
      trackingPreview,
      tipoEnvio,
      agencia,
      pedido,
      movimientoId,
      clienteId,
      fecha,
      peso,
      bultos,
      remNombre,
      remRif,
      remTelefono,
      remDireccion,
      destNombre,
      destCedula,
      destTelefono,
      destCiudad,
      destDireccion,
      nota,
      formato,
      fragil,
      ladoArriba,
      mostrarQr,
      qrUrl,
      mostrarBarcode,
    ]
  );

  const clientesSugeridos = useMemo(() => {
    const q = busquedaCliente.trim().toLowerCase();
    const activos = clientes.filter((c) => c.activo);
    if (!q) return activos.slice(0, 12);
    return activos
      .filter(
        (c) =>
          c.nombre.toLowerCase().includes(q) ||
          c.rif_cedula.toLowerCase().includes(q) ||
          c.ciudad.toLowerCase().includes(q) ||
          c.telefono.toLowerCase().includes(q)
      )
      .slice(0, 15);
  }, [clientes, busquedaCliente]);

  const etiquetasActivasCount = useMemo(
    () => etiquetasIniciales.filter((e) => !e.eliminado).length,
    [etiquetasIniciales]
  );
  const papeleraCount = useMemo(
    () => etiquetasIniciales.filter((e) => e.eliminado).length,
    [etiquetasIniciales]
  );

  const historialFiltrado = useMemo(() => {
    const q = busquedaHist.trim().toLowerCase();
    return etiquetasIniciales.filter((e) => {
      if (e.eliminado !== verPapelera) return false;
      if (!verPapelera && filtroEstado !== "todos" && e.estado !== filtroEstado) {
        return false;
      }
      if (!q) return true;
      return (
        e.tracking.toLowerCase().includes(q) ||
        e.dest_nombre.toLowerCase().includes(q) ||
        e.dest_cedula.toLowerCase().includes(q) ||
        e.dest_ciudad.toLowerCase().includes(q) ||
        e.pedido.toLowerCase().includes(q) ||
        e.agencia.toLowerCase().includes(q) ||
        e.nota.toLowerCase().includes(q)
      );
    });
  }, [etiquetasIniciales, verPapelera, filtroEstado, busquedaHist]);

  function aplicarPerfilRemitente(id: string) {
    setPerfilRemId(id);
    const p = remitentesIniciales.find((r) => r.id === id);
    if (!p) return;
    setRemNombre(p.nombre);
    setRemRif(p.rif);
    setRemTelefono(p.telefono);
    setRemDireccion(p.direccion);
    if (p.qr_url) setQrUrl(p.qr_url);
  }

  function seleccionarCliente(c: ClienteRow) {
    setClienteId(c.id);
    setDestNombre(c.nombre);
    setDestCedula(c.rif_cedula);
    setDestTelefono(c.telefono);
    setDestCiudad(c.ciudad);
    setDestDireccion(c.direccion);
    setBusquedaCliente("");
    setMostrarSugClientes(false);
    setError(null);
  }

  function limpiarDestinatario() {
    setClienteId(null);
    setMovimientoId(null);
    setDestNombre("");
    setDestCedula("");
    setDestTelefono("");
    setDestCiudad("");
    setDestDireccion("");
    setPedido("");
    setPeso("");
    setBultos(1);
    setNota("");
  }

  async function copiarWhatsApp(texto: string, keyId: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiadoId(keyId);
      setTimeout(() => setCopiadoId(null), 2200);
    } catch {
      setError("No se pudo copiar al portapapeles.");
    }
  }

  async function emitirEtiqueta(modo: "imprimir" | "a4" | "termica" | "guardar") {
    if (!destNombre.trim()) {
      setError("Ingresa el nombre del destinatario.");
      return;
    }
    setGuardando(true);
    setError(null);
    setAviso(null);
    try {
      const res = await crearEtiquetaAction({
        tipo_envio: tipoEnvio,
        agencia,
        pedido,
        movimiento_id: movimientoId,
        cliente_id: clienteId,
        fecha,
        peso,
        bultos,
        rem_nombre: remNombre,
        rem_rif: remRif,
        rem_telefono: remTelefono,
        rem_direccion: remDireccion,
        dest_nombre: destNombre,
        dest_cedula: destCedula,
        dest_telefono: destTelefono,
        dest_ciudad: destCiudad,
        dest_direccion: destDireccion,
        nota,
        formato,
        fragil,
        lado_arriba: ladoArriba,
        mostrar_qr: mostrarQr,
        qr_url: qrUrl,
        mostrar_barcode: mostrarBarcode,
        guardarEnClientes: !clienteId && guardarEnClientes,
      });

      if (res.error || !res.etiqueta) {
        setError(res.error || "Error al generar la etiqueta.");
        return;
      }

      const nueva = res.etiqueta;
      if (modo === "imprimir") {
        setModalImpresion({
          etiquetas: [nueva],
          formatoInicial: nueva.formato,
          modoInicial: nueva.formato === "4x6" ? "termica" : "a4",
        });
      } else if (modo === "a4") {
        await descargarHojaA4Pdf([nueva], nueva.formato);
      } else if (modo === "termica") {
        await descargarEtiquetaPdfIndividual(nueva);
      }

      setAviso(
        `Etiqueta ${nueva.tracking} registrada para ${nueva.dest_nombre}${
          modo === "guardar"
            ? "."
            : modo === "imprimir"
            ? " — lista para imprimir."
            : " y PDF descargado."
        }`
      );
      router.refresh();
    } finally {
      setGuardando(false);
    }
  }

  function toggleSeleccion(id: string) {
    setSeleccionadas((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSeleccionarTodas() {
    if (seleccionadas.size === historialFiltrado.length) {
      setSeleccionadas(new Set());
    } else {
      setSeleccionadas(new Set(historialFiltrado.map((e) => e.id)));
    }
  }

  function imprimirLoteA4() {
    const elegidas = historialFiltrado.filter((e) => seleccionadas.has(e.id));
    if (!elegidas.length) return;
    setModalImpresion({
      etiquetas: elegidas,
      formatoInicial: formatoLote,
      modoInicial: formatoLote === "4x6" ? "termica" : "a4",
      sinQrInicial: sinQrLote,
    });
  }

  async function aplicarEstadoMasivo() {
    const ids = Array.from(seleccionadas);
    if (!ids.length) return;
    const res = await actualizarEstadoEtiquetasAction(ids, estadoMasivo);
    if (res.error) {
      setError(res.error);
      return;
    }
    setAviso(`Se actualizaron ${ids.length} etiqueta(s) a "${estadoMasivo}".`);
    setSeleccionadas(new Set());
    router.refresh();
  }

  async function cambiarEstadoIndividual(id: string, nuevoEstado: EstadoEnvio) {
    const res = await actualizarEstadoEtiquetasAction([id], nuevoEstado);
    if (res.error) {
      setError(res.error);
      return;
    }
    router.refresh();
  }

  async function duplicar(e: EtiquetaEnvioRow) {
    const res = await duplicarEtiquetaAction(e.id);
    if (res.error || !res.etiqueta) {
      setError(res.error || "No se pudo duplicar la etiqueta.");
      return;
    }
    setAviso(
      `Duplicada como ${res.etiqueta.tracking} (${res.etiqueta.dest_nombre}).`
    );
    router.refresh();
  }

  async function moverPapelera(ids: string[], eliminar: boolean) {
    const res = await moverPapeleraEtiquetaAction(ids, eliminar);
    if (res.error) {
      setError(res.error);
      return;
    }
    setAviso(
      eliminar
        ? `${ids.length} etiqueta(s) enviada(s) a la papelera.`
        : `${ids.length} etiqueta(s) restaurada(s).`
    );
    setSeleccionadas(new Set());
    router.refresh();
  }

  async function eliminarDefinitivo(id: string) {
    const res = await eliminarDefinitivoEtiquetaAction(id);
    if (res.error) {
      setError(res.error);
      return;
    }
    setAviso("Etiqueta eliminada definitivamente.");
    router.refresh();
  }

  function cargarRemitenteParaEditar(r: PerfilRemitenteRow) {
    setEditRemId(r.id);
    setFRemEtiqueta(r.etiqueta);
    setFRemNombre(r.nombre);
    setFRemRif(r.rif);
    setFRemTel(r.telefono);
    setFRemDir(r.direccion);
    setFRemQr(r.qr_url);
    setFRemDefault(r.es_default);
  }

  function limpiarFormRemitente() {
    setEditRemId(undefined);
    setFRemEtiqueta("");
    setFRemNombre("");
    setFRemRif("");
    setFRemTel("");
    setFRemDir("");
    setFRemQr(EMPRESA.webUrl);
    setFRemDefault(false);
  }

  async function guardarRemitente(e: React.FormEvent) {
    e.preventDefault();
    setGuardandoRem(true);
    setError(null);
    setAviso(null);
    try {
      const res = await guardarPerfilRemitenteAction({
        id: editRemId,
        etiqueta: fRemEtiqueta,
        nombre: fRemNombre,
        rif: fRemRif,
        telefono: fRemTel,
        direccion: fRemDir,
        qr_url: fRemQr,
        es_default: fRemDefault,
      });
      if (res.error) {
        setError(res.error);
        return;
      }
      setAviso("Perfil de remitente guardado correctamente.");
      limpiarFormRemitente();
      router.refresh();
    } finally {
      setGuardandoRem(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Cabecera + pestañas */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-zinc-900 flex items-center gap-2">
            <Tag className="w-5 h-5 text-[#E00010]" />
            <span>Etiquetas de Envío</span>
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Guías con correlativo automático, QR, código de barras Code128,
            impresión A4 / térmica 4×6 y enlace directo con clientes y despachos.
          </p>
        </div>

        <div className="inline-flex bg-white border border-zinc-200 rounded-xl p-1 gap-1 self-start flex-wrap">
          {puedeOperar && (
            <button
              type="button"
              onClick={() => setPestana("nueva")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                pestana === "nueva"
                  ? "bg-[#E00010] text-white"
                  : "text-zinc-600 hover:bg-zinc-100"
              }`}
            >
              <Tag className="w-3.5 h-3.5" />
              <span>Nueva etiqueta</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setPestana("historial")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              pestana === "historial"
                ? "bg-zinc-900 text-white"
                : "text-zinc-600 hover:bg-zinc-100"
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Historial ({etiquetasActivasCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setPestana("estantes")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              pestana === "estantes"
                ? "bg-[#E00010] text-white"
                : "text-zinc-600 hover:bg-zinc-100"
            }`}
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>Estantes (QR)</span>
          </button>
          {puedeOperar && (
            <button
              type="button"
              onClick={() => setPestana("remitentes")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                pestana === "remitentes"
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-600 hover:bg-zinc-100"
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Remitentes ({remitentesIniciales.length})</span>
            </button>
          )}
        </div>
      </div>

      {aviso && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {aviso}
          </span>
          <button
            type="button"
            onClick={() => setAviso(null)}
            className="cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ==================== PESTAÑA 1: NUEVA ETIQUETA ==================== */}
      {pestana === "nueva" && puedeOperar && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Columna izquierda: Formulario */}
          <div className="lg:col-span-7 space-y-4">
            {prellenado && movimientoId && (
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 flex items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <p className="font-bold flex items-center gap-1.5">
                    <Package className="w-4 h-4 text-blue-700" />
                    Datos prellenados desde Despacho{" "}
                    {prellenado.correlativo_profit
                      ? `Profit #${prellenado.correlativo_profit}`
                      : ""}
                  </p>
                  {prellenado.resumen_articulos && (
                    <p className="text-[11px] text-blue-800">
                      Contenido: {prellenado.resumen_articulos}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setMovimientoId(null)}
                  className="text-blue-600 hover:text-blue-900 text-[11px] font-semibold shrink-0 cursor-pointer"
                >
                  Desvincular
                </button>
              </div>
            )}

            {/* 1. Destinatario + Autocompletado de Clientes */}
            <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-zinc-700 uppercase tracking-wide">
                  1 · Destinatario (enlazado a Clientes)
                </p>
                {destNombre && (
                  <button
                    type="button"
                    onClick={limpiarDestinatario}
                    className="text-[11px] font-semibold text-zinc-500 hover:text-[#E00010] cursor-pointer"
                  >
                    Limpiar campos
                  </button>
                )}
              </div>

              {/* Buscador rápido en tabla clientes */}
              <div className="relative">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={busquedaCliente}
                  onChange={(e) => {
                    setBusquedaCliente(e.target.value);
                    setMostrarSugClientes(true);
                  }}
                  onFocus={() => setMostrarSugClientes(true)}
                  onBlur={() => setTimeout(() => setMostrarSugClientes(false), 180)}
                  placeholder="Buscar cliente guardado por nombre, RIF/Cédula o ciudad…"
                  className="w-full pl-9 pr-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                />
                {mostrarSugClientes && clientesSugeridos.length > 0 && (
                  <div className="absolute z-30 mt-1 w-full bg-white border border-zinc-200 rounded-xl shadow-lg max-h-56 overflow-y-auto divide-y divide-zinc-100">
                    {clientesSugeridos.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onMouseDown={() => seleccionarCliente(c)}
                        className="w-full text-left px-3 py-2 hover:bg-red-50/50 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-zinc-900 truncate">
                            {c.nombre}
                          </p>
                          <p className="text-[11px] text-zinc-500 truncate">
                            {[c.rif_cedula, c.telefono, c.ciudad]
                              .filter(Boolean)
                              .join(" · ") || "Sin detalles adicionales"}
                          </p>
                        </div>
                        <span className="text-[11px] font-semibold text-[#E00010] shrink-0">
                          Usar
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {clienteId && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-800">
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Cliente vinculado del catálogo</span>
                  <button
                    type="button"
                    onClick={() => setClienteId(null)}
                    className="ml-1 text-emerald-700 hover:text-emerald-950 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                    Nombre / Razón social *
                  </label>
                  <input
                    type="text"
                    value={destNombre}
                    onChange={(e) => setDestNombre(e.target.value)}
                    placeholder="Ej. Agropecuaria El Llano / Juan Pérez"
                    className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                    Cédula / RIF
                  </label>
                  <input
                    type="text"
                    value={destCedula}
                    onChange={(e) => setDestCedula(e.target.value)}
                    placeholder="Ej. V-00.000.000 / J-00000000-0"
                    className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                    Teléfono
                  </label>
                  <input
                    type="text"
                    value={destTelefono}
                    onChange={(e) => setDestTelefono(e.target.value)}
                    placeholder="Ej. 0400-0000000"
                    className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                    Ciudad / Estado
                  </label>
                  <input
                    type="text"
                    value={destCiudad}
                    onChange={(e) => setDestCiudad(e.target.value)}
                    placeholder="Ej. Ciudad Principal - Estado"
                    className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                    Dirección de entrega / Agencia
                  </label>
                  <textarea
                    rows={2}
                    value={destDireccion}
                    onChange={(e) => setDestDireccion(e.target.value)}
                    placeholder="Ej. TEALCA Av. Bolívar, C.C. Costa Verde, Nivel PB, Local 4"
                    className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white resize-none"
                  />
                </div>
              </div>

              {!clienteId && (
                <label className="inline-flex items-center gap-2 text-xs text-zinc-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={guardarEnClientes}
                    onChange={(e) => setGuardarEnClientes(e.target.checked)}
                    className="rounded border-zinc-300 accent-[#E00010]"
                  />
                  <span>
                    Guardar este destinatario automáticamente en el catálogo de
                    Clientes
                  </span>
                </label>
              )}
            </div>

            {/* 2. Datos del Envío */}
            <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3">
              <p className="text-xs font-bold text-zinc-700 uppercase tracking-wide">
                2 · Datos del envío y correlativo
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {TIPOS_ENVIO.map((t) => {
                  const activo = tipoEnvio === t.valor;
                  return (
                    <button
                      key={t.valor}
                      type="button"
                      onClick={() => setTipoEnvio(t.valor)}
                      className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                        activo
                          ? "bg-[#E00010] text-white border-[#E00010]"
                          : "bg-zinc-50 text-zinc-800 border-zinc-200 hover:border-zinc-400"
                      }`}
                    >
                      <p className="font-mono text-[10px] font-bold opacity-85">
                        {t.codigo}
                      </p>
                      <p className="text-xs font-bold leading-tight mt-0.5">
                        {t.valor}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                    Agencia / Transporte
                  </label>
                  <input
                    type="text"
                    list="agencias-envio-list"
                    value={agencia}
                    onChange={(e) => setAgencia(e.target.value)}
                    placeholder="TEALCA, MRW, ZOOM…"
                    className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                  />
                  <datalist id="agencias-envio-list">
                    {AGENCIAS_SUGERIDAS.map((a) => (
                      <option key={a} value={a} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                    Nº Pedido / Profit (solo registro interno)
                  </label>
                  <input
                    type="text"
                    value={pedido}
                    onChange={(e) => setPedido(e.target.value)}
                    placeholder="Ej. 1195 / FAC-302"
                    className="w-full px-3 py-2 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                    Fecha
                  </label>
                  <input
                    type="date"
                    value={fecha}
                    onChange={(e) => setFecha(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                    Peso (kg)
                  </label>
                  <input
                    type="text"
                    value={peso}
                    onChange={(e) => setPeso(e.target.value)}
                    placeholder="Ej. 3.5"
                    className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                    Cantidad de bultos (1–99)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={bultos}
                    onChange={(e) =>
                      setBultos(Math.max(1, Math.min(99, Number(e.target.value) || 1)))
                    }
                    className="w-full px-3 py-2 text-xs font-bold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                    Perfil de Remitente
                  </label>
                  <select
                    value={perfilRemId}
                    onChange={(e) => aplicarPerfilRemitente(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-semibold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010]"
                  >
                    {remitentesIniciales.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.etiqueta} — {r.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                    Nota / Observación en etiqueta
                  </label>
                  <input
                    type="text"
                    value={nota}
                    onChange={(e) => setNota(e.target.value)}
                    placeholder="Ej. Repuestos de motor, no apilar, llamar antes de entregar…"
                    className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                  />
                </div>
              </div>
            </div>

            {/* 3. Formato de papel y opciones visuales */}
            <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3">
              <p className="text-xs font-bold text-zinc-700 uppercase tracking-wide">
                3 · Formato de etiqueta y elementos visuales
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(Object.keys(FORMATOS_ETIQUETA) as FormatoEtiquetaId[]).map(
                  (fId) => {
                    const f = FORMATOS_ETIQUETA[fId];
                    const activo = formato === fId;
                    return (
                      <button
                        key={fId}
                        type="button"
                        onClick={() => setFormato(fId)}
                        className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                          activo
                            ? "bg-zinc-900 text-white border-zinc-900"
                            : "bg-zinc-50 text-zinc-800 border-zinc-200 hover:border-zinc-400"
                        }`}
                      >
                        <p className="text-xs font-bold">{f.nombre}</p>
                        <p
                          className={`text-[10px] mt-0.5 ${
                            activo ? "text-zinc-300" : "text-zinc-500"
                          }`}
                        >
                          {f.anchoMm}×{f.altoMm} mm · {f.porHoja}/hoja
                        </p>
                      </button>
                    );
                  }
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                <label className="flex items-center gap-2 p-2.5 rounded-xl border border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fragil}
                    onChange={(e) => setFragil(e.target.checked)}
                    className="accent-[#E00010]"
                  />
                  <ShieldAlert className="w-3.5 h-3.5 text-[#E00010]" />
                  <span>Frágil</span>
                </label>

                <label className="flex items-center gap-2 p-2.5 rounded-xl border border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ladoArriba}
                    onChange={(e) => setLadoArriba(e.target.checked)}
                    className="accent-[#E00010]"
                  />
                  <ArrowUp className="w-3.5 h-3.5 text-zinc-700" />
                  <span>Lado arriba</span>
                </label>

                <label className="flex items-center gap-2 p-2.5 rounded-xl border border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mostrarQr}
                    onChange={(e) => setMostrarQr(e.target.checked)}
                    className="accent-[#E00010]"
                  />
                  <QrCode className="w-3.5 h-3.5 text-zinc-700" />
                  <span>Código QR</span>
                </label>

                <label className="flex items-center gap-2 p-2.5 rounded-xl border border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mostrarBarcode}
                    onChange={(e) => setMostrarBarcode(e.target.checked)}
                    className="accent-[#E00010]"
                  />
                  <Barcode className="w-3.5 h-3.5 text-zinc-700" />
                  <span>Code128</span>
                </label>
              </div>

              {mostrarQr && (
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                    Enlace del QR (si lo dejas vacío, codificará el número de
                    tracking)
                  </label>
                  <input
                    type="url"
                    value={qrUrl}
                    onChange={(e) => setQrUrl(e.target.value)}
                    placeholder={EMPRESA.webUrl}
                    className="w-full px-3 py-1.5 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Columna derecha (sticky): Vista previa real + Acciones de impresión */}
          <div className="lg:col-span-5 lg:sticky lg:top-32 space-y-4">
            <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-4">
              <EtiquetaPreview draft={draft} />

              {bultos > 1 && (
                <p className="text-[11px] text-blue-800 bg-blue-50 border border-blue-200 rounded-xl px-3 py-2">
                  Al generar el PDF se imprimirán automáticamente{" "}
                  <strong>{bultos} etiquetas</strong> numeradas del{" "}
                  <strong>Bulto 1/{bultos}</strong> al{" "}
                  <strong>Bulto {bultos}/{bultos}</strong>.
                </p>
              )}

              <div className="space-y-2 pt-2 border-t border-zinc-100">
                <button
                  type="button"
                  disabled={guardando || !destNombre.trim()}
                  onClick={() => emitirEtiqueta("imprimir")}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#E00010] hover:bg-[#B8000D] disabled:opacity-45 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  {guardando ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Printer className="w-4 h-4" />
                  )}
                  <span>Guardar e Imprimir (elegir impresora y tamaño)</span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={guardando || !destNombre.trim()}
                    onClick={() => emitirEtiqueta("a4")}
                    className="py-2 px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 disabled:opacity-45 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>Descargar PDF A4</span>
                  </button>

                  <button
                    type="button"
                    disabled={guardando || !destNombre.trim()}
                    onClick={() => emitirEtiqueta("guardar")}
                    className="py-2 px-3 rounded-xl bg-white border border-zinc-200 hover:border-zinc-400 disabled:opacity-45 text-zinc-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Solo Guardar</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      copiarWhatsApp(
                        textoResumenWhatsApp({
                          tracking: trackingPreview,
                          tipo_envio: tipoEnvio,
                          agencia,
                          pedido,
                          fecha,
                          peso,
                          bultos,
                          dest_nombre: destNombre || "-",
                          dest_cedula: destCedula,
                          dest_telefono: destTelefono,
                          dest_ciudad: destCiudad,
                          dest_direccion: destDireccion,
                          nota,
                          rem_nombre: remNombre,
                        }),
                        "draft"
                      )
                    }
                    className="py-2 px-3 rounded-xl bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    {copiadoId === "draft" ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>¡Copiado!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copiar WhatsApp</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => descargarHojaCalibracionPdf(formato)}
                    className="py-2 px-3 rounded-xl bg-zinc-50 border border-zinc-200 hover:border-zinc-400 text-zinc-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Calibrar impresora</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== PESTAÑA 2: HISTORIAL Y PAPELERA ==================== */}
      {pestana === "historial" && (
        <div className="space-y-3">
          {/* Barra superior de búsqueda, filtros y toggle Papelera */}
          <div className="bg-white border border-zinc-200 rounded-2xl p-3.5 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={busquedaHist}
                  onChange={(e) => setBusquedaHist(e.target.value)}
                  placeholder="Buscar tracking (EvR-00001), destinatario, RIF, ciudad, pedido o agencia…"
                  className="w-full pl-9 pr-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                />
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    setVerPapelera((v) => !v);
                    setSeleccionadas(new Set());
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition ${
                    verPapelera
                      ? "bg-amber-600 text-white border-amber-600"
                      : "bg-white text-zinc-700 border-zinc-200 hover:border-zinc-400"
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>
                    {verPapelera
                      ? `Viendo Papelera (${papeleraCount})`
                      : `Papelera (${papeleraCount})`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => exportarEtiquetasExcel(historialFiltrado)}
                  disabled={historialFiltrado.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 bg-white hover:border-emerald-600 hover:text-emerald-700 disabled:opacity-45 text-xs font-semibold text-zinc-700 cursor-pointer transition"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Exportar Excel</span>
                </button>
              </div>
            </div>

            {!verPapelera && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {["todos", ...ESTADOS_ENVIO].map((est) => (
                  <button
                    key={est}
                    type="button"
                    onClick={() => setFiltroEstado(est)}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap cursor-pointer transition ${
                      filtroEstado === est
                        ? "bg-zinc-900 text-white border-zinc-900"
                        : "bg-zinc-50 text-zinc-600 border-zinc-200 hover:bg-zinc-100"
                    }`}
                  >
                    {est === "todos" ? "Todos los estados" : est}
                  </button>
                ))}
              </div>
            )}

            {/* Barra de acciones masivas cuando hay etiquetas seleccionadas */}
            {seleccionadas.size > 0 && (
              <div className="p-2.5 rounded-xl bg-red-50/80 border border-red-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-red-900">
                  {seleccionadas.size} etiqueta(s) seleccionada(s)
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  {!verPapelera && (
                    <>
                      <select
                        value={formatoLote}
                        onChange={(e) =>
                          setFormatoLote(e.target.value as FormatoEtiquetaId)
                        }
                        className="px-2 py-1.5 rounded-lg bg-white border border-zinc-300 text-xs font-semibold"
                      >
                        {(Object.keys(FORMATOS_ETIQUETA) as FormatoEtiquetaId[]).map(
                          (fId) => (
                            <option key={fId} value={fId}>
                              A4 ({FORMATOS_ETIQUETA[fId].nombre})
                            </option>
                          )
                        )}
                      </select>

                      <label className="inline-flex items-center gap-1 text-[11px] text-zinc-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={sinQrLote}
                          onChange={(e) => setSinQrLote(e.target.checked)}
                          className="accent-[#E00010]"
                        />
                        <span>Sin QR</span>
                      </label>

                      <button
                        type="button"
                        disabled={imprimiendoId === "lote"}
                        onClick={imprimirLoteA4}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E00010] hover:bg-[#B8000D] text-white font-bold cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Imprimir lote A4</span>
                      </button>

                      {puedeOperar && (
                        <div className="inline-flex items-center gap-1">
                          <select
                            value={estadoMasivo}
                            onChange={(e) =>
                              setEstadoMasivo(e.target.value as EstadoEnvio)
                            }
                            className="px-2 py-1.5 rounded-lg bg-white border border-zinc-300 text-xs"
                          >
                            {ESTADOS_ENVIO.map((es) => (
                              <option key={es} value={es}>
                                {es}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={aplicarEstadoMasivo}
                            className="px-2.5 py-1.5 rounded-lg bg-zinc-900 text-white font-semibold cursor-pointer"
                          >
                            Aplicar estado
                          </button>
                        </div>
                      )}
                    </>
                  )}

                  {puedeOperar && (
                    <button
                      type="button"
                      onClick={() =>
                        moverPapelera(Array.from(seleccionadas), !verPapelera)
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-zinc-300 text-zinc-800 hover:border-red-400 font-semibold cursor-pointer"
                    >
                      {verPapelera ? (
                        <>
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Restaurar</span>
                        </>
                      ) : (
                        <>
                          <Trash2 className="w-3.5 h-3.5 text-red-600" />
                          <span>A papelera</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Lista / Tabla de Etiquetas */}
          {historialFiltrado.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center text-xs text-zinc-500">
              {verPapelera
                ? "La papelera está vacía."
                : "Todavía no hay etiquetas registradas con los filtros actuales."}
            </div>
          ) : (
            <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-zinc-50 border-b border-zinc-200 text-[11px] text-zinc-500 uppercase">
                    <tr>
                      <th className="px-3 py-2.5 w-9">
                        <input
                          type="checkbox"
                          checked={
                            historialFiltrado.length > 0 &&
                            seleccionadas.size === historialFiltrado.length
                          }
                          onChange={toggleSeleccionarTodas}
                          className="accent-[#E00010]"
                        />
                      </th>
                      <th className="px-3 py-2.5">Tracking / Envío</th>
                      <th className="px-3 py-2.5">Destinatario</th>
                      <th className="px-3 py-2.5">Destino / Agencia</th>
                      <th className="px-3 py-2.5">Estado</th>
                      <th className="px-3 py-2.5 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {historialFiltrado.map((e) => (
                      <tr key={e.id} className="hover:bg-zinc-50/70">
                        <td className="px-3 py-3 align-top">
                          <input
                            type="checkbox"
                            checked={seleccionadas.has(e.id)}
                            onChange={() => toggleSeleccion(e.id)}
                            className="accent-[#E00010]"
                          />
                        </td>
                        <td className="px-3 py-3 align-top whitespace-nowrap">
                          <p className="font-mono font-extrabold text-[#E00010]">
                            {e.tracking}
                          </p>
                          <p className="text-[11px] text-zinc-600 mt-0.5">
                            {e.tipo_envio}
                          </p>
                          <p className="text-[10px] text-zinc-400">
                            {e.fecha}
                            {e.pedido ? ` · Profit #${e.pedido}` : ""}
                            {e.bultos > 1 ? ` · ${e.bultos} bultos` : ""}
                          </p>
                        </td>
                        <td className="px-3 py-3 align-top max-w-[230px]">
                          <p className="font-bold text-zinc-900 truncate">
                            {e.dest_nombre}
                          </p>
                          <p className="text-[11px] text-zinc-500 truncate">
                            {[e.dest_cedula, e.dest_telefono]
                              .filter(Boolean)
                              .join(" · ") || "-"}
                          </p>
                          {e.nota && (
                            <p className="text-[10px] text-zinc-500 italic truncate mt-0.5">
                              Nota: {e.nota}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3 align-top max-w-[220px]">
                          <p className="font-semibold text-zinc-800 truncate">
                            {e.dest_ciudad || "-"}
                          </p>
                          <p className="text-[11px] text-zinc-500 truncate">
                            {e.agencia ? `${e.agencia} · ` : ""}
                            {e.dest_direccion || "-"}
                          </p>
                          <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-zinc-100 text-[10px] font-mono text-zinc-600">
                            {e.formato}
                          </span>
                        </td>
                        <td className="px-3 py-3 align-top whitespace-nowrap">
                          {puedeOperar && !verPapelera ? (
                            <select
                              value={e.estado}
                              onChange={(ev) =>
                                cambiarEstadoIndividual(
                                  e.id,
                                  ev.target.value as EstadoEnvio
                                )
                              }
                              className={`px-2 py-1 rounded-full border text-[11px] font-bold cursor-pointer ${badgeEstado(
                                e.estado
                              )}`}
                            >
                              {ESTADOS_ENVIO.map((est) => (
                                <option key={est} value={est}>
                                  {est}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full border text-[11px] font-bold ${badgeEstado(
                                e.estado
                              )}`}
                            >
                              {e.estado}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 align-top">
                          <div className="flex items-center justify-end gap-1 flex-wrap">
                            {!verPapelera ? (
                              <>
                                <button
                                  type="button"
                                  title="Abrir vista previa e imprimir (elegir impresora y tamaño)"
                                  onClick={() =>
                                    setModalImpresion({
                                      etiquetas: [e],
                                      formatoInicial: e.formato,
                                      modoInicial:
                                        e.formato === "4x6" ? "termica" : "a4",
                                    })
                                  }
                                  className="px-2.5 py-1.5 rounded-lg bg-[#E00010] hover:bg-[#B8000D] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Printer className="w-3 h-3" />
                                  <span>Imprimir</span>
                                </button>
                                <button
                                  type="button"
                                  title="Descargar PDF rápido (hoja A4)"
                                  disabled={imprimiendoId === e.id}
                                  onClick={async () => {
                                    setImprimiendoId(e.id);
                                    try {
                                      await descargarHojaA4Pdf([e], e.formato);
                                    } finally {
                                      setImprimiendoId(null);
                                    }
                                  }}
                                  className="px-2 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <FileDown className="w-3 h-3" />
                                  <span>PDF</span>
                                </button>
                                <button
                                  type="button"
                                  title="Copiar resumen para WhatsApp"
                                  onClick={() =>
                                    copiarWhatsApp(textoResumenWhatsApp(e), e.id)
                                  }
                                  className="p-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                                >
                                  {copiadoId === e.id ? (
                                    <Check className="w-3.5 h-3.5" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                {puedeOperar && (
                                  <>
                                    <button
                                      type="button"
                                      title="Duplicar con nuevo número de seguimiento"
                                      onClick={() => duplicar(e)}
                                      className="p-1.5 rounded-lg border border-zinc-200 text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100 cursor-pointer"
                                    >
                                      <CopyPlus className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      title="Enviar a papelera"
                                      onClick={() => moverPapelera([e.id], true)}
                                      className="p-1.5 rounded-lg border border-zinc-200 text-zinc-500 hover:text-red-600 hover:border-red-200 hover:bg-red-50 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                              </>
                            ) : (
                              <>
                                {puedeOperar && (
                                  <button
                                    type="button"
                                    onClick={() => moverPapelera([e.id], false)}
                                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    <span>Restaurar</span>
                                  </button>
                                )}
                                {esAdmin && (
                                  <button
                                    type="button"
                                    onClick={() => eliminarDefinitivo(e.id)}
                                    className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold cursor-pointer"
                                  >
                                    Borrar definitivo
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== PESTAÑA: ESTANTES (QR) ==================== */}
      {pestana === "estantes" && (
        <EstantesTab
          articulos={articulosEstante}
          almacenes={almacenesEstante}
          articuloPreseleccionadoId={articuloPreseleccionadoId}
          sedeUsuario={sedeUsuario}
        />
      )}

      {/* ==================== PESTAÑA 3: REMITENTES Y QR ==================== */}
      {pestana === "remitentes" && puedeOperar && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-2.5">
            {remitentesIniciales.map((r) => (
              <div
                key={r.id}
                className="bg-white border border-zinc-200 rounded-2xl p-4 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-bold text-zinc-900">
                      {r.etiqueta}
                    </p>
                    {r.es_default && (
                      <span className="px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-[10px] font-bold text-[#E00010]">
                        Predeterminado
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-zinc-800">
                    {r.nombre} · RIF: {r.rif || "-"} · Tel: {r.telefono || "-"}
                  </p>
                  <p className="text-xs text-zinc-500">{r.direccion || "-"}</p>
                  {r.qr_url && (
                    <p className="text-[11px] font-mono text-blue-700 truncate">
                      QR: {r.qr_url}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => cargarRemitenteParaEditar(r)}
                    className="px-3 py-1.5 rounded-lg border border-zinc-200 hover:border-zinc-400 text-xs font-semibold text-zinc-700 cursor-pointer"
                  >
                    Editar
                  </button>
                  {esAdmin && remitentesIniciales.length > 1 && (
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await eliminarPerfilRemitenteAction(r.id);
                        if (res.error) setError(res.error);
                        else {
                          setAviso("Perfil de remitente eliminado.");
                          router.refresh();
                        }
                      }}
                      className="p-1.5 rounded-lg border border-zinc-200 text-zinc-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={guardarRemitente}
            className="lg:col-span-5 bg-white border border-zinc-200 rounded-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-zinc-800 uppercase tracking-wide flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5 text-[#E00010]" />
                <span>
                  {editRemId
                    ? "Editar perfil de remitente"
                    : "Nuevo perfil / sucursal"}
                </span>
              </p>
              {editRemId && (
                <button
                  type="button"
                  onClick={limpiarFormRemitente}
                  className="text-[11px] text-zinc-500 hover:text-zinc-900 cursor-pointer"
                >
                  Cancelar
                </button>
              )}
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                  Nombre del perfil * (ej. Principal, Sucursal 2)
                </label>
                <input
                  type="text"
                  required
                  value={fRemEtiqueta}
                  onChange={(e) => setFRemEtiqueta(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                  Razón social *
                </label>
                <input
                  type="text"
                  required
                  value={fRemNombre}
                  onChange={(e) => setFRemNombre(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                    RIF
                  </label>
                  <input
                    type="text"
                    value={fRemRif}
                    onChange={(e) => setFRemRif(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                    Teléfono
                  </label>
                  <input
                    type="text"
                    value={fRemTel}
                    onChange={(e) => setFRemTel(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                  Dirección del remitente
                </label>
                <textarea
                  rows={2}
                  value={fRemDir}
                  onChange={(e) => setFRemDir(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl resize-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                  URL por defecto para el Código QR
                </label>
                <input
                  type="url"
                  value={fRemQr}
                  onChange={(e) => setFRemQr(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-zinc-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fRemDefault}
                  onChange={(e) => setFRemDefault(e.target.checked)}
                  className="accent-[#E00010]"
                />
                <span>Usar como remitente predeterminado</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={guardandoRem}
              className="w-full py-2.5 rounded-xl bg-[#E00010] hover:bg-[#B8000D] text-white text-xs font-bold cursor-pointer"
            >
              {guardandoRem ? "Guardando…" : "Guardar perfil de remitente"}
            </button>
          </form>
        </div>
      )}
      {/* Modal de Impresión Directa con Vista Previa PDF */}
      {modalImpresion && (
        <ModalImpresionEtiqueta
          etiquetas={modalImpresion.etiquetas}
          formatoInicial={modalImpresion.formatoInicial}
          modoInicial={modalImpresion.modoInicial}
          sinQrInicial={modalImpresion.sinQrInicial}
          onCerrar={() => setModalImpresion(null)}
        />
      )}
    </div>
  );
}
