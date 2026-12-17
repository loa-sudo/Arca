"use client";

import { useEffect, useRef, useState } from "react";
import {
  Printer,
  FileDown,
  X,
  Loader2,
  Minus,
  Plus,
  SlidersHorizontal,
  QrCode,
  Scissors,
  FileText,
  ExternalLink,
  Copy,
} from "lucide-react";
import {
  FORMATOS_ETIQUETA,
  type EtiquetaEnvioRow,
  type FormatoEtiquetaId,
} from "../types";
import {
  descargarHojaCalibracionPdf,
  generarDocumentoPdf,
} from "../pdf-etiqueta";

interface ModalImpresionEtiquetaProps {
  etiquetas: EtiquetaEnvioRow[];
  formatoInicial: FormatoEtiquetaId;
  modoInicial?: "a4" | "termica";
  sinQrInicial?: boolean;
  onCerrar: () => void;
}

export function ModalImpresionEtiqueta({
  etiquetas,
  formatoInicial,
  modoInicial = "a4",
  sinQrInicial = false,
  onCerrar,
}: ModalImpresionEtiquetaProps) {
  const [modo, setModo] = useState<"a4" | "termica">(
    formatoInicial === "4x6" ? "termica" : modoInicial
  );
  const [formato, setFormato] = useState<FormatoEtiquetaId>(formatoInicial);
  const [copias, setCopias] = useState(1);
  const [copiaEspejoHoja, setCopiaEspejoHoja] = useState(false);
  const [sinQr, setSinQr] = useState(sinQrInicial);
  const [guiasCorte, setGuiasCorte] = useState(true);

  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [totalEtiquetas, setTotalEtiquetas] = useState(etiquetas.length);
  const [totalPaginas, setTotalPaginas] = useState(1);
  const [generando, setGenerando] = useState(true);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const lastBlobUrlRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelado = false;

    async function construir() {
      setGenerando(true);
      try {
        const res = await generarDocumentoPdf(etiquetas, {
          modo,
          formato,
          copias,
          copiaEspejoHoja: modo === "a4" && copiaEspejoHoja,
          sinQr,
          guiasCorte,
        });
        if (cancelado) {
          URL.revokeObjectURL(res.blobUrl);
          return;
        }
        if (lastBlobUrlRef.current) {
          URL.revokeObjectURL(lastBlobUrlRef.current);
        }
        lastBlobUrlRef.current = res.blobUrl;
        setPdfUrl(res.blobUrl);
        setTotalEtiquetas(res.totalEtiquetas);
        setTotalPaginas(res.totalPaginas);
      } finally {
        if (!cancelado) setGenerando(false);
      }
    }

    void construir();
    return () => {
      cancelado = true;
    };
  }, [etiquetas, modo, formato, copias, copiaEspejoHoja, sinQr, guiasCorte]);

  useEffect(() => {
    return () => {
      if (lastBlobUrlRef.current) {
        URL.revokeObjectURL(lastBlobUrlRef.current);
        lastBlobUrlRef.current = null;
      }
    };
  }, []);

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
      // Fallback en navegadores que restringen iframe.contentWindow.print() para PDFs
    }
    const nuevaVentana = window.open(pdfUrl, "_blank");
    if (nuevaVentana) {
      nuevaVentana.focus();
      setTimeout(() => {
        try {
          nuevaVentana.print();
        } catch {
          // El usuario puede presionar Ctrl+P desde la vista nativa
        }
      }, 650);
    }
  }

  function descargarPdfActual() {
    if (!pdfUrl) return;
    const a = document.createElement("a");
    a.href = pdfUrl;
    const base =
      etiquetas.length === 1
        ? `Etiqueta_${etiquetas[0].tracking}_${modo === "a4" ? "A4" : formato.replace(":", "x")}`
        : `Lote_Etiquetas_${etiquetas.length}_${modo === "a4" ? "A4" : formato.replace(":", "x")}`;
    a.download = `${base}.pdf`;
    a.click();
  }

  const fmtActual = FORMATOS_ETIQUETA[formato];

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white border border-zinc-200 rounded-2xl shadow-2xl w-full max-w-6xl h-[92vh] flex flex-col overflow-hidden">
        {/* Cabecera del Modal */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-zinc-200 flex items-center justify-between gap-3 bg-zinc-50">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold text-zinc-900 flex items-center gap-2">
              <Printer className="w-4 h-4 text-[#E00010] shrink-0" />
              <span>Centro de Impresión y Vista Previa</span>
            </h2>
            <p className="text-[11px] text-zinc-500 truncate">
              {etiquetas.length === 1
                ? `${etiquetas[0].tracking} · ${etiquetas[0].dest_nombre}`
                : `${etiquetas.length} etiquetas seleccionadas en lote`}{" "}
              · Configura tamaño, copias y elige tu impresora al instante.
            </p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="p-2 rounded-xl border border-zinc-200 bg-white hover:border-zinc-400 text-zinc-600 hover:text-zinc-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Cuerpo: Menú izquierdo + Vista previa PDF real derecha */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
          {/* Panel izquierdo: Configuración de impresión */}
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-zinc-200 p-4 overflow-y-auto space-y-4 bg-white">
            {/* 1. Modo de papel */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold text-zinc-700 uppercase tracking-wide">
                1 · Tipo de salida / papel
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setModo("a4")}
                  className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                    modo === "a4"
                      ? "bg-[#E00010] text-white border-[#E00010]"
                      : "bg-zinc-50 text-zinc-800 border-zinc-200 hover:border-zinc-400"
                  }`}
                >
                  <p className="text-xs font-bold">Hoja A4</p>
                  <p
                    className={`text-[10px] mt-0.5 ${
                      modo === "a4" ? "text-red-100" : "text-zinc-500"
                    }`}
                  >
                    Impresora láser / tinta
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setModo("termica")}
                  className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                    modo === "termica"
                      ? "bg-[#E00010] text-white border-[#E00010]"
                      : "bg-zinc-50 text-zinc-800 border-zinc-200 hover:border-zinc-400"
                  }`}
                >
                  <p className="text-xs font-bold">Tamaño exacto</p>
                  <p
                    className={`text-[10px] mt-0.5 ${
                      modo === "termica" ? "text-red-100" : "text-zinc-500"
                    }`}
                  >
                    Térmica / etiqueta directa
                  </p>
                </button>
              </div>
            </div>

            {/* 2. Formato / Tamaño */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold text-zinc-700 uppercase tracking-wide">
                2 · Tamaño de etiqueta
              </p>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(FORMATOS_ETIQUETA) as FormatoEtiquetaId[]).map(
                  (fId) => {
                    const f = FORMATOS_ETIQUETA[fId];
                    const activo = formato === fId;
                    return (
                      <button
                        key={fId}
                        type="button"
                        onClick={() => {
                          setFormato(fId);
                          if (fId === "4x6") setModo("termica");
                        }}
                        className={`p-2 rounded-xl border text-left transition cursor-pointer ${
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
                          {f.anchoMm}×{f.altoMm} mm
                          {modo === "a4" ? ` · ${f.porHoja}/hoja` : ""}
                        </p>
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            {/* 3. Copias por etiqueta */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold text-zinc-700 uppercase tracking-wide">
                3 · Copias por etiqueta
              </p>
              <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-zinc-50 border border-zinc-200">
                <span className="text-xs text-zinc-600 pl-1">
                  Cantidad de copias
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCopias((c) => Math.max(1, c - 1))}
                    className="w-7 h-7 rounded-lg bg-white border border-zinc-200 hover:border-zinc-400 flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={copias}
                    onChange={(e) =>
                      setCopias(
                        Math.max(1, Math.min(20, Number(e.target.value) || 1))
                      )
                    }
                    className="w-12 h-7 text-center text-xs font-bold bg-white border border-zinc-200 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => setCopias((c) => Math.min(20, c + 1))}
                    className="w-7 h-7 rounded-lg bg-white border border-zinc-200 hover:border-zinc-400 flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* 4. Opciones rápidas */}
            <div className="space-y-2">
              <p className="text-[11px] font-bold text-zinc-700 uppercase tracking-wide">
                4 · Opciones de impresión
              </p>
              <label className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-50 border border-zinc-200 text-xs font-medium text-zinc-800 cursor-pointer">
                <span className="flex items-center gap-2">
                  <QrCode className="w-3.5 h-3.5 text-zinc-600" />
                  Incluir código QR
                </span>
                <input
                  type="checkbox"
                  checked={!sinQr}
                  onChange={(e) => setSinQr(!e.target.checked)}
                  className="accent-[#E00010]"
                />
              </label>

              {modo === "a4" && (
                <>
                  <label className="flex items-start justify-between gap-2 p-2.5 rounded-xl bg-red-50/60 border border-red-200 text-xs font-semibold text-zinc-900 cursor-pointer">
                    <span className="flex items-start gap-2">
                      <Copy className="w-3.5 h-3.5 text-[#E00010] shrink-0 mt-0.5" />
                      <span>
                        Imprimir en espejo / copia gemela (2× en hoja)
                        <span className="block text-[10px] font-normal text-zinc-600 mt-0.5">
                          Duplica cada etiqueta en la misma hoja para tener original y copia al cortar.
                        </span>
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      checked={copiaEspejoHoja}
                      onChange={(e) => setCopiaEspejoHoja(e.target.checked)}
                      className="accent-[#E00010] mt-0.5"
                    />
                  </label>

                  <label className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-50 border border-zinc-200 text-xs font-medium text-zinc-800 cursor-pointer">
                    <span className="flex items-center gap-2">
                      <Scissors className="w-3.5 h-3.5 text-zinc-600" />
                      Guías de corte punteadas
                    </span>
                    <input
                      type="checkbox"
                      checked={guiasCorte}
                      onChange={(e) => setGuiasCorte(e.target.checked)}
                      className="accent-[#E00010]"
                    />
                  </label>
                </>
              )}
            </div>

            {/* Resumen del trabajo */}
            <div className="p-3 rounded-xl bg-zinc-900 text-white text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Etiquetas totales:</span>
                <span className="font-bold">{totalEtiquetas}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Hojas a imprimir:</span>
                <span className="font-bold">
                  {totalPaginas} {modo === "a4" ? "hoja(s) A4" : `pág. (${fmtActual.anchoMm}×${fmtActual.altoMm} mm)`}
                </span>
              </div>
              <p className="text-[10px] text-zinc-400 pt-1 border-t border-zinc-800">
                Tip: al abrir el menú de tu impresora, selecciona escala{" "}
                <strong className="text-white">100% / Tamaño real</strong>.
              </p>
            </div>

            {/* Botones de acción */}
            <div className="space-y-2 pt-1">
              <button
                type="button"
                disabled={generando || !pdfUrl}
                onClick={imprimirAhora}
                className="w-full py-3 px-4 rounded-xl bg-[#E00010] hover:bg-[#B8000D] disabled:opacity-45 text-white text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer shadow-xs"
              >
                {generando ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Printer className="w-4 h-4" />
                )}
                <span>Imprimir ahora (elegir impresora)</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={generando || !pdfUrl}
                  onClick={descargarPdfActual}
                  className="py-2 px-3 rounded-xl bg-zinc-100 hover:bg-zinc-200 disabled:opacity-45 text-zinc-900 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>Descargar PDF</span>
                </button>
                <button
                  type="button"
                  disabled={!pdfUrl}
                  onClick={() => pdfUrl && window.open(pdfUrl, "_blank")}
                  className="py-2 px-3 rounded-xl bg-white border border-zinc-200 hover:border-zinc-400 disabled:opacity-45 text-zinc-700 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Abrir pestaña</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => descargarHojaCalibracionPdf(formato)}
                className="w-full py-1.5 px-3 rounded-xl text-[11px] font-semibold text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>Imprimir hoja de calibración 10×10 mm</span>
              </button>
            </div>
          </div>

          {/* Panel derecho: Vista previa real del documento PDF */}
          <div className="lg:col-span-8 bg-zinc-800 relative flex flex-col min-h-[380px]">
            <div className="px-3.5 py-2 bg-zinc-900 text-zinc-300 text-[11px] flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-semibold">
                <FileText className="w-3.5 h-3.5 text-[#E00010]" />
                Vista previa real del documento PDF ({modo === "a4" ? "Hoja A4" : `${fmtActual.anchoMm} × ${fmtActual.altoMm} mm`})
              </span>
              {generando && (
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Actualizando…
                </span>
              )}
            </div>

            {pdfUrl ? (
              <iframe
                ref={iframeRef}
                src={pdfUrl}
                title="Vista previa PDF de etiqueta"
                className="w-full flex-1 border-0 bg-zinc-700"
              />
            ) : (
              <div className="flex-1 flex items-center justify-center text-zinc-300 text-xs gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Generando documento…
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
