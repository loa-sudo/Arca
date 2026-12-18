"use client";

import {
  Search,
  QrCode,
  ShoppingCart,
  FileText,
  Upload,
  Tag,
  ArrowLeftRight,
  PieChart,
  Lock,
  CheckCircle2,
  Ban,
  ShieldCheck,
  WifiOff,
  MapPin,
} from "lucide-react";
import { EMPRESA } from "@/lib/empresa";
import type { EscenaAyudaId } from "../contenido-ayuda";

interface EscenaCapturaUIProps {
  escena: EscenaAyudaId;
  pasoActivo?: number;
}

function Pin({ n }: { n: number }) {
  return (
    <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-[#E00010] text-white text-[10px] font-extrabold shrink-0 shadow-xs">
      {n}
    </span>
  );
}

export function EscenaCapturaUI({ escena }: EscenaCapturaUIProps) {
  return (
    <div className="rounded-2xl border border-zinc-200 bg-zinc-50 overflow-hidden shadow-xs select-none">
      {/* Barra superior estilo ventana de app */}
      <div className="px-3 py-2 bg-white border-b border-zinc-200 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-red-500/80" />
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
          <span className="ml-2 text-[11px] font-extrabold text-zinc-800 tracking-tight">
            {EMPRESA.nombre} · Vista Previa
          </span>
        </div>
        <span className="text-[10px] font-semibold text-zinc-400">
          Web / PWA / APK
        </span>
      </div>

      <div className="p-3.5 text-[11px]">
        {escena === "inventario" && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="flex-1 flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white border border-zinc-200">
                <Pin n={1} />
                <Search className="w-3.5 h-3.5 text-zinc-400" />
                <span className="text-zinc-600 truncate">
                  aros teflon · belarus · P2-08…
                </span>
              </div>
              <div className="px-2.5 py-2 rounded-xl bg-zinc-900 text-white font-bold flex items-center gap-1.5 shrink-0">
                <Pin n={2} />
                <QrCode className="w-3.5 h-3.5" />
                <span>QR</span>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-white border border-zinc-200 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-bold text-zinc-900">MOT004</span>
                  <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[9px] font-bold flex items-center gap-0.5">
                    <MapPin className="w-2.5 h-2.5" /> P2-08-E
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-red-50 text-red-700 text-[9px] font-bold">
                    Top rotación
                  </span>
                </div>
                <p className="text-[10px] text-zinc-500 truncate mt-0.5">
                  AROS DE TEFLON · Stock V001: 42 u. | B001: 18 u.
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <Pin n={3} />
                <span className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-bold text-[10px]">
                  Ver ficha
                </span>
              </div>
            </div>
          </div>
        )}

        {escena === "carrito" && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-4 gap-1.5">
              {["Salida", "Entrada", "Traslado", "Ajuste"].map((t, idx) => (
                <div
                  key={t}
                  className={`py-1.5 rounded-lg text-center font-bold border text-[10px] ${
                    idx === 0
                      ? "bg-[#E00010] text-white border-[#E00010]"
                      : "bg-white text-zinc-600 border-zinc-200"
                  }`}
                >
                  {idx === 0 && <Pin n={1} />} {t}
                </div>
              ))}
            </div>
            <div className="p-2.5 rounded-xl bg-white border border-zinc-200 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-zinc-900">
                  2× FIL001 · Stock 61 → 59
                </span>
                <span className="text-emerald-700 font-bold text-[10px]">
                  En carrito
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <div className="px-2 py-1.5 rounded-lg bg-zinc-50 border border-zinc-200 flex items-center gap-1.5">
                  <Pin n={2} />
                  <span className="font-semibold text-zinc-800">
                    Doc: Nota de Entrega
                  </span>
                </div>
                <div className="px-2 py-1.5 rounded-lg bg-zinc-50 border border-zinc-200 font-mono text-zinc-700">
                  Profit #NE-36012
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[10px]">
              <span className="flex items-center gap-1.5 font-semibold">
                <Pin n={3} />
                <WifiOff className="w-3 h-3" /> Cola offline automática si cae la señal
              </span>
              <span className="font-bold flex items-center gap-1 text-[#E00010]">
                <ShoppingCart className="w-3 h-3" /> Confirmar
              </span>
            </div>
          </div>
        )}

        {escena === "presupuesto" && (
          <div className="space-y-2">
            <div className="p-2.5 rounded-xl bg-white border border-zinc-200 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-zinc-900 flex items-center gap-1.5">
                  <Pin n={1} /> ROD00017 · Rodamiento 32207
                </span>
                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-extrabold text-[9px]">
                  IVA 16% (G)
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-zinc-900">
                  FIL001 · Filtro de Aceite
                </span>
                <span className="px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-600 font-bold text-[9px]">
                  Exento (E)
                </span>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-white border border-zinc-200 space-y-1 text-[10px]">
              <div className="flex justify-between text-zinc-600">
                <span className="flex items-center gap-1">
                  <Pin n={2} /> Exento (E):
                </span>
                <span className="font-bold">$15.00</span>
              </div>
              <div className="flex justify-between text-amber-900 bg-amber-50/70 px-1.5 py-0.5 rounded">
                <span>Base Imponible (G) en Bs.:</span>
                <span className="font-bold">$26.24 (Bs. 24.663,50)</span>
              </div>
              <div className="flex justify-between text-zinc-700">
                <span>IVA 16% + IGTF 3% opcional:</span>
                <span className="font-extrabold text-[#E00010] flex items-center gap-1">
                  <Pin n={3} /> PNG · PDF · Excel
                </span>
              </div>
            </div>
          </div>
        )}

        {escena === "precios_pdf" && (
          <div className="space-y-2.5">
            <div className="p-2.5 rounded-xl bg-white border border-dashed border-red-300 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Pin n={1} />
                <Upload className="w-4 h-4 text-[#E00010]" />
                <div>
                  <p className="font-bold text-zinc-900">
                    LISTA_DE_PRECIOS_PROFIT.pdf
                  </p>
                  <p className="text-[10px] text-zinc-500">
                    Tasa BCV detectada automáticamente · Agrupa -F
                  </p>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                Leído OK
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-white border border-zinc-200 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-zinc-700">
                <Pin n={2} /> Marca <strong>IVA 16% (G)</strong> editable por línea
              </span>
              <span className="flex items-center gap-1 font-bold text-emerald-700">
                <Pin n={3} /> Aplicar lote
              </span>
            </div>
          </div>
        )}

        {escena === "etiquetas" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="p-2.5 rounded-xl bg-white border border-zinc-300 space-y-1">
              <div className="flex items-center justify-between border-b border-red-600 pb-1">
                <span className="font-extrabold text-zinc-900 flex items-center gap-1">
                  <Pin n={1} /> {EMPRESA.nombre}
                </span>
                <QrCode className="w-5 h-5 text-zinc-800" />
              </div>
              <div className="flex items-center justify-between pt-1">
                <div className="w-10 h-10 border border-zinc-800 rounded flex items-center justify-center font-extrabold text-[8px]">
                  FRÁGIL 1:1
                </div>
                <div className="text-[9px] text-zinc-700 text-right">
                  <p className="font-bold">Destinatario · CoD-00015</p>
                  <p>Ciudad/Estado completo</p>
                </div>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-white border border-zinc-200 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-lg text-zinc-900">E</span>
                <div className="text-center">
                  <p className="font-mono font-bold text-[#E00010]">MOT061</p>
                  <p className="text-[9px] text-zinc-500">Estante QR</p>
                </div>
                <QrCode className="w-6 h-6 text-blue-700" />
              </div>
              <div className="pt-1.5 border-t border-zinc-100 flex items-center justify-between text-[10px]">
                <span className="flex items-center gap-1 text-zinc-600">
                  <Pin n={2} /> 4×6 Térmica / A4 Espejo
                </span>
                <Pin n={3} />
              </div>
            </div>
          </div>
        )}

        {escena === "solicitudes" && (
          <div className="space-y-2">
            <div className="p-2.5 rounded-xl bg-white border border-zinc-200 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-zinc-900 flex items-center gap-1.5">
                  <Pin n={1} />
                  <ArrowLeftRight className="w-3.5 h-3.5 text-blue-700" />
                  Traslado / Cambio en Kit
                </span>
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[9px]">
                  Pendiente
                </span>
              </div>
              <div className="flex items-center gap-2 text-[10px] text-zinc-700">
                <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 font-semibold">
                  Sale: Alm. Principal (V001)
                </span>
                <span>→</span>
                <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold">
                  Entra: Exhibidor / Destino
                </span>
              </div>
            </div>
            <div className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-white border border-zinc-200 text-[10px]">
              <span className="flex items-center gap-1 text-zinc-700">
                <Pin n={2} /> Comprobante PDF
              </span>
              <span className="flex items-center gap-1 font-bold text-emerald-700">
                <Pin n={3} /> Aprobar con Profit #
              </span>
            </div>
          </div>
        )}

        {escena === "reportes_profit" && (
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-2">
              <div className="p-2 rounded-xl bg-white border border-zinc-200 flex items-center gap-1.5">
                <Pin n={1} />
                <PieChart className="w-4 h-4 text-[#E00010]" />
                <div>
                  <p className="font-bold text-zinc-900">Panel</p>
                  <p className="text-[9px] text-zinc-500">Rotación real</p>
                </div>
              </div>
              <div className="p-2 rounded-xl bg-white border border-zinc-200 flex items-center gap-1.5">
                <Pin n={2} />
                <FileText className="w-4 h-4 text-emerald-700" />
                <div>
                  <p className="font-bold text-zinc-900">Conteo</p>
                  <p className="text-[9px] text-zinc-500">Semanal auto</p>
                </div>
              </div>
              <div className="p-2 rounded-xl bg-red-50 border border-red-200 flex items-center gap-1.5">
                <Pin n={3} />
                <span className="font-extrabold text-red-700">-F</span>
                <div>
                  <p className="font-bold text-red-800">Profit 2K8</p>
                  <p className="text-[9px] text-red-600">Alerta fiscal</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {escena === "admin_blindaje" && (
          <div className="space-y-2">
            <div className="p-2.5 rounded-xl bg-white border border-zinc-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Pin n={1} />
                <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-bold text-[10px]">
                  N/E → Factura (sin tocar stock)
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <Ban className="w-3.5 h-3.5 text-red-600" />
                <span className="px-2 py-0.5 rounded bg-red-600 text-white font-bold text-[10px]">
                  Anulación contable
                </span>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-zinc-900 text-white flex flex-wrap items-center justify-between gap-2 text-[10px]">
              <span className="flex items-center gap-1.5 font-bold">
                <Pin n={2} />
                <Lock className="w-3.5 h-3.5 text-[#E00010]" />
                Auditoría Inalterable (sin UPDATE/DELETE)
              </span>
              <span className="flex items-center gap-1 text-emerald-400 font-bold">
                <Pin n={3} />
                <ShieldCheck className="w-3.5 h-3.5" /> Respaldo SHA-256 + ZIP
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Pie informativo */}
      <div className="px-3 py-1.5 bg-white border-t border-zinc-200 flex items-center justify-between text-[10px] text-zinc-500">
        <span className="flex items-center gap-1">
          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
          Los números en rojo corresponden a cada paso de la guía
        </span>
        <span className="flex items-center gap-1 font-semibold text-zinc-700">
          <Tag className="w-3 h-3 text-[#E00010]" /> Modo Guiado
        </span>
      </div>
    </div>
  );
}
