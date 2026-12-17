"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Camera,
  MapPin,
  Save,
  Warehouse,
  Clock,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Tag,
  Archive,
  RotateCcw,
  Trash2,
  QrCode,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ArticuloImagen } from "@/components/ArticuloImagen";
import {
  actualizarArticuloAction,
  cambiarEstadoArticulosAction,
  eliminarArticulosAction,
  guardarStockAlmacenAction,
} from "../actions";
import type { AlmacenBasico } from "../types";

interface ArticuloRow {
  id: string;
  codigo_base: string;
  descripcion: string;
  nombres_alternos: string;
  caracteristicas: string;
  observaciones: string;
  precio_ref: number;
  imagen_url: string | null;
  unidad: string;
  activo: boolean;
  actualizado_en: string;
}

interface StockRow {
  almacen_id: string;
  cantidad: number;
  ubicacion: string;
  stock_minimo: number;
}

interface MovimientoResumen {
  id: string;
  cantidad: number;
  stock_anterior: number;
  stock_nuevo: number;
  movimiento: {
    tipo: string;
    tipo_documento?: string;
    estado?: string;
    correlativo_profit: string;
    documento_anterior?: string;
    fecha: string;
    nota: string;
    motivo_anulacion?: string;
    cliente: { nombre: string } | null;
    usuario: { nombre: string } | null;
  } | null;
}

interface ArticuloDetalleViewProps {
  articulo: ArticuloRow;
  almacenes: AlmacenBasico[];
  stocks: StockRow[];
  movimientos: MovimientoResumen[];
  puedeOperar: boolean;
  esAdmin: boolean;
}

