"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ShoppingCart,
  History,
  Search,
  Plus,
  Minus,
  Trash2,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowLeftRight,
  Sliders,
  MapPin,
  UserPlus,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  X,
  ChevronDown,
  ChevronUp,
  Tag,
  QrCode,
  CloudUpload,
  RefreshCw,
  FileText,
  Ban,
  ShieldAlert,
  ArrowRight,
  ScrollText,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  ajustarStockLocalOffline,
  buscarArticulosOffline,
  encolarMovimientoOffline,
  obtenerClientesOffline,
} from "@/lib/offline-db";
import type { RolUsuario } from "@/lib/permisos";
import {
  agruparAlmacenesPorSede,
  puedeOperarAlmacenUsuario,
  type SedeAsignada,
} from "@/lib/sedes";
import { useOffline } from "@/components/OfflineProvider";
import {
  EscanerQRModal,
  type ArticuloEscaneadoCarrito,
} from "@/components/EscanerQRModal";
import type { AlmacenBasico, ArticuloBusqueda } from "@/modules/inventario/types";
import type { ClienteRow } from "@/modules/clientes/types";
import { crearClienteAction } from "@/modules/clientes/actions";
import {
  anularMovimientoAdminAction,
  cambiarDocumentoMovimientoAction,
  registrarMovimientoCarritoAction,
} from "../actions";
import {
  etiquetaTipoDocumento,
  TIPOS_DOCUMENTO_OPCIONES,
  type ItemCarrito,
  type MovimientoHistorialItem,
  type TipoDocumentoMovimiento,
  type TipoMovimiento,
} from "../types";

interface MovimientosViewProps {
  almacenes: AlmacenBasico[];
  clientesIniciales: ClienteRow[];
  historialInicial: MovimientoHistorialItem[];
  articuloInicialCarrito?: ArticuloEscaneadoCarrito | null;
  puedeOperar: boolean;
  esAdmin: boolean;
  rolUsuario: RolUsuario;
  sedeUsuario: SedeAsignada;
}

const TIPOS: {
  id: TipoMovimiento;
  etiqueta: string;
  desc: string;
  colorActivo: string;
  icono: typeof ArrowUpRight;
}[] = [
  {
    id: "salida",
    etiqueta: "Salida / Despacho",
    desc: "Descuenta stock por venta o entrega a cliente",
    colorActivo: "bg-[#E00010] text-white border-[#E00010]",
    icono: ArrowUpRight,
  },
  {
    id: "entrada",
    etiqueta: "Entrada",
    desc: "Suma stock por compra, recepción o devolución",
    colorActivo: "bg-emerald-700 text-white border-emerald-700",
    icono: ArrowDownLeft,
  },
  {
    id: "traslado",
    etiqueta: "Traslado",
    desc: "Mueve stock entre dos almacenes atómicamente",
    colorActivo: "bg-blue-700 text-white border-blue-700",
    icono: ArrowLeftRight,
  },
  {
    id: "ajuste",
    etiqueta: "Ajuste",
    desc: "Corrige inventario (+ suma o − resta)",
    colorActivo: "bg-amber-600 text-white border-amber-600",
    icono: Sliders,
  },
];

function badgeTipo(tipo: string): string {
  switch (tipo) {
    case "entrada":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "salida":
      return "bg-red-50 text-red-700 border-red-200";
    case "traslado":
      return "bg-blue-50 text-blue-700 border-blue-200";
    default:
      return "bg-amber-50 text-amber-800 border-amber-200";
  }
}

function badgeDocumento(tipoDoc: string): string {
  switch (tipoDoc) {
    case "factura":
      return "bg-indigo-50 text-indigo-700 border-indigo-200";
    case "nota_entrega":
      return "bg-sky-50 text-sky-700 border-sky-200";
    case "traslado":
      return "bg-blue-50 text-blue-700 border-blue-200";
    case "ajuste":
      return "bg-amber-50 text-amber-800 border-amber-200";
    default:
      return "bg-zinc-100 text-zinc-600 border-zinc-200";
  }
}

