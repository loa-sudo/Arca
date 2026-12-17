"use client";

import { useEffect, useRef } from "react";
import { FORMATOS_ETIQUETA, type EtiquetaDraft } from "../types";
import { renderEtiquetaEnCanvas } from "../pdf-etiqueta";

interface EtiquetaPreviewProps {
  draft: EtiquetaDraft;
}

export function EtiquetaPreview({ draft }: EtiquetaPreviewProps) {
  const fmt = FORMATOS_ETIQUETA[draft.formato];
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const esVertical = fmt.altoMm > fmt.anchoMm;

  useEffect(() => {
    let cancelado = false;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const timer = setTimeout(() => {
      if (cancelado || !canvasRef.current) return;
      void renderEtiquetaEnCanvas(canvasRef.current, draft);
    }, 35);

    return () => {
      cancelado = true;
      clearTimeout(timer);
    };
  }, [draft]);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[11px] text-zinc-500">
        <span className="font-semibold text-zinc-700">
          Vista previa exacta ({fmt.nombre})
        </span>
        <span className="font-mono">
          {fmt.anchoMm} × {fmt.altoMm} mm
        </span>
      </div>

      <div className="w-full rounded-xl bg-zinc-100/90 border border-zinc-200 p-2.5 flex items-center justify-center">
        <canvas
          ref={canvasRef}
          className={`paper-preview w-full h-auto bg-white shadow-sm block ${
            esVertical ? "max-w-[300px]" : "max-w-[540px]"
          }`}
          style={{
            aspectRatio: `${fmt.anchoMm} / ${fmt.altoMm}`,
          }}
        />
      </div>
    </div>
  );
}