export function ArticuloDetalleView({
  articulo,
  almacenes,
  stocks,
  movimientos,
  puedeOperar,
  esAdmin,
}: ArticuloDetalleViewProps) {
  const router = useRouter();

  const [codigoBase, setCodigoBase] = useState(articulo.codigo_base);
  const [activo, setActivo] = useState(articulo.activo);
  const [descripcion, setDescripcion] = useState(articulo.descripcion);
  const [nombresAlternos, setNombresAlternos] = useState(articulo.nombres_alternos);
  const [caracteristicas, setCaracteristicas] = useState(articulo.caracteristicas);
  const [observaciones, setObservaciones] = useState(articulo.observaciones);
  const [precioRef, setPrecioRef] = useState(String(articulo.precio_ref ?? 0));
  const [unidad, setUnidad] = useState(articulo.unidad || "UNI");
  const [imagenUrl, setImagenUrl] = useState<string | null>(articulo.imagen_url);

  const [subiendoFoto, setSubiendoFoto] = useState(false);
  const [guardandoInfo, setGuardandoInfo] = useState(false);
  const [procesandoAdmin, setProcesandoAdmin] = useState(false);
  const [guardandoAlmacen, setGuardandoAlmacen] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mapaInicial = new Map(stocks.map((s) => [s.almacen_id, s]));
  const [stockForm, setStockForm] = useState<
    Record<string, { ubicacion: string; stock_minimo: string; cantidad: string }>
  >(() => {
    const init: Record<
      string,
      { ubicacion: string; stock_minimo: string; cantidad: string }
    > = {};
    for (const a of almacenes) {
      const s = mapaInicial.get(a.id);
      init[a.id] = {
        ubicacion: s?.ubicacion ?? "",
        stock_minimo: String(s?.stock_minimo ?? 0),
        cantidad: String(s?.cantidad ?? 0),
      };
    }
    return init;
  });

  const stockTotal = Object.values(stockForm).reduce(
    (acc, s) => acc + (Number(s.cantidad) || 0),
    0
  );

  async function subirFoto(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    if (!archivo || !puedeOperar) return;
    if (archivo.size > 5 * 1024 * 1024) {
      setError("La imagen no debe superar los 5 MB.");
      return;
    }

    setSubiendoFoto(true);
    setError(null);
    setMensaje(null);

    try {
      const ext = archivo.name.split(".").pop()?.toLowerCase() || "jpg";
      const ruta = `${articulo.codigo_base.replace(/[^A-Z0-9_-]/gi, "_")}.${ext}`;
      const supabase = createClient();

      const { error: uploadErr } = await supabase.storage
        .from("articulos-imagenes")
        .upload(ruta, archivo, { upsert: true, contentType: archivo.type });

      if (uploadErr) {
        setError(`Error subiendo imagen: ${uploadErr.message}`);
        return;
      }

      const { data: pub } = supabase.storage
        .from("articulos-imagenes")
        .getPublicUrl(ruta);

      const urlConCache = `${pub.publicUrl}?v=${Date.now()}`;
      const res = await actualizarArticuloAction(articulo.id, {
        descripcion,
        nombres_alternos: nombresAlternos,
        caracteristicas,
        observaciones,
        precio_ref: Number(precioRef) || 0,
        unidad,
        imagen_url: urlConCache,
      });

      if (res.error) {
        setError(res.error);
        return;
      }

      setImagenUrl(urlConCache);
      setMensaje("Imagen actualizada correctamente.");
      router.refresh();
    } finally {
      setSubiendoFoto(false);
    }
  }

  async function guardarFicha(e: React.FormEvent) {
    e.preventDefault();
    if (!puedeOperar) return;
    setGuardandoInfo(true);
    setError(null);
    setMensaje(null);

    const res = await actualizarArticuloAction(articulo.id, {
      codigo_base: esAdmin ? codigoBase : undefined,
      descripcion,
      nombres_alternos: nombresAlternos,
      caracteristicas,
      observaciones,
      precio_ref: Number(precioRef) || 0,
      unidad,
    });

    setGuardandoInfo(false);
    if (res.error) {
      setError(res.error);
      return;
    }

    setMensaje("Ficha actualizada e indexada en el buscador inteligente.");
    router.refresh();
  }

  async function guardarAlmacen(almacenId: string) {
    if (!puedeOperar) return;
    const f = stockForm[almacenId];
    if (!f) return;

    setGuardandoAlmacen(almacenId);
    setError(null);
    setMensaje(null);

    const res = await guardarStockAlmacenAction({
      articulo_id: articulo.id,
      almacen_id: almacenId,
      ubicacion: f.ubicacion,
      stock_minimo: Number(f.stock_minimo) || 0,
      cantidad: esAdmin ? Number(f.cantidad) || 0 : undefined,
    });

    setGuardandoAlmacen(null);
    if (res.error) {
      setError(res.error);
      return;
    }

    setMensaje("Ubicación y stock mínimo guardados.");
    router.refresh();
  }

  async function alternarArchivo() {
    if (!puedeOperar) return;
    setProcesandoAdmin(true);
    setError(null);
    setMensaje(null);
    const nuevoEstado = !activo;
    const res = await cambiarEstadoArticulosAction([articulo.id], nuevoEstado);
    setProcesandoAdmin(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setActivo(nuevoEstado);
    setMensaje(
      nuevoEstado
        ? "Artículo restaurado al catálogo activo."
        : "Artículo archivado (ya no aparecerá en búsquedas normales)."
    );
    router.refresh();
  }

  async function eliminarDefinitivo() {
    if (!esAdmin) return;
    if (
      !window.confirm(
        `¿Eliminar definitivamente "${codigoBase} — ${descripcion}"?\n\nSi tiene historial de movimientos, se archivará automáticamente para proteger la auditoría.`
      )
    ) {
      return;
    }
    setProcesandoAdmin(true);
    setError(null);
    const res = await eliminarArticulosAction([articulo.id]);
    if (res.error) {
      setError(res.error);
      setProcesandoAdmin(false);
      return;
    }
    if (res.eliminados && res.eliminados > 0) {
      router.push("/");
      router.refresh();
      return;
    }
    setActivo(false);
    setProcesandoAdmin(false);
    setMensaje(
      "El artículo tiene historial de movimientos, por lo que se archivó en lugar de borrarse para proteger la auditoría."
    );
    router.refresh();
  }

  return (
    <div className="space-y-5">
      {/* Encabezado de navegación */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 hover:text-[#E00010]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Volver a Ubicación y Búsqueda</span>
        </Link>

        <div className="flex items-center gap-2">
          <Link
            href={`/etiquetas?tab=estantes&articulo_id=${articulo.id}`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-zinc-200 hover:border-[#E00010] text-xs font-semibold text-zinc-800 hover:text-[#E00010] transition"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>Etiqueta estante QR</span>
          </Link>

          <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-zinc-900 text-white">
            {articulo.codigo_base}
          </span>
        </div>
      </div>

      {mensaje && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{mensaje}</span>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Tarjeta superior: Foto + resumen + formulario ficha */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Columna izquierda: Foto + KPI rápido */}
        <div className="space-y-4">
          <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3">
            <div className="aspect-square w-full rounded-xl bg-zinc-100 border border-zinc-200 overflow-hidden relative flex items-center justify-center">
              <ArticuloImagen
                src={imagenUrl}
                alt={descripcion}
                iconClassName="w-12 h-12 text-zinc-400"
                emptyLabel="Sin foto todavía"
              />
            </div>

            {puedeOperar && (
              <label className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-zinc-200 hover:border-[#E00010] text-xs font-semibold text-zinc-800 cursor-pointer transition">
                {subiendoFoto ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#E00010]" />
                ) : (
                  <Camera className="w-4 h-4 text-[#E00010]" />
                )}
                <span>
                  {subiendoFoto
                    ? "Subiendo foto…"
                    : imagenUrl
                    ? "Cambiar foto"
                    : "Subir o tomar foto"}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  onChange={subirFoto}
                  disabled={subiendoFoto}
                  className="hidden"
                />
              </label>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="bg-white border border-zinc-200 rounded-2xl p-3.5">
              <p className="text-[11px] text-zinc-500">Stock total</p>
              <p className="text-2xl font-bold text-zinc-900 mt-0.5 tabular-nums">
                {stockTotal}{" "}
                <span className="text-xs font-normal text-zinc-400">
                  {unidad}
                </span>
              </p>
            </div>
            <div className="bg-white border border-zinc-200 rounded-2xl p-3.5">
              <p className="text-[11px] text-zinc-500">Precio ref.</p>
              <p className="text-2xl font-bold text-zinc-900 mt-0.5 tabular-nums">
                ${(Number(precioRef) || 0).toFixed(2)}
              </p>
            </div>
          </div>
        </div>

        {/* Columna derecha (2/3): Ficha editable + Almacenes */}
        <div className="lg:col-span-2 space-y-5">
          <form
            onSubmit={guardarFicha}
            className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-zinc-900 flex items-center gap-2">
                <Tag className="w-4 h-4 text-[#E00010]" />
                <span>Información del artículo e indexación</span>
              </h2>
              {puedeOperar && (
                <button
                  type="submit"
                  disabled={guardandoInfo}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#E00010] hover:bg-[#B8000D] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {guardandoInfo ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>Guardar cambios</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Código base {esAdmin ? "(admin)" : ""}
                </label>
                <input
                  type="text"
                  required
                  disabled={!esAdmin}
                  value={codigoBase}
                  onChange={(e) => setCodigoBase(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono font-bold uppercase bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white disabled:bg-zinc-100 disabled:text-zinc-600"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Descripción principal
                </label>
                <input
                  type="text"
                  required
                  disabled={!puedeOperar}
                  value={descripcion}
                  onChange={(e) => setDescripcion(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white disabled:opacity-75"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Precio referencia ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  disabled={!puedeOperar}
                  value={precioRef}
                  onChange={(e) => setPrecioRef(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white disabled:opacity-75"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Unidad
                </label>
                <input
                  type="text"
                  disabled={!puedeOperar}
                  value={unidad}
                  onChange={(e) => setUnidad(e.target.value)}
                  className="w-full px-3 py-2 text-sm uppercase bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white disabled:opacity-75"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Nombres alternos / apodos{" "}
                <span className="font-normal text-zinc-400">
                  (indexados en el buscador inteligente)
                </span>
              </label>
              <input
                type="text"
                disabled={!puedeOperar}
                value={nombresAlternos}
                onChange={(e) => setNombresAlternos(e.target.value)}
                placeholder="Ej. concha bancada, casquillo, repuesto tractor…"
                className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white disabled:opacity-75"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Características / medidas / compatibilidad
              </label>
              <textarea
                rows={2}
                disabled={!puedeOperar}
                value={caracteristicas}
                onChange={(e) => setCaracteristicas(e.target.value)}
                placeholder="Ej. Medida 0.20, compatible con motor Ford / Belarus…"
                className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white disabled:opacity-75 resize-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Observaciones internas
              </label>
              <textarea
                rows={2}
                disabled={!puedeOperar}
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                placeholder="Notas especiales para despacho o conteo físico…"
                className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white disabled:opacity-75 resize-none"
              />
            </div>
          </form>

          {/* Existencias y ubicaciones por almacén */}
          <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-zinc-900 flex items-center gap-2">
              <Warehouse className="w-4 h-4 text-[#E00010]" />
              <span>Existencias y ubicación por almacén</span>
            </h2>

            <div className="space-y-3">
              {almacenes.map((alm) => {
                const f = stockForm[alm.id] ?? {
                  ubicacion: "",
                  stock_minimo: "0",
                  cantidad: "0",
                };
                return (
                  <div
                    key={alm.id}
                    className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-zinc-900">
                          {alm.codigo} · {alm.nombre}
                        </p>
                      </div>
                      {puedeOperar && (
                        <button
                          type="button"
                          onClick={() => guardarAlmacen(alm.id)}
                          disabled={guardandoAlmacen === alm.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-zinc-200 hover:border-[#E00010] text-xs font-semibold text-zinc-800 cursor-pointer"
                        >
                          {guardandoAlmacen === alm.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Save className="w-3 h-3 text-[#E00010]" />
                          )}
                          <span>Guardar</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                          <MapPin className="w-3 h-3 inline mr-1 text-blue-600" />
                          Ubicación física
                        </label>
                        <input
                          type="text"
                          disabled={!puedeOperar}
                          value={f.ubicacion}
                          onChange={(e) =>
                            setStockForm((prev) => ({
                              ...prev,
                              [alm.id]: { ...f, ubicacion: e.target.value },
                            }))
                          }
                          placeholder="Ej. P2-08-01-F"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E00010] disabled:opacity-75"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                          Stock actual {esAdmin ? "(admin)" : "(solo lectura)"}
                        </label>
                        <input
                          type="number"
                          disabled={!esAdmin}
                          value={f.cantidad}
                          onChange={(e) =>
                            setStockForm((prev) => ({
                              ...prev,
                              [alm.id]: { ...f, cantidad: e.target.value },
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-bold bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E00010] disabled:bg-zinc-100 disabled:text-zinc-600"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                          Stock mínimo alerta
                        </label>
                        <input
                          type="number"
                          min="0"
                          disabled={!puedeOperar}
                          value={f.stock_minimo}
                          onChange={(e) =>
                            setStockForm((prev) => ({
                              ...prev,
                              [alm.id]: { ...f, stock_minimo: e.target.value },
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-[#E00010] disabled:opacity-75"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Historial de movimientos */}
          <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-zinc-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#E00010]" />
              <span>Historial de movimientos recientes</span>
            </h2>

            {movimientos.length === 0 ? (
              <p className="text-xs text-zinc-500 py-4 text-center bg-zinc-50 rounded-xl">
                Aún no hay movimientos registrados para este artículo. Cuando
                activemos el Carrito de Movimientos (Fase 2), cada entrada y
                salida aparecerá aquí con fecha, correlativo Profit, cliente y
                responsable.
              </p>
            ) : (
              <div className="divide-y divide-zinc-100 text-xs">
                {movimientos.map((m) => {
                  const tipo = m.movimiento?.tipo ?? "ajuste";
                  const badge =
                    tipo === "entrada"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : tipo === "salida"
                      ? "bg-red-50 text-red-700 border-red-200"
                      : tipo === "traslado"
                      ? "bg-blue-50 text-blue-700 border-blue-200"
                      : "bg-zinc-100 text-zinc-700 border-zinc-200";
                  const fechaFmt = m.movimiento?.fecha
                    ? new Date(m.movimiento.fecha).toLocaleString("es-VE", {
                        day: "2-digit",
                        month: "2-digit",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    : "";
                  const esAnulado = m.movimiento?.estado === "anulado";
                  const tipoDoc = m.movimiento?.tipo_documento;
                  const etiquetaDoc =
                    tipoDoc === "factura"
                      ? "Factura"
                      : tipoDoc === "nota_entrega"
                      ? "Nota de Entrega"
                      : tipoDoc === "traslado"
                      ? "Traslado"
                      : tipoDoc === "ajuste"
                      ? "Ajuste"
                      : null;
                  return (
                    <div
                      key={m.id}
                      className={`py-2.5 flex items-start justify-between gap-3 ${
                        esAnulado ? "opacity-65" : ""
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase ${badge}`}
                          >
                            {tipo}
                          </span>
                          {etiquetaDoc && (
                            <span className="px-1.5 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-[10px] font-semibold text-zinc-700">
                              {etiquetaDoc}
                            </span>
                          )}
                          {esAnulado && (
                            <span className="px-1.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-extrabold uppercase">
                              ANULADO
                            </span>
                          )}
                          {m.movimiento?.correlativo_profit && (
                            <span
                              className={`font-mono text-[11px] font-semibold text-zinc-800 ${
                                esAnulado ? "line-through text-zinc-400" : ""
                              }`}
                            >
                              #{m.movimiento.correlativo_profit}
                            </span>
                          )}
                          <span className="text-[11px] text-zinc-400">
                            {fechaFmt}
                          </span>
                        </div>
                        {m.movimiento?.documento_anterior && (
                          <p className="text-[10px] text-blue-700 font-semibold mt-0.5">
                            Antes: {m.movimiento.documento_anterior}
                          </p>
                        )}
                        <p className="text-[11px] text-zinc-600 mt-1 break-words">
                          {m.movimiento?.cliente?.nombre
                            ? `Cliente: ${m.movimiento.cliente.nombre} · `
                            : ""}
                          {m.movimiento?.nota ||
                            m.movimiento?.usuario?.nombre ||
                            "—"}
                        </p>
                        {esAnulado && m.movimiento?.motivo_anulacion && (
                          <p className="text-[10px] text-red-700 font-semibold mt-0.5">
                            Motivo anulación: {m.movimiento.motivo_anulacion}
                          </p>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <p
                          className={`font-bold text-sm tabular-nums ${
                            esAnulado
                              ? "line-through text-zinc-400"
                              : m.cantidad > 0
                              ? "text-emerald-700"
                              : "text-red-700"
                          }`}
                        >
                          {m.cantidad > 0 ? `+${m.cantidad}` : m.cantidad}
                        </p>
                        <p className="text-[10px] text-zinc-400 tabular-nums">
                          {m.stock_anterior} → {m.stock_nuevo}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Administración del artículo */}
          {puedeOperar && (
            <div className="bg-white border border-zinc-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-bold text-zinc-900">
                  Administración del artículo
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Estado actual:{" "}
                  <strong className={activo ? "text-emerald-700" : "text-amber-700"}>
                    {activo ? "Activo en catálogo" : "Archivado (oculto en búsquedas)"}
                  </strong>
                  . Los artículos con historial se archivan en lugar de borrarse.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={procesandoAdmin}
                  onClick={alternarArchivo}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-zinc-200 hover:border-zinc-400 text-xs font-semibold text-zinc-800 cursor-pointer"
                >
                  {activo ? (
                    <>
                      <Archive className="w-3.5 h-3.5" />
                      <span>Archivar</span>
                    </>
                  ) : (
                    <>
                      <RotateCcw className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Restaurar</span>
                    </>
                  )}
                </button>

                {esAdmin && (
                  <button
                    type="button"
                    disabled={procesandoAdmin}
                    onClick={eliminarDefinitivo}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-50 border border-red-200 hover:bg-[#E00010] hover:text-white text-xs font-semibold text-red-700 transition cursor-pointer"
                  >
                    {procesandoAdmin ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    <span>Eliminar definitivamente</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