export function MovimientosView({
  almacenes,
  clientesIniciales,
  historialInicial,
  articuloInicialCarrito,
  puedeOperar,
  esAdmin,
  rolUsuario,
  sedeUsuario,
}: MovimientosViewProps) {
  const router = useRouter();
  const [pestana, setPestana] = useState<"carrito" | "historial">(
    puedeOperar ? "carrito" : "historial"
  );

  const almacenesOperables = useMemo(() => {
    const filtrados = almacenes.filter((a) =>
      puedeOperarAlmacenUsuario(rolUsuario, sedeUsuario, a.sede)
    );
    return filtrados.length > 0 ? filtrados : almacenes;
  }, [almacenes, rolUsuario, sedeUsuario]);

  const almacenInicialOrigen = useMemo(() => {
    if (sedeUsuario === "S02") {
      return (
        almacenesOperables.find((a) => a.codigo.startsWith("S02") || a.codigo.startsWith("B"))?.id ??
        almacenesOperables[0]?.id ??
        ""
      );
    }
    return (
      almacenesOperables.find((a) => a.codigo === "S011")?.id ??
      almacenesOperables[0]?.id ??
      ""
    );
  }, [almacenesOperables, sedeUsuario]);

  // Estado del carrito
  const [tipo, setTipo] = useState<TipoMovimiento>("salida");
  const [tipoDocumento, setTipoDocumento] =
    useState<TipoDocumentoMovimiento>("factura");
  const [almacenOrigenId, setAlmacenOrigenId] = useState(almacenInicialOrigen);
  const [almacenDestinoId, setAlmacenDestinoId] = useState(
    almacenes.find((a) => a.id !== almacenInicialOrigen)?.id ?? ""
  );
  const [correlativo, setCorrelativo] = useState("");
  const [clienteId, setClienteId] = useState("");
  const [nota, setNota] = useState("");
  const [carrito, setCarrito] = useState<ItemCarrito[]>(() =>
    articuloInicialCarrito
      ? [
          {
            articulo_id: articuloInicialCarrito.id,
            codigo_base: articuloInicialCarrito.codigo_base,
            descripcion: articuloInicialCarrito.descripcion,
            unidad: articuloInicialCarrito.unidad,
            ubicacion: articuloInicialCarrito.ubicacion_visible,
            stock_actual: articuloInicialCarrito.stock_visible,
            cantidad: 1,
          },
        ]
      : []
  );
  const [escanerCarritoAbierto, setEscanerCarritoAbierto] = useState(false);

  const {
    enLinea,
    colaPendiente,
    sincronizandoCola,
    recargarCola,
    sincronizarColaAhora,
    descartarMovimientoCola,
  } = useOffline();

  // Clientes en memoria + creación rápida inline
  const [clientes, setClientes] = useState<ClienteRow[]>(clientesIniciales);

  useEffect(() => {
    let cancelado = false;
    const t = setTimeout(async () => {
      const cliOff = await obtenerClientesOffline();
      if (!cancelado && cliOff.length > clientesIniciales.length) {
        setClientes(cliOff);
      }
    }, 50);
    return () => {
      cancelado = true;
      clearTimeout(t);
    };
  }, [clientesIniciales.length]);
  const [mostrarClienteRapido, setMostrarClienteRapido] = useState(false);
  const [nuevoCliNombre, setNuevoCliNombre] = useState("");
  const [nuevoCliRif, setNuevoCliRif] = useState("");
  const [nuevoCliTel, setNuevoCliTel] = useState("");
  const [creandoCliente, setCreandoCliente] = useState(false);

  // Buscador de artículos para agregar al carrito
  const [busquedaArt, setBusquedaArt] = useState("");
  const [resultadosArt, setResultadosArt] = useState<ArticuloBusqueda[]>([]);
  const [buscandoArt, setBuscandoArt] = useState(false);
  const [mostrarListaArt, setMostrarListaArt] = useState(false);

  // Envío
  const [registrando, setRegistrando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Filtros de bitácora
  const [filtroBitacora, setFiltroBitacora] = useState("");
  const [filtroTipoBit, setFiltroTipoBit] = useState("todos");
  const [filtroEstadoBit, setFiltroEstadoBit] = useState<"todos" | "activo" | "anulado">("todos");
  const [expandidos, setExpandidos] = useState<Set<string>>(new Set());

  // Modales exclusivos de Administrador (Cambio N/E -> Factura y Anulación contable)
  const [modalDocMov, setModalDocMov] = useState<MovimientoHistorialItem | null>(null);
  const [docNuevoTipo, setDocNuevoTipo] = useState<TipoDocumentoMovimiento>("factura");
  const [docNuevoCorr, setDocNuevoCorr] = useState("");
  const [docMotivo, setDocMotivo] = useState("");
  const [guardandoDoc, setGuardandoDoc] = useState(false);

  const [modalAnularMov, setModalAnularMov] = useState<MovimientoHistorialItem | null>(null);
  const [anularMotivo, setAnularMotivo] = useState("");
  const [anulando, setAnulando] = useState(false);

  const correlativoDuplicado = useMemo(() => {
    const c = correlativo.trim();
    if (!c) return false;
    return historialInicial.some(
      (h) =>
        h.estado !== "anulado" &&
        h.correlativo_profit.toLowerCase() === c.toLowerCase()
    );
  }, [correlativo, historialInicial]);

  useEffect(() => {
    const q = busquedaArt.trim();
    if (!q) return;

    let cancelado = false;
    const timer = setTimeout(async () => {
      setBuscandoArt(true);
      try {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          const off = await buscarArticulosOffline({
            termino: q,
            almacenId: almacenOrigenId || "todos",
            estado: "todos",
            limite: 15,
          });
          if (!cancelado) {
            setResultadosArt(off);
            setMostrarListaArt(true);
          }
          return;
        }
        const supabase = createClient();
        const { data, error: rpcErr } = await supabase.rpc("buscar_articulos", {
          p_termino: q,
          p_almacen_id: almacenOrigenId || undefined,
          p_estado: "todos",
          p_limite: 15,
        });
        if (!cancelado) {
          if (rpcErr) {
            const off = await buscarArticulosOffline({
              termino: q,
              almacenId: almacenOrigenId || "todos",
              estado: "todos",
              limite: 15,
            });
            setResultadosArt(off);
          } else {
            setResultadosArt((data ?? []) as unknown as ArticuloBusqueda[]);
          }
          setMostrarListaArt(true);
        }
      } catch {
        const off = await buscarArticulosOffline({
          termino: q,
          almacenId: almacenOrigenId || "todos",
          estado: "todos",
          limite: 15,
        });
        if (!cancelado) {
          setResultadosArt(off);
          setMostrarListaArt(true);
        }
      } finally {
        if (!cancelado) setBuscandoArt(false);
      }
    }, 180);

    return () => {
      cancelado = true;
      clearTimeout(timer);
    };
  }, [busquedaArt, almacenOrigenId]);

  function agregarAlCarrito(art: Pick<
    ArticuloBusqueda,
    "id" | "codigo_base" | "descripcion" | "unidad" | "ubicacion_visible" | "stock_visible"
  >) {
    setCarrito((prev) => {
      const idx = prev.findIndex((i) => i.articulo_id === art.id);
      if (idx !== -1) {
        const copia = [...prev];
        const paso = copia[idx].cantidad < 0 ? -1 : 1;
        copia[idx] = { ...copia[idx], cantidad: copia[idx].cantidad + paso };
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
          cantidad: 1,
        },
      ];
    });
    setBusquedaArt("");
    setResultadosArt([]);
    setMostrarListaArt(false);
    setError(null);
    setAviso(null);
  }

  function cambiarCantidad(articuloId: string, nueva: number) {
    setCarrito((prev) =>
      prev.map((it) => {
        if (it.articulo_id !== articuloId) return it;
        if (tipo === "ajuste") {
          return { ...it, cantidad: Math.round(nueva) };
        }
        return { ...it, cantidad: Math.max(1, Math.round(nueva)) };
      })
    );
  }

  function quitarDelCarrito(articuloId: string) {
    setCarrito((prev) => prev.filter((it) => it.articulo_id !== articuloId));
  }

  async function crearClienteRapido(e: React.FormEvent) {
    e.preventDefault();
    if (!nuevoCliNombre.trim()) return;
    setCreandoCliente(true);
    setError(null);
    try {
      const res = await crearClienteAction({
        nombre: nuevoCliNombre,
        rif_cedula: nuevoCliRif,
        telefono: nuevoCliTel,
        ciudad: "",
        direccion: "",
      });
      if (res.error || !res.cliente) {
        setError(res.error || "No se pudo crear el cliente.");
        return;
      }
      setClientes((prev) =>
        [res.cliente!, ...prev].sort((a, b) => a.nombre.localeCompare(b.nombre))
      );
      setClienteId(res.cliente.id);
      setNuevoCliNombre("");
      setNuevoCliRif("");
      setNuevoCliTel("");
      setMostrarClienteRapido(false);
    } finally {
      setCreandoCliente(false);
    }
  }

  async function confirmarMovimiento() {
    if (!carrito.length) {
      setError("Agrega al menos un artículo al carrito.");
      return;
    }
    if (tipo === "traslado" && (!almacenDestinoId || almacenDestinoId === almacenOrigenId)) {
      setError("Para un traslado debes elegir un almacén destino distinto al de origen.");
      return;
    }

    const itemsValidos = carrito
      .filter((it) => it.cantidad !== 0)
      .map((it) => ({
        articulo_id: it.articulo_id,
        cantidad: it.cantidad,
      }));

    if (!itemsValidos.length) {
      setError("Las cantidades del carrito deben ser distintas de 0.");
      return;
    }

    setRegistrando(true);
    setError(null);
    setAviso(null);

    const payload = {
      tipo,
      tipo_documento: tipoDocumento,
      almacen_origen_id: almacenOrigenId,
      almacen_destino_id: tipo === "traslado" ? almacenDestinoId : null,
      cliente_id: clienteId || null,
      correlativo_profit: correlativo,
      nota,
      items: itemsValidos,
    };

    const guardarEnColaOffline = async () => {
      const almObj = almacenes.find((a) => a.id === almacenOrigenId);
      const cliObj = clientes.find((c) => c.id === clienteId);
      const totalU = itemsValidos.reduce((s, x) => s + Math.abs(x.cantidad), 0);
      await encolarMovimientoOffline({
        idLocal:
          typeof crypto !== "undefined" && crypto.randomUUID
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        creadoEn: new Date().toISOString(),
        payload,
        resumen: {
          tipo,
          almacenCodigo: almObj?.codigo ?? "S011",
          clienteNombre: cliObj?.nombre ?? "",
          totalItems: itemsValidos.length,
          totalUnidades: totalU,
          itemsResumen: carrito.slice(0, 4).map((i) => `${i.cantidad}× ${i.codigo_base}`),
        },
        estado: "pendiente",
      });
      await ajustarStockLocalOffline(payload);
      await recargarCola();
      setAviso(
        `Sin conexión: movimiento (${tipo.toUpperCase()}) guardado en cola offline (${itemsValidos.length} art., ${totalU} u.). Se enviará automáticamente al volver el internet.`
      );
      setCarrito([]);
      setCorrelativo("");
      setNota("");
    };

    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await guardarEnColaOffline();
        return;
      }

      const res = await registrarMovimientoCarritoAction(payload);

      if (res.error) {
        const msg = res.error.toLowerCase();
        if (msg.includes("fetch") || msg.includes("network") || !navigator.onLine) {
          await guardarEnColaOffline();
          return;
        }
        setError(res.error);
        return;
      }

      setAviso(
        `Movimiento (${tipo.toUpperCase()}) registrado correctamente: ${
          res.resultado?.total_items ?? itemsValidos.length
        } artículo(s), ${res.resultado?.total_unidades ?? 0} unidad(es). El stock se actualizó al instante.`
      );
      setCarrito([]);
      setCorrelativo("");
      setNota("");
      router.refresh();
    } catch {
      await guardarEnColaOffline();
    } finally {
      setRegistrando(false);
    }
  }

  const totalUnidadesCarrito = carrito.reduce(
    (acc, it) => acc + Math.abs(it.cantidad),
    0
  );

  const historialFiltrado = useMemo(() => {
    const q = filtroBitacora.trim().toLowerCase();
    return historialInicial.filter((h) => {
      if (filtroTipoBit !== "todos" && h.tipo !== filtroTipoBit) return false;
      if (filtroEstadoBit !== "todos" && h.estado !== filtroEstadoBit) return false;
      if (!q) return true;
      const enCabecera =
        h.correlativo_profit.toLowerCase().includes(q) ||
        (h.documento_anterior ?? "").toLowerCase().includes(q) ||
        etiquetaTipoDocumento(h.tipo_documento).toLowerCase().includes(q) ||
        h.nota.toLowerCase().includes(q) ||
        (h.motivo_anulacion ?? "").toLowerCase().includes(q) ||
        (h.cliente?.nombre ?? "").toLowerCase().includes(q) ||
        (h.usuario?.nombre ?? "").toLowerCase().includes(q);
      if (enCabecera) return true;
      return h.detalles.some(
        (d) =>
          (d.articulo?.codigo_base ?? "").toLowerCase().includes(q) ||
          (d.articulo?.descripcion ?? "").toLowerCase().includes(q)
      );
    });
  }, [historialInicial, filtroBitacora, filtroTipoBit, filtroEstadoBit]);

  function abrirModalCambiarDoc(m: MovimientoHistorialItem) {
    setModalDocMov(m);
    setDocNuevoTipo(m.tipo_documento === "nota_entrega" ? "factura" : m.tipo_documento);
    setDocNuevoCorr(m.correlativo_profit || "");
    setDocMotivo(
      m.tipo_documento === "nota_entrega"
        ? "Conversión de Nota de Entrega a Factura fiscal"
        : ""
    );
    setError(null);
  }

  async function confirmarCambiarDoc(e: React.FormEvent) {
    e.preventDefault();
    if (!modalDocMov) return;
    setGuardandoDoc(true);
    setError(null);
    setAviso(null);
    try {
      const res = await cambiarDocumentoMovimientoAction({
        movimiento_id: modalDocMov.id,
        nuevo_tipo_documento: docNuevoTipo,
        nuevo_correlativo: docNuevoCorr,
        motivo: docMotivo,
      });
      if (res.error) {
        setError(res.error);
        return;
      }
      setAviso(
        `Documento actualizado a ${etiquetaTipoDocumento(docNuevoTipo)}${
          docNuevoCorr.trim() ? ` #${docNuevoCorr.trim()}` : ""
        } sin modificar el stock. Quedó registrado en la Bitácora Inalterable.`
      );
      setModalDocMov(null);
      router.refresh();
    } finally {
      setGuardandoDoc(false);
    }
  }

  function abrirModalAnular(m: MovimientoHistorialItem) {
    setModalAnularMov(m);
    setAnularMotivo("");
    setError(null);
  }

  async function confirmarAnularMovimiento(e: React.FormEvent) {
    e.preventDefault();
    if (!modalAnularMov) return;
    setAnulando(true);
    setError(null);
    setAviso(null);
    try {
      const res = await anularMovimientoAdminAction({
        movimiento_id: modalAnularMov.id,
        motivo: anularMotivo,
      });
      if (res.error) {
        setError(res.error);
        return;
      }
      const etiqAviso =
        (res.resultado?.etiquetas_vinculadas ?? 0) > 0
          ? ` Recuerda revisar/anular las ${res.resultado?.etiquetas_vinculadas} etiqueta(s) de envío asociadas en el módulo Etiquetas.`
          : "";
      setAviso(
        `Movimiento anulado contablemente: se revirtieron ${res.resultado?.total_items ?? 0} artículo(s) (${res.resultado?.total_unidades ?? 0} u.) al stock y se registró en la Bitácora Inalterable.${etiqAviso}`
      );
      setModalAnularMov(null);
      router.refresh();
    } finally {
      setAnulando(false);
    }
  }

  function toggleExpandir(id: string) {
    setExpandidos((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="space-y-4">
      {/* Cabecera + selector de pestaña */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-zinc-900">
            Movimientos y Despachos
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Carrito transaccional con correlativo Profit, enlace a clientes y
            trazabilidad completa de quién movió cada artículo.
          </p>
        </div>

        <div className="inline-flex bg-white border border-zinc-200 rounded-xl p-1 gap-1 self-start">
          {puedeOperar && (
            <button
              type="button"
              onClick={() => setPestana("carrito")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                pestana === "carrito"
                  ? "bg-[#E00010] text-white"
                  : "text-zinc-600 hover:bg-zinc-100"
              }`}
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              <span>Carrito ({carrito.length})</span>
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
            <span>Bitácora ({historialInicial.length})</span>
          </button>
        </div>
      </div>

      {aviso && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {aviso}
          </span>
          <button type="button" onClick={() => setAviso(null)} className="cursor-pointer">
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
          <button type="button" onClick={() => setError(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Cola de movimientos offline pendientes */}
      {colaPendiente.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-amber-900 flex items-center gap-2">
              <CloudUpload className="w-4 h-4" />
              Movimientos en cola offline ({colaPendiente.length})
            </p>
            {enLinea && (
              <button
                type="button"
                disabled={sincronizandoCola}
                onClick={() => void sincronizarColaAhora()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E00010] text-white text-xs font-bold cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${sincronizandoCola ? "animate-spin" : ""}`} />
                <span>{sincronizandoCola ? "Enviando…" : "Sincronizar cola ahora"}</span>
              </button>
            )}
          </div>
          <div className="space-y-1.5">
            {colaPendiente.map((m) => (
              <div
                key={m.idLocal}
                className="p-2.5 rounded-xl bg-white border border-amber-200 text-xs flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="font-bold text-zinc-900 truncate">
                    {m.resumen.tipo.toUpperCase()} · {m.resumen.almacenCodigo} ·{" "}
                    {m.resumen.totalItems} art. ({m.resumen.totalUnidades} u.)
                  </p>
                  <p className="text-[11px] text-zinc-500 truncate">
                    {m.resumen.itemsResumen.join(", ")}
                    {m.resumen.clienteNombre ? ` · ${m.resumen.clienteNombre}` : ""}
                  </p>
                  {m.ultimoError && (
                    <p className="text-[11px] text-red-700 font-semibold mt-0.5">
                      Error al sincronizar: {m.ultimoError}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void descartarMovimientoCola(m.idLocal)}
                  title="Descartar de la cola local"
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PESTAÑA 1: CARRITO */}
      {pestana === "carrito" && puedeOperar && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Izquierda (7 cols): Tipo + Buscador + Artículos en carrito */}
          <div className="lg:col-span-7 space-y-4">
            {/* Tipo de movimiento */}
            <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3">
              <p className="text-xs font-bold text-zinc-700 uppercase tracking-wide">
                1 · Tipo de movimiento
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {TIPOS.map((t) => {
                  const Icono = t.icono;
                  const activo = tipo === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setTipo(t.id);
                        if (t.id === "traslado") setTipoDocumento("traslado");
                        else if (t.id === "ajuste") setTipoDocumento("ajuste");
                        else if (t.id === "salida") {
                          if (tipoDocumento !== "nota_entrega") {
                            setTipoDocumento("factura");
                          }
                        } else {
                          setTipoDocumento("otro");
                        }
                      }}
                      className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                        activo
                          ? t.colorActivo
                          : "bg-zinc-50 text-zinc-800 border-zinc-200 hover:border-zinc-400"
                      }`}
                    >
                      <Icono className="w-4 h-4 mb-1" />
                      <p className="text-xs font-bold leading-tight">
                        {t.etiqueta}
                      </p>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-zinc-500">
                {TIPOS.find((t) => t.id === tipo)?.desc}
              </p>
            </div>

            {/* Buscador inteligente + Carrito */}
            <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-zinc-700 uppercase tracking-wide">
                  2 · Seleccionar artículos ({carrito.length})
                </p>
                {carrito.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCarrito([])}
                    className="text-[11px] font-semibold text-zinc-500 hover:text-red-600 cursor-pointer"
                  >
                    Vaciar carrito
                  </button>
                )}
              </div>

              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={busquedaArt}
                    onChange={(e) => {
                      const v = e.target.value;
                      setBusquedaArt(v);
                      if (!v.trim()) {
                        setResultadosArt([]);
                        setMostrarListaArt(false);
                      }
                    }}
                    onFocus={() =>
                      resultadosArt.length > 0 && setMostrarListaArt(true)
                    }
                    placeholder="Busca código, descripción, apodo o ubicación (ej. MOT004, P1-02)…"
                    className="w-full pl-9 pr-9 py-2.5 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                  />
                  {buscandoArt && (
                    <Loader2 className="w-4 h-4 text-[#E00010] animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
                  )}

                  {mostrarListaArt && resultadosArt.length > 0 && (
                    <div className="absolute z-30 mt-1 w-full bg-white border border-zinc-200 rounded-xl shadow-lg max-h-72 overflow-y-auto divide-y divide-zinc-100">
                      {resultadosArt.map((art) => (
                        <button
                          key={art.id}
                          type="button"
                          onClick={() => agregarAlCarrito(art)}
                          className="w-full text-left px-3 py-2.5 hover:bg-red-50/50 flex items-center justify-between gap-3 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-zinc-900">
                              <span className="font-mono">{art.codigo_base}</span>{" "}
                              <span className="font-medium text-zinc-700">
                                · {art.descripcion}
                              </span>
                            </p>
                            <p className="text-[11px] text-zinc-500 flex items-center gap-2 mt-0.5">
                              {art.ubicacion_visible && (
                                <span className="inline-flex items-center gap-0.5 text-blue-700 font-semibold">
                                  <MapPin className="w-3 h-3" />
                                  {art.ubicacion_visible}
                                </span>
                              )}
                              <span>
                                Stock:{" "}
                                <strong
                                  className={
                                    art.stock_visible > 0
                                      ? "text-emerald-700"
                                      : "text-red-600"
                                  }
                                >
                                  {art.stock_visible} {art.unidad}
                                </strong>
                              </span>
                            </p>
                          </div>
                          <span className="text-xs font-bold text-[#E00010] shrink-0">
                            + Agregar
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setEscanerCarritoAbierto(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-zinc-900 hover:bg-[#E00010] text-white text-xs font-bold shrink-0 cursor-pointer transition"
                >
                  <QrCode className="w-4 h-4" />
                  <span className="hidden sm:inline">Escanear QR</span>
                </button>
              </div>

              {carrito.length === 0 ? (
                <div className="py-8 text-center bg-zinc-50 rounded-xl border border-dashed border-zinc-200 space-y-1">
                  <ShoppingCart className="w-7 h-7 text-zinc-300 mx-auto" />
                  <p className="text-xs font-semibold text-zinc-600">
                    Tu carrito está vacío
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    Busca artículos arriba para ir agregándolos con sus
                    cantidades.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {carrito.map((it) => {
                    const delta =
                      tipo === "entrada"
                        ? Math.abs(it.cantidad)
                        : tipo === "salida" || tipo === "traslado"
                        ? -Math.abs(it.cantidad)
                        : it.cantidad;
                    const stockNuevo = it.stock_actual + delta;
                    const quedaNegativo = stockNuevo < 0;

                    return (
                      <div
                        key={it.articulo_id}
                        className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          quedaNegativo
                            ? "bg-red-50/60 border-red-200"
                            : "bg-zinc-50 border-zinc-200"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs font-bold text-zinc-900">
                              {it.codigo_base}
                            </span>
                            {it.ubicacion && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-semibold">
                                <MapPin className="w-2.5 h-2.5" />
                                {it.ubicacion}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-zinc-700 truncate mt-0.5">
                            {it.descripcion}
                          </p>
                          <p className="text-[11px] mt-1">
                            Stock:{" "}
                            <strong className="text-zinc-700">
                              {it.stock_actual}
                            </strong>{" "}
                            →{" "}
                            <strong
                              className={
                                quedaNegativo
                                  ? "text-red-700"
                                  : stockNuevo === 0
                                  ? "text-amber-700"
                                  : "text-emerald-700"
                              }
                            >
                              {stockNuevo} {it.unidad}
                            </strong>
                            {quedaNegativo && (
                              <span className="ml-1.5 text-[10px] font-bold text-red-700">
                                (quedará en negativo)
                              </span>
                            )}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              cambiarCantidad(it.articulo_id, it.cantidad - 1)
                            }
                            className="w-8 h-8 rounded-lg bg-white border border-zinc-200 hover:border-zinc-400 flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <input
                            type="number"
                            value={it.cantidad}
                            onChange={(e) =>
                              cambiarCantidad(
                                it.articulo_id,
                                Number(e.target.value) || 0
                              )
                            }
                            className="w-16 h-8 text-center text-xs font-bold bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E00010]"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              cambiarCantidad(it.articulo_id, it.cantidad + 1)
                            }
                            className="w-8 h-8 rounded-lg bg-white border border-zinc-200 hover:border-zinc-400 flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => quitarDelCarrito(it.articulo_id)}
                            aria-label="Quitar"
                            className="p-2 rounded-lg text-zinc-400 hover:text-red-600 hover:bg-red-50 cursor-pointer ml-1"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Derecha (5 cols): Datos de respaldo Profit + Cliente + Confirmación */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3.5">
              <p className="text-xs font-bold text-zinc-700 uppercase tracking-wide">
                3 · Respaldo Profit y destino
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                    {tipo === "entrada"
                      ? "Almacén que recibe *"
                      : "Almacén origen *"}
                  </label>
                  <select
                    value={almacenOrigenId}
                    onChange={(e) => setAlmacenOrigenId(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-semibold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010]"
                  >
                    {(() => {
                      const { s01, s02 } = agruparAlmacenesPorSede(almacenesOperables);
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

                {tipo === "traslado" && (
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                      Almacén destino *
                    </label>
                    <select
                      value={almacenDestinoId}
                      onChange={(e) => setAlmacenDestinoId(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-semibold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010]"
                    >
                      <option value="">Selecciona destino…</option>
                      {(() => {
                        const dest = almacenes.filter((a) => a.id !== almacenOrigenId);
                        const { s01, s02 } = agruparAlmacenesPorSede(dest);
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
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                    Tipo de documento
                  </label>
                  <select
                    value={tipoDocumento}
                    onChange={(e) =>
                      setTipoDocumento(e.target.value as TipoDocumentoMovimiento)
                    }
                    className="w-full px-3 py-2 text-xs font-semibold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010]"
                  >
                    {TIPOS_DOCUMENTO_OPCIONES.map((op) => (
                      <option key={op.id} value={op.id}>
                        {op.etiqueta} ({op.abrev})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                    Correlativo Profit Plus
                  </label>
                  <input
                    type="text"
                    value={correlativo}
                    onChange={(e) => setCorrelativo(e.target.value)}
                    placeholder="Ej. 302, FAC-004512, NE-1100…"
                    className="w-full px-3 py-2 text-sm font-mono bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                  />
                </div>
              </div>
              {correlativoDuplicado && (
                <p className="text-[11px] text-amber-700 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  Este correlativo ya aparece en un movimiento activo previo.
                  Verifica que no sea un despacho repetido.
                </p>
              )}

              {/* Selector de cliente (especialmente útil en Salidas) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-zinc-600">
                    Cliente {tipo === "salida" ? "(recomendado)" : "(opcional)"}
                  </label>
                  <button
                    type="button"
                    onClick={() => setMostrarClienteRapido((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#E00010] hover:underline cursor-pointer"
                  >
                    <UserPlus className="w-3 h-3" />
                    <span>{mostrarClienteRapido ? "Cancelar" : "+ Cliente rápido"}</span>
                  </button>
                </div>

                {!mostrarClienteRapido ? (
                  <select
                    value={clienteId}
                    onChange={(e) => setClienteId(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010]"
                  >
                    <option value="">— Sin cliente específico —</option>
                    {clientes
                      .filter((c) => c.activo)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nombre}
                          {c.rif_cedula ? ` (${c.rif_cedula})` : ""}
                        </option>
                      ))}
                  </select>
                ) : (
                  <form
                    onSubmit={crearClienteRapido}
                    className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 space-y-2"
                  >
                    <input
                      type="text"
                      required
                      value={nuevoCliNombre}
                      onChange={(e) => setNuevoCliNombre(e.target.value)}
                      placeholder="Nombre / Razón social *"
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-200 rounded-lg"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={nuevoCliRif}
                        onChange={(e) => setNuevoCliRif(e.target.value)}
                        placeholder="RIF / Cédula"
                        className="px-2.5 py-1.5 text-xs uppercase bg-white border border-zinc-200 rounded-lg"
                      />
                      <input
                        type="text"
                        value={nuevoCliTel}
                        onChange={(e) => setNuevoCliTel(e.target.value)}
                        placeholder="Teléfono"
                        className="px-2.5 py-1.5 text-xs bg-white border border-zinc-200 rounded-lg"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={creandoCliente}
                      className="w-full py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      {creandoCliente ? "Guardando…" : "Guardar y seleccionar cliente"}
                    </button>
                  </form>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                  Motivo / Observación
                </label>
                <textarea
                  rows={2}
                  value={nota}
                  onChange={(e) => setNota(e.target.value)}
                  placeholder="Ej. Venta mostrador, despacho MRW, reposición semanal…"
                  className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white resize-none"
                />
              </div>

              {/* Resumen y botón principal */}
              <div className="pt-2 border-t border-zinc-100 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-500">Resumen del carrito:</span>
                  <span className="font-bold text-zinc-900">
                    {carrito.length} artículo(s) · {totalUnidadesCarrito}{" "}
                    unidad(es)
                  </span>
                </div>

                <button
                  type="button"
                  disabled={registrando || carrito.length === 0}
                  onClick={confirmarMovimiento}
                  className="w-full py-3 px-4 rounded-xl bg-[#E00010] hover:bg-[#B8000D] disabled:opacity-45 text-white text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  {registrando ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Aplicando movimiento…</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Confirmar {tipo} y actualizar stock</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PESTAÑA 2: BITÁCORA GLOBAL DE MOVIMIENTOS */}
      {pestana === "historial" && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={filtroBitacora}
                onChange={(e) => setFiltroBitacora(e.target.value)}
                placeholder="Buscar por correlativo Profit, código, artículo, cliente o nota…"
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                ["todos", "Todos"],
                ["salida", "Salidas"],
                ["entrada", "Entradas"],
                ["traslado", "Traslados"],
                ["ajuste", "Ajustes"],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFiltroTipoBit(id)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap cursor-pointer ${
                    filtroTipoBit === id
                      ? "bg-zinc-900 text-white border-zinc-900"
                      : "bg-white text-zinc-700 border-zinc-200"
                  }`}
                >
                  {label}
                </button>
              ))}

              <div className="w-px h-6 bg-zinc-200 mx-0.5 hidden sm:block" />

              {(
                [
                  ["todos", "Activos y Anulados"],
                  ["activo", "Solo Activos"],
                  ["anulado", "Anulados"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFiltroEstadoBit(id)}
                  className={`px-2.5 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap cursor-pointer ${
                    filtroEstadoBit === id
                      ? id === "anulado"
                        ? "bg-red-700 text-white border-red-700"
                        : "bg-[#E00010] text-white border-[#E00010]"
                      : "bg-white text-zinc-600 border-zinc-200"
                  }`}
                >
                  {label}
                </button>
              ))}

              {esAdmin && (
                <Link
                  href="/auditoria"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 bg-white hover:border-[#E00010] hover:text-[#E00010] text-xs font-bold text-zinc-800 whitespace-nowrap transition ml-auto"
                >
                  <ScrollText className="w-3.5 h-3.5 text-[#E00010]" />
                  <span>Auditoría Inalterable</span>
                </Link>
              )}
            </div>
          </div>

          {historialFiltrado.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center text-xs text-zinc-500">
              No hay movimientos que coincidan con los filtros actuales.
            </div>
          ) : (
            <div className="space-y-2">
              {historialFiltrado.slice(0, 100).map((m) => {
                const abierto = expandidos.has(m.id);
                const esAnulado = m.estado === "anulado";
                const totalU = m.detalles.reduce(
                  (acc, d) => acc + Math.abs(d.cantidad),
                  0
                );
                return (
                  <div
                    key={m.id}
                    className={`bg-white border rounded-2xl overflow-hidden ${
                      esAnulado
                        ? "border-red-200/90 bg-red-50/20"
                        : "border-zinc-200"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleExpandir(m.id)}
                      className="w-full p-3.5 text-left flex items-start sm:items-center justify-between gap-3 hover:bg-zinc-50/80 cursor-pointer"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase ${badgeTipo(
                              m.tipo
                            )}`}
                          >
                            {m.tipo}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${badgeDocumento(
                              m.tipo_documento
                            )}`}
                          >
                            {etiquetaTipoDocumento(m.tipo_documento)}
                          </span>
                          {esAnulado && (
                            <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-extrabold uppercase tracking-wide">
                              ANULADO
                            </span>
                          )}
                          {m.correlativo_profit && (
                            <span
                              className={`font-mono text-xs font-bold ${
                                esAnulado
                                  ? "line-through text-zinc-400"
                                  : "text-zinc-900"
                              }`}
                            >
                              Profit #{m.correlativo_profit}
                            </span>
                          )}
                          {m.documento_anterior && (
                            <span
                              title={`Referencia previa: ${m.documento_anterior}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-[10px] font-semibold text-blue-800"
                            >
                              Antes: {m.documento_anterior}
                            </span>
                          )}
                          <span className="text-[11px] text-zinc-400">
                            {new Date(m.fecha).toLocaleString("es-VE", {
                              day: "2-digit",
                              month: "2-digit",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                          {m.almacen_origen && (
                            <span className="text-[11px] font-semibold text-zinc-600">
                              {m.almacen_origen.codigo}
                              {m.almacen_destino
                                ? ` → ${m.almacen_destino.codigo}`
                                : ""}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-700 truncate">
                          {m.cliente ? (
                            <strong className="text-zinc-900">
                              Cliente: {m.cliente.nombre} ·{" "}
                            </strong>
                          ) : null}
                          {m.nota || m.usuario?.nombre || "Sin nota"}
                        </p>
                        {esAnulado && (
                          <p className="text-[11px] text-red-700 font-semibold">
                            Anulado por {m.anulado_por_usuario?.nombre || "Admin"}
                            {m.anulado_en
                              ? ` el ${new Date(m.anulado_en).toLocaleString("es-VE", {
                                  day: "2-digit",
                                  month: "2-digit",
                                  year: "numeric",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}`
                              : ""}
                            {m.motivo_anulacion ? ` · Motivo: ${m.motivo_anulacion}` : ""}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right">
                          <p
                            className={`text-xs font-bold ${
                              esAnulado
                                ? "line-through text-zinc-400"
                                : "text-zinc-900"
                            }`}
                          >
                            {m.detalles.length} art. · {totalU} u.
                          </p>
                          <p className="text-[10px] text-zinc-400">
                            {m.usuario?.nombre || "Usuario"}
                          </p>
                        </div>
                        {abierto ? (
                          <ChevronUp className="w-4 h-4 text-zinc-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-zinc-400" />
                        )}
                      </div>
                    </button>

                    {abierto && (
                      <div className="border-t border-zinc-100 bg-zinc-50/70 px-4 py-2.5 divide-y divide-zinc-200/60 text-xs">
                        {!esAnulado && (
                          <div className="pb-2.5 mb-1 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              {m.tipo === "salida" && puedeOperar && (
                                <Link
                                  href={`/etiquetas?movimiento_id=${m.id}`}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E00010] hover:bg-[#B8000D] text-white text-[11px] font-bold transition shrink-0"
                                >
                                  <Tag className="w-3.5 h-3.5" />
                                  <span>Crear etiqueta de envío</span>
                                </Link>
                              )}
                              {m.etiquetas_vinculadas_count > 0 && (
                                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-800">
                                  <Tag className="w-3 h-3" />
                                  {m.etiquetas_vinculadas_count} guía(s) asociada(s)
                                </span>
                              )}
                            </div>

                            {esAdmin && (
                              <div className="flex flex-wrap items-center gap-1.5 ml-auto">
                                <button
                                  type="button"
                                  onClick={() => abrirModalCambiarDoc(m)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-[11px] font-bold transition cursor-pointer"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                  <span>
                                    {m.tipo_documento === "nota_entrega"
                                      ? "Convertir a Factura / Editar Doc."
                                      : "Cambiar Doc. / Correlativo"}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => abrirModalAnular(m)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-600 hover:text-white text-red-700 text-[11px] font-bold transition cursor-pointer"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>Anular movimiento</span>
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                        {m.detalles.map((d) => (
                          <div
                            key={d.id}
                            className="py-2 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              {d.articulo ? (
                                <Link
                                  href={`/inventario/${d.articulo.id}`}
                                  className="hover:text-[#E00010]"
                                >
                                  <span className="font-mono font-bold text-zinc-900">
                                    {d.articulo.codigo_base}
                                  </span>{" "}
                                  <span className="text-zinc-700">
                                    · {d.articulo.descripcion}
                                  </span>
                                </Link>
                              ) : (
                                <span className="text-zinc-500">Artículo</span>
                              )}
                            </div>
                            <div className="text-right shrink-0 tabular-nums">
                              <span
                                className={`font-bold ${
                                  esAnulado
                                    ? "line-through text-zinc-400"
                                    : d.cantidad > 0
                                    ? "text-emerald-700"
                                    : "text-red-700"
                                }`}
                              >
                                {d.cantidad > 0 ? `+${d.cantidad}` : d.cantidad}
                              </span>
                              <span className="text-[11px] text-zinc-400 ml-2">
                                ({d.stock_anterior} → {d.stock_nuevo})
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      {/* Modal Solo Admin: Cambiar Tipo de Documento (ej. Nota de Entrega -> Factura) / Correlativo */}
      {modalDocMov && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4">
          <form
            onSubmit={confirmarCambiarDoc}
            className="bg-white border border-zinc-200 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-zinc-900 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-indigo-600" />
                  <span>Cambiar documento / Correlativo Profit</span>
                </h3>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Acción exclusiva de Administrador · Queda registrada en la Bitácora Inalterable.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalDocMov(null)}
                className="p-1.5 rounded-lg border border-zinc-200 text-zinc-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-xs space-y-1">
              <p className="text-[11px] font-semibold text-zinc-500">Documento actual:</p>
              <p className="font-bold text-zinc-900 flex items-center gap-1.5 flex-wrap">
                <span>{etiquetaTipoDocumento(modalDocMov.tipo_documento)}</span>
                <span className="font-mono">
                  {modalDocMov.correlativo_profit
                    ? `#${modalDocMov.correlativo_profit}`
                    : "(sin correlativo)"}
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-indigo-600" />
                <span className="text-indigo-700">
                  {etiquetaTipoDocumento(docNuevoTipo)}
                  {docNuevoCorr.trim() ? ` #${docNuevoCorr.trim()}` : ""}
                </span>
              </p>
              <p className="text-[11px] text-emerald-700 font-medium">
                El stock físico no se modificará; se conservará la referencia previa visible en el historial.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                  Nuevo tipo de documento *
                </label>
                <select
                  value={docNuevoTipo}
                  onChange={(e) =>
                    setDocNuevoTipo(e.target.value as TipoDocumentoMovimiento)
                  }
                  className="w-full px-3 py-2 text-xs font-semibold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010]"
                >
                  {TIPOS_DOCUMENTO_OPCIONES.map((op) => (
                    <option key={op.id} value={op.id}>
                      {op.etiqueta} ({op.abrev})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                  Nuevo correlativo Profit
                </label>
                <input
                  type="text"
                  value={docNuevoCorr}
                  onChange={(e) => setDocNuevoCorr(e.target.value)}
                  placeholder="Ej. FAC-008912"
                  className="w-full px-3 py-2 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                Motivo del cambio (obligatorio para auditoría) *
              </label>
              <textarea
                rows={2}
                required
                minLength={3}
                value={docMotivo}
                onChange={(e) => setDocMotivo(e.target.value)}
                placeholder="Ej. Cliente facturó la Nota de Entrega original…"
                className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setModalDocMov(null)}
                className="px-3.5 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardandoDoc || docMotivo.trim().length < 3}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 text-white text-xs font-bold cursor-pointer"
              >
                {guardandoDoc ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                <span>Confirmar cambio</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Solo Admin: Anular Movimiento Contablemente */}
      {modalAnularMov && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-4">
          <form
            onSubmit={confirmarAnularMovimiento}
            className="bg-white border border-red-200 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-red-700 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4" />
                  <span>Anular movimiento contablemente</span>
                </h3>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  No borra el registro: lo marca como ANULADO, revierte el stock exacto y lo excluye de estadísticas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalAnularMov(null)}
                className="p-1.5 rounded-lg border border-zinc-200 text-zinc-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalAnularMov.etiquetas_vinculadas_count > 0 && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                <div>
                  <p className="font-bold">
                    Atención: este despacho tiene {modalAnularMov.etiquetas_vinculadas_count} etiqueta(s) de envío vinculada(s).
                  </p>
                  <p className="text-[11px] mt-0.5">
                    Al anular el movimiento, recuerda verificar o cancelar la guía física en el módulo de Etiquetas.
                  </p>
                </div>
              </div>
            )}

            <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-xs space-y-1.5 max-h-40 overflow-y-auto">
              <p className="text-[11px] font-bold text-zinc-700">
                Stock a revertir ({modalAnularMov.almacen_origen?.codigo ?? "Almacén"}
                {modalAnularMov.almacen_destino
                  ? ` ↔ ${modalAnularMov.almacen_destino.codigo}`
                  : ""}
                ):
              </p>
              {modalAnularMov.detalles.map((d) => {
                const reverso = -d.cantidad;
                return (
                  <div
                    key={d.id}
                    className="flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="truncate font-mono text-zinc-800">
                      {d.articulo?.codigo_base ?? "ART"}{" "}
                      <span className="font-sans text-zinc-500">
                        · {d.articulo?.descripcion ?? ""}
                      </span>
                    </span>
                    <span
                      className={`font-bold shrink-0 ${
                        reverso > 0 ? "text-emerald-700" : "text-red-700"
                      }`}
                    >
                      {reverso > 0 ? `+${reverso}` : reverso} u.
                    </span>
                  </div>
                );
              })}
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                Motivo de anulación (obligatorio, mín. 5 caracteres) *
              </label>
              <textarea
                rows={2}
                required
                minLength={5}
                value={anularMotivo}
                onChange={(e) => setAnularMotivo(e.target.value)}
                placeholder="Ej. Factura anulada en Profit / devolución completa del pedido antes de despacho…"
                className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-red-600 focus:bg-white resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setModalAnularMov(null)}
                className="px-3.5 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={anulando || anularMotivo.trim().length < 5}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-45 text-white text-xs font-bold cursor-pointer"
              >
                {anulando ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Ban className="w-3.5 h-3.5" />
                )}
                <span>Confirmar anulación y revertir stock</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Escáner QR en modo Carrito para sumar artículos de estante seguidos */}
      <EscanerQRModal
        abierto={escanerCarritoAbierto}
        onCerrar={() => setEscanerCarritoAbierto(false)}
        puedeOperar={puedeOperar}
        modoInicial="carrito"
        onArticuloParaCarrito={(art) => agregarAlCarrito(art)}
      />
    </div>
  );
}
