"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  WifiOff,
  Search,
  MapPin,
  QrCode,
  RefreshCw,
  CloudUpload,
} from "lucide-react";
import {
  buscarArticulosOffline,
  listarColaMovimientosOffline,
  obtenerMetaOffline,
  type MovimientoOfflinePendiente,
} from "@/lib/offline-db";
import type { ArticuloBusqueda } from "@/modules/inventario/types";
import { EscanerQRModal } from "@/components/EscanerQRModal";

export default function OfflinePage() {
  const [termino, setTermino] = useState("");
  const [resultados, setResultados] = useState<ArticuloBusqueda[]>([]);
  const [totalCache, setTotalCache] = useState(0);
  const [ultimoSync, setUltimoSync] = useState<string | null>(null);
  const [cola, setCola] = useState<MovimientoOfflinePendiente[]>([]);
  const [escanerAbierto, setEscanerAbierto] = useState(false);

  useEffect(() => {
    let cancelado = false;

    async function cargar() {
      const [meta, items, pendientes] = await Promise.all([
        obtenerMetaOffline(),
        buscarArticulosOffline({ termino: "", limite: 40 }),
        listarColaMovimientosOffline(),
      ]);
      if (cancelado) return;
      setTotalCache(meta.totalArticulos);
      setUltimoSync(meta.ultimoSyncIso);
      setResultados(items);
      setCola(pendientes);
    }

    const t = setTimeout(() => {
      void cargar();
    }, 30);

    return () => {
      cancelado = true;
      clearTimeout(t);
    };
  }, []);

  async function filtrar(q: string) {
    setTermino(q);
    const items = await buscarArticulosOffline({ termino: q, limite: 60 });
    setResultados(items);
  }

  return (
    <div className="min-h-screen bg-[#f4f4f5] text-zinc-900 p-4 sm:p-6">
      <div className="max-w-3xl mx-auto space-y-4">
        <div className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
              <WifiOff className="w-5 h-5 text-amber-600" />
              <span>Modo Sin Conexión</span>
            </h1>
            <p className="text-xs text-zinc-500">
              Consulta tu inventario local ({totalCache} artículos en caché
              {ultimoSync
                ? `, actualizado ${new Date(ultimoSync).toLocaleString("es-VE")}`
                : ""}
              ) o escanea códigos QR.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setEscanerAbierto(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E00010] text-white text-xs font-bold cursor-pointer"
            >
              <QrCode className="w-4 h-4" />
              <span>Escanear QR</span>
            </button>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-800"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reintentar red</span>
            </Link>
          </div>
        </div>

        {cola.length > 0 && (
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
            <CloudUpload className="w-4 h-4 shrink-0" />
            <span>
              Tienes <strong>{cola.length} movimiento(s)</strong> guardados en cola offline listos para sincronizar apenas vuelva el internet.
            </span>
          </div>
        )}

        <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={termino}
              onChange={(e) => void filtrar(e.target.value)}
              placeholder="Buscar en copia offline por código, descripción o ubicación…"
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010]"
            />
          </div>

          {resultados.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-500">
              {totalCache === 0
                ? "Todavía no hay datos guardados en caché local. Abre la app una vez con internet para sincronizar el catálogo."
                : "No se encontraron coincidencias en tu caché offline."}
            </div>
          ) : (
            <div className="divide-y divide-zinc-100">
              {resultados.map((a) => (
                <div
                  key={a.id}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-zinc-900">
                      <span className="font-mono">{a.codigo_base}</span>{" "}
                      <span className="font-medium text-zinc-700">
                        · {a.descripcion}
                      </span>
                    </p>
                    <div className="flex items-center gap-3 text-[11px] text-zinc-500 mt-0.5">
                      {a.ubicacion_visible && (
                        <span className="inline-flex items-center gap-0.5 text-blue-700 font-semibold">
                          <MapPin className="w-3 h-3" />
                          {a.ubicacion_visible}
                        </span>
                      )}
                      {Number(a.precio_ref) > 0 && (
                        <span>Ref: ${Number(a.precio_ref).toFixed(2)}</span>
                      )}
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-zinc-100 font-bold text-zinc-800 shrink-0">
                    {a.stock_visible} {a.unidad}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <EscanerQRModal
        abierto={escanerAbierto}
        onCerrar={() => setEscanerAbierto(false)}
        puedeOperar={false}
      />
    </div>
  );
}
