"use client";

import { useState } from "react";
import { X, Loader2, Plus } from "lucide-react";
import { crearArticuloAction } from "../actions";
import type { AlmacenBasico } from "../types";

interface NuevoArticuloModalProps {
  almacenes: AlmacenBasico[];
  almacenPorDefecto: string;
  onCerrar: () => void;
  onCreado: () => void;
}

export function NuevoArticuloModal({
  almacenes,
  almacenPorDefecto,
  onCerrar,
  onCreado,
}: NuevoArticuloModalProps) {
  const [codigo, setCodigo] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [nombresAlternos, setNombresAlternos] = useState("");
  const [caracteristicas, setCaracteristicas] = useState("");
  const [observaciones, setObservaciones] = useState("");
  const [precioRef, setPrecioRef] = useState("0");
  const [unidad, setUnidad] = useState("UNI");
  const [almacenId, setAlmacenId] = useState(
    almacenPorDefecto || almacenes[0]?.id || ""
  );
  const [cantidadInicial, setCantidadInicial] = useState("0");
  const [ubicacion, setUbicacion] = useState("");
  const [stockMinimo, setStockMinimo] = useState("0");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError(null);

    const res = await crearArticuloAction({
      codigo_base: codigo,
      descripcion,
      nombres_alternos: nombresAlternos,
      caracteristicas,
      observaciones,
      precio_ref: Number(precioRef) || 0,
      unidad,
      almacen_id: almacenId || undefined,
      cantidad_inicial: Number(cantidadInicial) || 0,
      ubicacion,
      stock_minimo: Number(stockMinimo) || 0,
    });

    if (res.error) {
      setError(res.error);
      setGuardando(false);
      return;
    }

    onCreado();
    onCerrar();
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl shadow-xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-zinc-200 px-5 py-3.5 flex items-center justify-between">
          <h2 className="text-base font-bold text-zinc-900">Nuevo artículo</h2>
          <button
            type="button"
            onClick={onCerrar}
            className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={guardar} className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Código base *
              </label>
              <input
                type="text"
                required
                value={codigo}
                onChange={(e) => setCodigo(e.target.value)}
                placeholder="Ej. MOT004"
                className="w-full px-3 py-2 text-sm uppercase bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Unidad
              </label>
              <input
                type="text"
                value={unidad}
                onChange={(e) => setUnidad(e.target.value)}
                placeholder="UNI / JGO / KIT"
                className="w-full px-3 py-2 text-sm uppercase bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">
              Descripción *
            </label>
            <input
              type="text"
              required
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Ej. AROS DE TEFLON BOMBA INYECCION"
              className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">
              Nombres alternos / apodos (para búsqueda inteligente)
            </label>
            <input
              type="text"
              value={nombresAlternos}
              onChange={(e) => setNombresAlternos(e.target.value)}
              placeholder="Ej. anillo teflón, sello blanco, belarus"
              className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
            />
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
                value={precioRef}
                onChange={(e) => setPrecioRef(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Almacén inicial
              </label>
              <select
                value={almacenId}
                onChange={(e) => setAlmacenId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
              >
                {almacenes.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.codigo} — {a.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Ubicación
              </label>
              <input
                type="text"
                value={ubicacion}
                onChange={(e) => setUbicacion(e.target.value)}
                placeholder="P1-05-03-F"
                className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Stock inicial
              </label>
              <input
                type="number"
                value={cantidadInicial}
                onChange={(e) => setCantidadInicial(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Stock mínimo
              </label>
              <input
                type="number"
                min="0"
                value={stockMinimo}
                onChange={(e) => setStockMinimo(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">
              Características / medidas
            </label>
            <input
              type="text"
              value={caracteristicas}
              onChange={(e) => setCaracteristicas(e.target.value)}
              placeholder="Ej. Medida 0.20, compatible Ford / Belarus"
              className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">
              Observaciones
            </label>
            <textarea
              rows={2}
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              placeholder="Notas adicionales para el almacenista…"
              className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white resize-none"
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onCerrar}
              className="px-4 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardando}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E00010] hover:bg-[#B8000D] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
            >
              {guardando ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              <span>Guardar artículo</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
