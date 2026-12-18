"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search,
  Plus,
  Trash2,
  Save,
  Image as ImageIcon,
  FileText,
  FileSpreadsheet,
  History,
  FilePlus2,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  X,
  Copy,
  Upload,
} from "lucide-react";
import { EMPRESA } from "@/lib/empresa";
import { createClient } from "@/lib/supabase/client";
import {
  buscarArticulosOffline,
  obtenerClientesOffline,
  obtenerMetaOffline,
} from "@/lib/offline-db";
import type { ArticuloBusqueda } from "@/modules/inventario/types";
import {
  calcularTotales,
  formatearMonto,
  generarNumeroPresupuesto,
  type DatosPresupuesto,
  type ItemPresupuesto,
  type PresupuestoResumenLista,
} from "../types";
import {
  exportarPresupuestoExcel,
  exportarPresupuestoImagen,
  exportarPresupuestoPdf,
} from "../exportadores";
import {
  cargarPresupuestoAction,
  eliminarPresupuestoAction,
  guardarPresupuestoAction,
} from "../actions";

interface ClienteBasicoPresupuesto {
  id: string;
  rif_cedula: string;
  nombre: string;
  telefono: string;
}

interface PresupuestosViewProps {
  historialInicial: PresupuestoResumenLista[];
  clientesCatalogo: ClienteBasicoPresupuesto[];
  tasaBcvInicial: number;
  fechaTasaInicial: string;
  usuarioId: string;
  puedeOperar: boolean;
  esAdmin: boolean;
}

const CONDICIONES_DEFECTO =
  "Precios sujetos a cambio sin previo aviso. Disponibilidad sujeta a venta previa.";
const STORAGE_PRESUPUESTOS_LOCALES = "presupuestos_locales_offline_v1";

function leerPresupuestosLocales(): Record<string, DatosPresupuesto> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_PRESUPUESTOS_LOCALES);
    return raw ? (JSON.parse(raw) as Record<string, DatosPresupuesto>) : {};
  } catch {
    return {};
  }
}

function escribirPresupuestosLocales(mapa: Record<string, DatosPresupuesto>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      STORAGE_PRESUPUESTOS_LOCALES,
      JSON.stringify(mapa)
    );
  } catch {
    // Ignorar cuota llena
  }
}

function fechaHoyTexto(): string {
  return new Date().toLocaleDateString("es-VE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function crearPresupuestoVacio(tasaBcv = 0): DatosPresupuesto {
  return {
    id: null,
    numero: generarNumeroPresupuesto(),
    fecha: fechaHoyTexto(),
    cliente_id: null,
    cliente_nombre: "",
    cliente_rif: "",
    cliente_telefono: "",
    moneda: "USD",
    tasa_cambio: tasaBcv > 0 ? tasaBcv : 0,
    iva_porcentaje: 16,
    aplicar_igtf: false,
    igtf_porcentaje: 3,
    descuento_porcentaje: 0,
    validez_dias: 5,
    condiciones: CONDICIONES_DEFECTO,
    items: [],
  };
}

export function PresupuestosView({
  historialInicial,
  clientesCatalogo,
  tasaBcvInicial,
  fechaTasaInicial,
  usuarioId,
  puedeOperar,
  esAdmin,
}: PresupuestosViewProps) {
  const router = useRouter();
  const hojaRef = useRef<HTMLDivElement | null>(null);

  const [presupuesto, setPresupuesto] = useState<DatosPresupuesto>(() =>
    crearPresupuestoVacio(tasaBcvInicial)
  );
  const [historial, setHistorial] =
    useState<PresupuestoResumenLista[]>(historialInicial);
  const [clientesDisponibles, setClientesDisponibles] =
    useState<ClienteBasicoPresupuesto[]>(clientesCatalogo);
  const [verHistorial, setVerHistorial] = useState(false);

  // Buscador de artículos
  const [busqueda, setBusqueda] = useState("");
  const [resultados, setResultados] = useState<ArticuloBusqueda[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [mostrarResultados, setMostrarResultados] = useState(false);

  // Estados de acción
  const [guardando, setGuardando] = useState(false);
  const [exportando, setExportando] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const totales = calcularTotales(presupuesto);

  useEffect(() => {
    let cancelado = false;
    async function hidratarOffline() {
      const [cliOff, metaOff] = await Promise.all([
        obtenerClientesOffline(),
        obtenerMetaOffline(),
      ]);
      if (cancelado) return;

      if (cliOff.length > clientesCatalogo.length) {
        setClientesDisponibles(
          cliOff.map((c) => ({
            id: c.id,
            rif_cedula: c.rif_cedula,
            nombre: c.nombre,
            telefono: c.telefono,
          }))
        );
      }

      if (!(tasaBcvInicial > 0) && (metaOff.tasaBcv ?? 0) > 0) {
        setPresupuesto((prev) =>
          prev.tasa_cambio > 0
            ? prev
            : { ...prev, tasa_cambio: Number(metaOff.tasaBcv) || 0 }
        );
      }

      const locales = Object.values(leerPresupuestosLocales());
      if (locales.length > 0) {
        setHistorial((prev) => {
          const ids = new Set(prev.map((x) => x.id));
          const extras: PresupuestoResumenLista[] = locales
            .filter((d) => d.id && !ids.has(d.id))
            .map((d) => ({
              id: d.id!,
              numero: `${d.numero} (Local)`,
              cliente_nombre: d.cliente_nombre || "Cliente general",
              moneda: d.moneda,
              total: calcularTotales(d).total,
              creado_en: new Date().toISOString(),
              usuario_id: usuarioId,
            }));
          return extras.length > 0 ? [...extras, ...prev] : prev;
        });
      }
    }
    const t = setTimeout(() => {
      void hidratarOffline();
    }, 50);
    return () => {
      cancelado = true;
      clearTimeout(t);
    };
  }, [clientesCatalogo.length, tasaBcvInicial, usuarioId]);

  useEffect(() => {
    const q = busqueda.trim();
    if (!q) {
      return;
    }

    let cancelado = false;
    const timer = setTimeout(async () => {
      setBuscando(true);
      try {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          const off = await buscarArticulosOffline({
            termino: q,
            estado: "todos",
            limite: 18,
          });
          if (!cancelado) {
            setResultados(off);
            setMostrarResultados(true);
          }
          return;
        }

        const supabase = createClient();
        const { data, error: rpcErr } = await supabase.rpc("buscar_articulos", {
          p_termino: q,
          p_estado: "todos",
          p_limite: 15,
        });

        if (rpcErr) {
          const off = await buscarArticulosOffline({
            termino: q,
            estado: "todos",
            limite: 18,
          });
          if (!cancelado) {
            setResultados(off);
            setMostrarResultados(true);
          }
          return;
        }

        const rows = (data ?? []) as unknown as ArticuloBusqueda[];
        if (rows.length > 0 && !cancelado) {
          const { data: ivaRows } = await supabase
            .from("articulos")
            .select("id, aplica_iva")
            .in(
              "id",
              rows.map((r) => r.id)
            );
          const mapaIva = new Map(
            (ivaRows ?? []).map((x) => [x.id, Boolean(x.aplica_iva)])
          );
          for (const r of rows) {
            r.aplica_iva = mapaIva.get(r.id) ?? Boolean(r.aplica_iva);
          }
        }
        if (!cancelado) {
          setResultados(rows);
          setMostrarResultados(true);
        }
      } catch {
        const off = await buscarArticulosOffline({
          termino: q,
          estado: "todos",
          limite: 18,
        });
        if (!cancelado) {
          setResultados(off);
          setMostrarResultados(true);
        }
      } finally {
        if (!cancelado) setBuscando(false);
      }
    }, 180);

    return () => {
      cancelado = true;
      clearTimeout(timer);
    };
  }, [busqueda]);

  function agregarDesdeCatalogo(art: ArticuloBusqueda) {
    setPresupuesto((prev) => {
      const idx = prev.items.findIndex((it) => it.articulo_id === art.id);
      if (idx !== -1) {
        const copia = [...prev.items];
        copia[idx] = { ...copia[idx], cantidad: copia[idx].cantidad + 1 };
        return { ...prev, items: copia };
      }
      const nuevo: ItemPresupuesto = {
        localId: `${art.id}-${Date.now()}`,
        articulo_id: art.id,
        codigo: art.codigo_base,
        descripcion: art.descripcion,
        unidad: art.unidad || "UNI",
        cantidad: 1,
        precio_unitario: Number(art.precio_ref) || 0,
        aplica_iva: Boolean(art.aplica_iva),
        stock_disponible: art.stock_visible,
      };
      return { ...prev, items: [...prev.items, nuevo] };
    });
    setBusqueda("");
    setResultados([]);
    setMostrarResultados(false);
    setAviso(null);
    setError(null);
  }

  function agregarManual() {
    const nuevo: ItemPresupuesto = {
      localId: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      articulo_id: null,
      codigo: "",
      descripcion: "",
      unidad: "UNI",
      cantidad: 1,
      precio_unitario: 0,
      aplica_iva: false,
      stock_disponible: null,
    };
    setPresupuesto((prev) => ({ ...prev, items: [...prev.items, nuevo] }));
  }

  function actualizarItem(localId: string, cambios: Partial<ItemPresupuesto>) {
    setPresupuesto((prev) => ({
      ...prev,
      items: prev.items.map((it) =>
        it.localId === localId ? { ...it, ...cambios } : it
      ),
    }));
  }

  function quitarItem(localId: string) {
    setPresupuesto((prev) => ({
      ...prev,
      items: prev.items.filter((it) => it.localId !== localId),
    }));
  }

  async function manejarGuardar() {
    setGuardando(true);
    setError(null);
    setAviso(null);

    const guardarCopiaLocalOffline = () => {
      if (!presupuesto.items.length) {
        setError("Agrega al menos un artículo al presupuesto antes de guardarlo.");
        return;
      }
      const idLocal =
        presupuesto.id && presupuesto.id.startsWith("local-")
          ? presupuesto.id
          : `local-${Date.now()}`;
      const copia: DatosPresupuesto = { ...presupuesto, id: idLocal };
      const mapa = leerPresupuestosLocales();
      mapa[idLocal] = copia;
      escribirPresupuestosLocales(mapa);
      setPresupuesto(copia);
      setHistorial((prev) => {
        const entrada: PresupuestoResumenLista = {
          id: idLocal,
          numero: `${presupuesto.numero.trim().toUpperCase()} (Local)`,
          cliente_nombre: presupuesto.cliente_nombre.trim() || "Cliente general",
          moneda: presupuesto.moneda,
          total: totales.total,
          creado_en: new Date().toISOString(),
          usuario_id: usuarioId,
        };
        return [entrada, ...prev.filter((p) => p.id !== idLocal)];
      });
      setAviso(
        `Sin conexión: presupuesto ${presupuesto.numero} guardado localmente en este equipo. Puedes exportarlo en Imagen, PDF o Excel.`
      );
    };

    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        guardarCopiaLocalOffline();
        return;
      }
      const payloadEnvio: DatosPresupuesto =
        presupuesto.id && presupuesto.id.startsWith("local-")
          ? { ...presupuesto, id: null }
          : presupuesto;
      const idLocalPrevio =
        presupuesto.id && presupuesto.id.startsWith("local-")
          ? presupuesto.id
          : null;

      const res = await guardarPresupuestoAction(payloadEnvio);
      if (res.error) {
        setError(res.error);
        return;
      }
      if (idLocalPrevio) {
        const mapa = leerPresupuestosLocales();
        delete mapa[idLocalPrevio];
        escribirPresupuestosLocales(mapa);
      }
      const idGuardado = res.id ?? presupuesto.id;
      setPresupuesto((prev) => ({ ...prev, id: idGuardado }));
      setAviso(`Presupuesto ${presupuesto.numero} guardado en tu historial.`);

      setHistorial((prev) => {
        const entrada: PresupuestoResumenLista = {
          id: idGuardado!,
          numero: presupuesto.numero.trim().toUpperCase(),
          cliente_nombre: presupuesto.cliente_nombre.trim() || "Cliente general",
          moneda: presupuesto.moneda,
          total: totales.total,
          creado_en: new Date().toISOString(),
          usuario_id: usuarioId,
        };
        return [
          entrada,
          ...prev.filter((p) => p.id !== idGuardado && p.id !== idLocalPrevio),
        ];
      });
      router.refresh();
    } catch {
      guardarCopiaLocalOffline();
    } finally {
      setGuardando(false);
    }
  }

  async function manejarAbrir(id: string, duplicar = false) {
    setError(null);
    setAviso(null);
    if (id.startsWith("local-")) {
      const mapa = leerPresupuestosLocales();
      const local = mapa[id];
      if (!local) {
        setError("No se encontró el borrador local en este dispositivo.");
        return;
      }
      if (duplicar) {
        setPresupuesto({
          ...local,
          id: null,
          numero: generarNumeroPresupuesto(),
          fecha: fechaHoyTexto(),
        });
        setAviso("Presupuesto local duplicado con un nuevo número.");
      } else {
        setPresupuesto(local);
        setAviso(`Presupuesto local ${local.numero} cargado.`);
      }
      setVerHistorial(false);
      return;
    }

    const res = await cargarPresupuestoAction(id);
    if (res.error || !res.datos) {
      setError(res.error || "No se pudo cargar el presupuesto.");
      return;
    }
    if (duplicar) {
      setPresupuesto({
        ...res.datos,
        id: null,
        numero: generarNumeroPresupuesto(),
        fecha: fechaHoyTexto(),
      });
      setAviso("Presupuesto duplicado con un nuevo número.");
    } else {
      setPresupuesto(res.datos);
      setAviso(`Presupuesto ${res.datos.numero} cargado.`);
    }
    setVerHistorial(false);
  }

  async function manejarEliminarGuardado(id: string, numero: string) {
    if (!window.confirm(`¿Eliminar el presupuesto ${numero} del historial?`)) {
      return;
    }
    if (id.startsWith("local-")) {
      const mapa = leerPresupuestosLocales();
      delete mapa[id];
      escribirPresupuestosLocales(mapa);
      setHistorial((prev) => prev.filter((p) => p.id !== id));
      if (presupuesto.id === id) {
        setPresupuesto(crearPresupuestoVacio(tasaBcvInicial));
      }
      setAviso(`Presupuesto local ${numero} eliminado.`);
      return;
    }
    const res = await eliminarPresupuestoAction(id);
    if (res.error) {
      setError(res.error);
      return;
    }
    setHistorial((prev) => prev.filter((p) => p.id !== id));
    if (presupuesto.id === id) {
      setPresupuesto(crearPresupuestoVacio(tasaBcvInicial));
    }
    setAviso(`Presupuesto ${numero} eliminado.`);
    router.refresh();
  }

  async function manejarExportar(formato: "png" | "pdf" | "xlsx") {
    if (presupuesto.items.length === 0) {
      setError("Agrega al menos un artículo antes de exportar.");
      return;
    }
    setExportando(formato);
    setError(null);
    setAviso(null);
    try {
      if (formato === "png") {
        if (!hojaRef.current) {
          setError("No se encontró la vista previa para exportar imagen.");
          return;
        }
        await exportarPresupuestoImagen(hojaRef.current, presupuesto.numero);
        setAviso("Imagen PNG descargada (lista para enviar por WhatsApp).");
      } else if (formato === "pdf") {
        await exportarPresupuestoPdf(presupuesto);
        setAviso("Archivo PDF generado y descargado.");
      } else {
        exportarPresupuestoExcel(presupuesto);
        setAviso("Archivo Excel (.xlsx) generado y descargado.");
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? `No se pudo exportar: ${err.message}`
          : "No se pudo exportar el presupuesto."
      );
    } finally {
      setExportando(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-zinc-900">
            Presupuestos y Cotizaciones
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Arma cotizaciones con artículos del catálogo, edita cantidades y
            precios y exporta al instante en Imagen, PDF o Excel.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {puedeOperar && (
            <Link
              href="/presupuestos/precios"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-zinc-200 hover:border-[#E00010] text-xs font-semibold text-zinc-800 transition"
            >
              <Upload className="w-3.5 h-3.5 text-[#E00010]" />
              <span>Cargar precios (PDF / Excel)</span>
            </Link>
          )}

          <button
            type="button"
            onClick={() => setVerHistorial((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
              verHistorial
                ? "bg-zinc-900 text-white border-zinc-900"
                : "bg-white text-zinc-800 border-zinc-200 hover:border-zinc-400"
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Historial ({historial.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPresupuesto(crearPresupuestoVacio(tasaBcvInicial));
              setAviso(null);
              setError(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-zinc-200 hover:border-zinc-400 text-xs font-semibold text-zinc-800 cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>Nuevo</span>
          </button>

          <button
            type="button"
            onClick={manejarGuardar}
            disabled={guardando || presupuesto.items.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E00010] hover:bg-[#B8000D] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
          >
            {guardando ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>{presupuesto.id ? "Actualizar" : "Guardar"}</span>
          </button>
        </div>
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
            className="cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between gap-2">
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

      {/* Panel de historial guardado */}
      {verHistorial && (
        <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-zinc-900">
              Presupuestos guardados recientemente
            </h2>
            <button
              type="button"
              onClick={() => setVerHistorial(false)}
              className="text-xs text-zinc-500 hover:text-zinc-800 cursor-pointer"
            >
              Cerrar
            </button>
          </div>
          {historial.length === 0 ? (
            <p className="text-xs text-zinc-500 py-4 text-center">
              Aún no has guardado ningún presupuesto.
            </p>
          ) : (
            <div className="divide-y divide-zinc-100 text-xs">
              {historial.map((h) => {
                const puedeBorrar = esAdmin || h.usuario_id === usuarioId;
                return (
                  <div
                    key={h.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-mono font-bold text-zinc-900">
                        {h.numero}{" "}
                        <span className="font-sans font-normal text-zinc-600">
                          · {h.cliente_nombre || "Cliente general"}
                        </span>
                      </p>
                      <p className="text-[11px] text-zinc-400">
                        {new Date(h.creado_en).toLocaleString("es-VE", {
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-zinc-900 tabular-nums mr-1">
                        {formatearMonto(
                          Number(h.total) || 0,
                          h.moneda === "BS" ? "BS" : "USD"
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() => manejarAbrir(h.id, false)}
                        className="px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-800 font-semibold cursor-pointer"
                      >
                        Abrir
                      </button>
                      <button
                        type="button"
                        title="Duplicar con nuevo número"
                        onClick={() => manejarAbrir(h.id, true)}
                        className="p-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-700 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      {puedeBorrar && (
                        <button
                          type="button"
                          title="Eliminar"
                          onClick={() => manejarEliminarGuardado(h.id, h.numero)}
                          className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Cuerpo principal: Editor (izquierda) + Vista previa & Exportación (derecha) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* COLUMNA IZQUIERDA: Constructor */}
        <div className="xl:col-span-6 space-y-4">
          {/* Buscador para agregar artículos */}
          <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-zinc-900">
                1 · Agregar artículos
              </h2>
              <button
                type="button"
                onClick={agregarManual}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-zinc-200 hover:border-[#E00010] text-xs font-semibold text-zinc-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#E00010]" />
                <span>Ítem manual</span>
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={busqueda}
                onChange={(e) => {
                  const val = e.target.value;
                  setBusqueda(val);
                  if (!val.trim()) {
                    setResultados([]);
                    setMostrarResultados(false);
                  }
                }}
                onFocus={() => resultados.length > 0 && setMostrarResultados(true)}
                placeholder="Busca por código, nombre o apodo (ej. MOT004, aros teflon)…"
                className="w-full pl-9 pr-9 py-2.5 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
              />
              {buscando && (
                <Loader2 className="w-4 h-4 text-[#E00010] animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
              )}

              {mostrarResultados && resultados.length > 0 && (
                <div className="absolute z-30 mt-1 w-full bg-white border border-zinc-200 rounded-xl shadow-lg max-h-72 overflow-y-auto divide-y divide-zinc-100">
                  {resultados.map((art) => (
                    <button
                      key={art.id}
                      type="button"
                      onClick={() => agregarDesdeCatalogo(art)}
                      className="w-full text-left px-3 py-2.5 hover:bg-red-50/50 flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-zinc-900 flex flex-wrap items-center gap-1.5">
                          <span className="font-mono">{art.codigo_base}</span>
                          {art.aplica_iva ? (
                            <span className="px-1.5 py-0.5 rounded bg-red-100 text-[#E00010] text-[10px] font-extrabold">
                              IVA 16%
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-600 text-[10px] font-bold">
                              (E)
                            </span>
                          )}
                          <span className="font-medium text-zinc-700">
                            · {art.descripcion}
                          </span>
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          Stock interno:{" "}
                          <strong
                            className={
                              art.stock_visible > 0
                                ? "text-emerald-700"
                                : "text-red-600"
                            }
                          >
                            {art.stock_visible} {art.unidad}
                          </strong>
                          {art.ubicacion_visible
                            ? ` · Ubic: ${art.ubicacion_visible}`
                            : ""}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs font-bold text-zinc-900">
                          ${(Number(art.precio_ref) || 0).toFixed(2)}
                        </p>
                        <span className="text-[10px] font-semibold text-[#E00010]">
                          + Agregar
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Ítems actuales editables */}
            {presupuesto.items.length === 0 ? (
              <p className="text-xs text-zinc-500 text-center py-6 bg-zinc-50 rounded-xl border border-dashed border-zinc-200">
                Usa el buscador arriba para agregar artículos al presupuesto o
                pulsa <strong>+ Ítem manual</strong>.
              </p>
            ) : (
              <div className="space-y-2.5">
                {presupuesto.items.map((it) => {
                  const sub =
                    (Number(it.cantidad) || 0) * (Number(it.precio_unitario) || 0);
                  return (
                    <div
                      key={it.localId}
                      className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1">
                          <input
                            type="text"
                            value={it.codigo}
                            onChange={(e) =>
                              actualizarItem(it.localId, {
                                codigo: e.target.value.toUpperCase(),
                              })
                            }
                            placeholder="Código"
                            className="px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E00010]"
                          />
                          <input
                            type="text"
                            value={it.descripcion}
                            onChange={(e) =>
                              actualizarItem(it.localId, {
                                descripcion: e.target.value,
                              })
                            }
                            placeholder="Descripción del artículo"
                            className="sm:col-span-2 px-2.5 py-1.5 text-xs bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E00010]"
                          />
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              actualizarItem(it.localId, {
                                aplica_iva: !it.aplica_iva,
                              })
                            }
                            title="Alternar entre Exento (E) y Gravado con IVA 16%"
                            className={`px-2 py-1 rounded-lg text-[10px] font-extrabold border cursor-pointer ${
                              it.aplica_iva
                                ? "bg-red-50 text-[#E00010] border-red-200"
                                : "bg-white text-zinc-600 border-zinc-200"
                            }`}
                          >
                            {it.aplica_iva ? "IVA 16%" : "Exento (E)"}
                          </button>
                          <button
                            type="button"
                            onClick={() => quitarItem(it.localId)}
                            aria-label="Quitar ítem"
                            className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 items-center">
                        <div>
                          <label className="block text-[10px] font-semibold text-zinc-500 mb-0.5">
                            Cantidad
                            {it.stock_disponible !== null &&
                            it.stock_disponible !== undefined
                              ? ` (Disp: ${it.stock_disponible})`
                              : ""}
                          </label>
                          <input
                            type="number"
                            min="0.01"
                            step="1"
                            value={it.cantidad}
                            onChange={(e) =>
                              actualizarItem(it.localId, {
                                cantidad: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="w-full px-2.5 py-1.5 text-xs font-bold bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E00010]"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-semibold text-zinc-500 mb-0.5">
                            Precio unit. ({presupuesto.moneda === "BS" ? "Bs." : "$"})
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={it.precio_unitario}
                            onChange={(e) =>
                              actualizarItem(it.localId, {
                                precio_unitario: Math.max(
                                  0,
                                  Number(e.target.value) || 0
                                ),
                              })
                            }
                            className="w-full px-2.5 py-1.5 text-xs font-bold bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E00010]"
                          />
                        </div>

                        <div className="text-right">
                          <p className="text-[10px] font-semibold text-zinc-500">
                            Subtotal
                          </p>
                          <p className="text-sm font-bold text-zinc-900 tabular-nums mt-0.5">
                            {formatearMonto(sub, presupuesto.moneda)}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Datos del cliente y condiciones */}
          <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3">
            <h2 className="text-sm font-bold text-zinc-900">
              2 · Datos del cliente y condiciones
            </h2>

            {clientesDisponibles.length > 0 && (
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                  Elegir de tu catálogo de clientes (autocompleta datos)
                </label>
                <select
                  value={presupuesto.cliente_id ?? ""}
                  onChange={(e) => {
                    const id = e.target.value;
                    const c = clientesDisponibles.find((x) => x.id === id);
                    if (c) {
                      setPresupuesto((p) => ({
                        ...p,
                        cliente_id: c.id,
                        cliente_nombre: c.nombre,
                        cliente_rif: c.rif_cedula,
                        cliente_telefono: c.telefono,
                      }));
                    } else {
                      setPresupuesto((p) => ({ ...p, cliente_id: null }));
                    }
                  }}
                  className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010]"
                >
                  <option value="">— Escribir cliente manualmente —</option>
                  {clientesDisponibles.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                      {c.rif_cedula ? ` (${c.rif_cedula})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                  N° Presupuesto
                </label>
                <input
                  type="text"
                  value={presupuesto.numero}
                  onChange={(e) =>
                    setPresupuesto((p) => ({ ...p, numero: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-xs font-mono font-bold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                  Cliente / Razón social
                </label>
                <input
                  type="text"
                  value={presupuesto.cliente_nombre}
                  onChange={(e) =>
                    setPresupuesto((p) => ({
                      ...p,
                      cliente_nombre: e.target.value,
                    }))
                  }
                  placeholder="Ej. Agropecuaria El Llano"
                  className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                  RIF / Cédula
                </label>
                <input
                  type="text"
                  value={presupuesto.cliente_rif}
                  onChange={(e) =>
                    setPresupuesto((p) => ({ ...p, cliente_rif: e.target.value }))
                  }
                  placeholder="J-12345678-9"
                  className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                  Teléfono
                </label>
                <input
                  type="text"
                  value={presupuesto.cliente_telefono}
                  onChange={(e) =>
                    setPresupuesto((p) => ({
                      ...p,
                      cliente_telefono: e.target.value,
                    }))
                  }
                  placeholder="0414-0000000"
                  className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                  Validez (días)
                </label>
                <input
                  type="number"
                  min="0"
                  value={presupuesto.validez_dias}
                  onChange={(e) =>
                    setPresupuesto((p) => ({
                      ...p,
                      validez_dias: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                  Moneda
                </label>
                <select
                  value={presupuesto.moneda}
                  onChange={(e) =>
                    setPresupuesto((p) => ({
                      ...p,
                      moneda: e.target.value === "BS" ? "BS" : "USD",
                    }))
                  }
                  className="w-full px-3 py-2 text-xs font-semibold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010]"
                >
                  <option value="USD">USD ($)</option>
                  <option value="BS">Bolívares (Bs.)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                  IVA (%)
                </label>
                <select
                  value={String(presupuesto.iva_porcentaje)}
                  onChange={(e) =>
                    setPresupuesto((p) => ({
                      ...p,
                      iva_porcentaje: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full px-3 py-2 text-xs font-semibold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010]"
                >
                  <option value="16">IVA 16% (Solo gravados)</option>
                  <option value="0">Sin IVA (0%)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                  Descuento (%)
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={presupuesto.descuento_porcentaje}
                  onChange={(e) =>
                    setPresupuesto((p) => ({
                      ...p,
                      descuento_porcentaje: Math.min(
                        100,
                        Math.max(0, Number(e.target.value) || 0)
                      ),
                    }))
                  }
                  className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                  Tasa BCV (Bs.){fechaTasaInicial ? ` · ${fechaTasaInicial}` : ""}
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={presupuesto.tasa_cambio}
                  onChange={(e) =>
                    setPresupuesto((p) => ({
                      ...p,
                      tasa_cambio: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  placeholder="Ej. 939.92"
                  className="w-full px-3 py-2 text-xs font-bold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                />
              </div>
            </div>

            {/* IGTF 3% y Resumen Fiscal en Bs. */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-zinc-50 border border-zinc-200 text-xs cursor-pointer">
                <span className="flex items-center gap-2 font-semibold text-zinc-800">
                  <input
                    type="checkbox"
                    checked={presupuesto.aplicar_igtf}
                    onChange={(e) =>
                      setPresupuesto((p) => ({
                        ...p,
                        aplicar_igtf: e.target.checked,
                        igtf_porcentaje: p.igtf_porcentaje || 3,
                      }))
                    }
                    className="accent-[#E00010] w-4 h-4"
                  />
                  <span>Aplicar IGTF ({presupuesto.igtf_porcentaje || 3}%)</span>
                </span>
                <span className="text-[11px] text-zinc-500">Pago en divisas</span>
              </label>

              {presupuesto.moneda === "USD" && presupuesto.tasa_cambio > 0 && (
                <div className="px-3 py-2 rounded-xl bg-red-50/70 border border-red-200 text-[11px] text-zinc-800 flex flex-wrap items-center justify-between gap-2 tabular-nums">
                  <span>
                    Base Imp.:{" "}
                    <strong className="text-[#E00010]">
                      {formatearMonto(
                        totales.baseImponible * presupuesto.tasa_cambio,
                        "BS"
                      )}
                    </strong>
                  </span>
                  <span>
                    IVA 16%:{" "}
                    <strong>
                      {formatearMonto(
                        totales.iva_monto * presupuesto.tasa_cambio,
                        "BS"
                      )}
                    </strong>
                  </span>
                </div>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                Condiciones / Notas al pie
              </label>
              <textarea
                rows={2}
                value={presupuesto.condiciones}
                onChange={(e) =>
                  setPresupuesto((p) => ({ ...p, condiciones: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white resize-none"
              />
            </div>
          </div>
        </div>

        {/* COLUMNA DERECHA: Botones de exportación + Vista previa corporativa */}
        <div className="xl:col-span-6 space-y-3">
          {/* Barra de exportación */}
          <div className="bg-white border border-zinc-200 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-zinc-700 px-1">
              Exportar presupuesto:
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={exportando !== null || presupuesto.items.length === 0}
                onClick={() => manejarExportar("png")}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
              >
                {exportando === "png" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ImageIcon className="w-3.5 h-3.5" />
                )}
                <span>Imagen (PNG)</span>
              </button>

              <button
                type="button"
                disabled={exportando !== null || presupuesto.items.length === 0}
                onClick={() => manejarExportar("pdf")}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#E00010] hover:bg-[#B8000D] disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
              >
                {exportando === "pdf" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileText className="w-3.5 h-3.5" />
                )}
                <span>PDF</span>
              </button>

              <button
                type="button"
                disabled={exportando !== null || presupuesto.items.length === 0}
                onClick={() => manejarExportar("xlsx")}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
              >
                {exportando === "xlsx" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                )}
                <span>Excel</span>
              </button>
            </div>
          </div>

          {/* Hoja corporativa imprimible / exportable a PNG con colores hex seguros */}
          <div className="overflow-x-auto rounded-2xl border border-zinc-200 shadow-xs">
            <div
              ref={hojaRef}
              style={{
                backgroundColor: "#ffffff",
                color: "#111111",
                minWidth: "540px",
              }}
              className="paper-preview p-6 space-y-5"
            >
              {/* Encabezado corporativo */}
              <div
                style={{ borderBottom: "3px solid #E00010" }}
                className="pb-4 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/logo.png"
                    alt={EMPRESA.nombre}
                    style={{ width: 48, height: 48, objectFit: "contain" }}
                  />
                  <div>
                    <p
                      style={{ color: "#111111" }}
                      className="text-lg font-extrabold tracking-tight leading-none"
                    >{EMPRESA.nombre}</p>
                    <p
                      style={{ color: "#6B7280" }}
                      className="text-[11px] font-medium mt-1"
                    >
                      PRESUPUESTO / COTIZACIÓN
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <p
                    style={{ color: "#E00010" }}
                    className="text-sm font-mono font-bold"
                  >
                    {presupuesto.numero || "PRESUPUESTO"}
                  </p>
                  <p style={{ color: "#374151" }} className="text-xs mt-0.5">
                    Fecha: {presupuesto.fecha}
                  </p>
                  {presupuesto.validez_dias > 0 && (
                    <p style={{ color: "#6B7280" }} className="text-[11px]">
                      Validez: {presupuesto.validez_dias} días
                    </p>
                  )}
                </div>
              </div>

              {/* Bloque Cliente */}
              <div
                style={{
                  backgroundColor: "#F8F9FA",
                  border: "1px solid #E5E7EB",
                }}
                className="rounded-xl p-3 grid grid-cols-2 gap-x-4 gap-y-1 text-xs"
              >
                <div className="col-span-2">
                  <span style={{ color: "#6B7280" }} className="font-semibold">
                    Cliente:{" "}
                  </span>
                  <span style={{ color: "#111111" }} className="font-bold">
                    {presupuesto.cliente_nombre || "Cliente general / Contado"}
                  </span>
                </div>
                <div>
                  <span style={{ color: "#6B7280" }} className="font-semibold">
                    RIF / C.I.:{" "}
                  </span>
                  <span>{presupuesto.cliente_rif || "—"}</span>
                </div>
                <div>
                  <span style={{ color: "#6B7280" }} className="font-semibold">
                    Teléfono:{" "}
                  </span>
                  <span>{presupuesto.cliente_telefono || "—"}</span>
                </div>
              </div>

              {/* Tabla de ítems */}
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr style={{ backgroundColor: "#111111", color: "#FFFFFF" }}>
                    <th className="py-2 px-2.5 w-8 text-center">#</th>
                    <th className="py-2 px-2.5 w-24">Código</th>
                    <th className="py-2 px-2.5">Descripción</th>
                    <th className="py-2 px-2.5 w-16 text-right">Cant.</th>
                    <th className="py-2 px-2.5 w-24 text-right">P. Unit.</th>
                    <th className="py-2 px-2.5 w-24 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {presupuesto.items.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        style={{ color: "#9CA3AF", borderBottom: "1px solid #E5E7EB" }}
                        className="py-8 text-center"
                      >
                        Sin artículos agregados todavía
                      </td>
                    </tr>
                  ) : (
                    presupuesto.items.map((it, idx) => {
                      const sub =
                        (Number(it.cantidad) || 0) *
                        (Number(it.precio_unitario) || 0);
                      return (
                        <tr
                          key={it.localId}
                          style={{
                            backgroundColor: idx % 2 === 1 ? "#FAFAFA" : "#FFFFFF",
                            borderBottom: "1px solid #E5E7EB",
                          }}
                        >
                          <td
                            style={{ color: "#6B7280" }}
                            className="py-2 px-2.5 text-center"
                          >
                            {idx + 1}
                          </td>
                          <td className="py-2 px-2.5 font-mono font-bold">
                            {it.codigo || "—"}
                          </td>
                          <td className="py-2 px-2.5">
                            <span>{it.descripcion || "Sin descripción"}</span>{" "}
                            <span
                              style={
                                it.aplica_iva
                                  ? {
                                      backgroundColor: "#FEE2E2",
                                      color: "#B8000D",
                                      border: "1px solid #FECACA",
                                    }
                                  : {
                                      backgroundColor: "#F3F4F6",
                                      color: "#4B5563",
                                      border: "1px solid #E5E7EB",
                                    }
                              }
                              className="inline-block px-1.5 py-0.5 rounded text-[9px] font-bold align-middle ml-1"
                            >
                              {it.aplica_iva ? "IVA 16%" : "(E)"}
                            </span>
                          </td>
                          <td className="py-2 px-2.5 text-right tabular-nums whitespace-nowrap">
                            {it.cantidad} {it.unidad}
                          </td>
                          <td className="py-2 px-2.5 text-right tabular-nums whitespace-nowrap">
                            {formatearMonto(
                              Number(it.precio_unitario) || 0,
                              presupuesto.moneda
                            )}
                          </td>
                          <td className="py-2 px-2.5 text-right font-bold tabular-nums whitespace-nowrap">
                            {formatearMonto(sub, presupuesto.moneda)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>

              {/* Totales fiscales */}
              <div className="flex justify-end">
                <div className="w-80 space-y-1.5 text-xs">
                  <div className="flex justify-between gap-3">
                    <span style={{ color: "#6B7280" }}>Exento (E):</span>
                    <span className="font-semibold tabular-nums text-right">
                      {formatearMonto(totales.monto_exento, presupuesto.moneda)}
                    </span>
                  </div>

                  <div className="flex justify-between gap-3">
                    <span style={{ color: "#6B7280" }}>
                      Base Imponible (IVA):
                    </span>
                    <span className="font-semibold tabular-nums text-right">
                      {formatearMonto(totales.baseImponible, presupuesto.moneda)}
                      {presupuesto.moneda === "USD" &&
                        presupuesto.tasa_cambio > 0 && (
                          <span
                            style={{ color: "#6B7280" }}
                            className="block text-[10px] font-normal"
                          >
                            {formatearMonto(
                              totales.baseImponible * presupuesto.tasa_cambio,
                              "BS"
                            )}
                          </span>
                        )}
                    </span>
                  </div>

                  {presupuesto.descuento_porcentaje > 0 && (
                    <div className="flex justify-between gap-3">
                      <span style={{ color: "#6B7280" }}>
                        Descuento ({presupuesto.descuento_porcentaje}%):
                      </span>
                      <span
                        style={{ color: "#B45309" }}
                        className="font-semibold tabular-nums"
                      >
                        -
                        {formatearMonto(
                          totales.descuento_monto,
                          presupuesto.moneda
                        )}
                      </span>
                    </div>
                  )}

                  {presupuesto.iva_porcentaje > 0 && (
                    <div className="flex justify-between gap-3">
                      <span style={{ color: "#6B7280" }}>
                        IVA ({presupuesto.iva_porcentaje}% s/ Base Imp.):
                      </span>
                      <span className="font-semibold tabular-nums text-right">
                        {formatearMonto(totales.iva_monto, presupuesto.moneda)}
                        {presupuesto.moneda === "USD" &&
                          presupuesto.tasa_cambio > 0 && (
                            <span
                              style={{ color: "#6B7280" }}
                              className="block text-[10px] font-normal"
                            >
                              {formatearMonto(
                                totales.iva_monto * presupuesto.tasa_cambio,
                                "BS"
                              )}
                            </span>
                          )}
                      </span>
                    </div>
                  )}

                  {presupuesto.aplicar_igtf && totales.igtf_monto > 0 && (
                    <div className="flex justify-between gap-3">
                      <span style={{ color: "#6B7280" }}>
                        IGTF ({presupuesto.igtf_porcentaje || 3}%):
                      </span>
                      <span className="font-semibold tabular-nums text-right">
                        {formatearMonto(totales.igtf_monto, presupuesto.moneda)}
                        {presupuesto.moneda === "USD" &&
                          presupuesto.tasa_cambio > 0 && (
                            <span
                              style={{ color: "#6B7280" }}
                              className="block text-[10px] font-normal"
                            >
                              {formatearMonto(
                                totales.igtf_monto * presupuesto.tasa_cambio,
                                "BS"
                              )}
                            </span>
                          )}
                      </span>
                    </div>
                  )}

                  <div
                    style={{ backgroundColor: "#111111", color: "#FFFFFF" }}
                    className="rounded-lg px-3 py-2 flex justify-between items-center text-sm font-bold"
                  >
                    <span>TOTAL:</span>
                    <span className="tabular-nums">
                      {formatearMonto(totales.total, presupuesto.moneda)}
                    </span>
                  </div>

                  {presupuesto.moneda === "USD" &&
                    presupuesto.tasa_cambio > 0 && (
                      <p
                        style={{ color: "#6B7280" }}
                        className="text-[11px] text-right tabular-nums pt-0.5"
                      >
                        Ref. Total Bs. (Tasa BCV {presupuesto.tasa_cambio}):{" "}
                        <strong>
                          {formatearMonto(
                            totales.total * presupuesto.tasa_cambio,
                            "BS"
                          )}
                        </strong>
                      </p>
                    )}
                </div>
              </div>

              {/* Condiciones al pie */}
              <div
                style={{ borderTop: "1px solid #E5E7EB", color: "#6B7280" }}
                className="pt-3 text-[11px] leading-relaxed space-y-1"
              >
                {presupuesto.condiciones.trim() && (
                  <>
                    <p style={{ color: "#374151" }} className="font-bold">
                      Condiciones y notas:
                    </p>
                    <p>{presupuesto.condiciones.trim()}</p>
                  </>
                )}
                <p style={{ color: "#6B7280" }} className="text-[10px]">
                  <strong>(E)</strong> Exento de IVA ·{" "}
                  <strong style={{ color: "#B8000D" }}>[IVA 16%]</strong> Gravado
                  con IVA calculado únicamente sobre la Base Imponible.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
