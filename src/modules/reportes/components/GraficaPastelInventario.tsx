"use client";

import { useState } from "react";
import type {
  CategoriaDistribucionId,
  DistribucionEstadoItem,
} from "../types";

export const ESTILO_CATEGORIA: Record<
  CategoriaDistribucionId,
  {
    color: string;
    colorSuave: string;
    borde: string;
    badge: string;
    textoCorto: string;
  }
> = {
  rotacion_activa: {
    color: "#22C55E",
    colorSuave: "#DCFCE7",
    borde: "#16A34A",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    textoCorto: "Rotación Activa",
  },
  stock_estancado: {
    color: "#FACC15",
    colorSuave: "#FEF9C3",
    borde: "#CA8A04",
    badge: "bg-amber-50 text-amber-800 border-amber-200",
    textoCorto: "Stock Estancado",
  },
  agotados: {
    color: "#F97316",
    colorSuave: "#FFEDD5",
    borde: "#EA580C",
    badge: "bg-orange-50 text-orange-700 border-orange-200",
    textoCorto: "Agotados (0)",
  },
  negativos: {
    color: "#E00010",
    colorSuave: "#FEE2E2",
    borde: "#B91C1C",
    badge: "bg-red-50 text-[#E00010] border-red-200",
    textoCorto: "Stock Negativo",
  },
};

interface GraficaPastelInventarioProps {
  distribucion: DistribucionEstadoItem[];
  totalArticulos: number;
  categoriaActiva: CategoriaDistribucionId;
  onSeleccionar: (id: CategoriaDistribucionId) => void;
}

interface RebanadaCalculada {
  item: DistribucionEstadoItem;
  startAngle: number;
  endAngle: number;
  midAngle: number;
  path: string;
  labelX: number;
  labelY: number;
  esUnica: boolean;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function construirArcoDona(
  cx: number,
  cy: number,
  rExt: number,
  rInt: number,
  startAngle: number,
  endAngle: number
): string {
  const outerStart = polarToCartesian(cx, cy, rExt, endAngle);
  const outerEnd = polarToCartesian(cx, cy, rExt, startAngle);
  const innerStart = polarToCartesian(cx, cy, rInt, endAngle);
  const innerEnd = polarToCartesian(cx, cy, rInt, startAngle);
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;

  return [
    `M ${outerStart.x.toFixed(2)} ${outerStart.y.toFixed(2)}`,
    `A ${rExt} ${rExt} 0 ${largeArc} 0 ${outerEnd.x.toFixed(2)} ${outerEnd.y.toFixed(2)}`,
    `L ${innerEnd.x.toFixed(2)} ${innerEnd.y.toFixed(2)}`,
    `A ${rInt} ${rInt} 0 ${largeArc} 1 ${innerStart.x.toFixed(2)} ${innerStart.y.toFixed(2)}`,
    "Z",
  ].join(" ");
}

export function GraficaPastelInventario({
  distribucion,
  totalArticulos,
  categoriaActiva,
  onSeleccionar,
}: GraficaPastelInventarioProps) {
  const [hoverId, setHoverId] = useState<CategoriaDistribucionId | null>(null);

  const cx = 130;
  const cy = 130;
  const rExt = 96;
  const rInt = 48;

  const conDatos = distribucion.filter((d) => d.articulos > 0);
  const total = conDatos.reduce((acc, d) => acc + d.articulos, 0);

  // Garantizamos ángulo mínimo visual de 5° para rebanadas muy pequeñas (ej: negativos 0.6%)
  // para que siempre sean visibles y clickeables como en el gráfico de Excel con explosión.
  const rebanadas: RebanadaCalculada[] = (() => {
    if (total <= 0) return [];
    if (conDatos.length === 1) {
      return [
        {
          item: conDatos[0],
          startAngle: 0,
          endAngle: 359.99,
          midAngle: 180,
          path: construirArcoDona(cx, cy, rExt, rInt, 0, 359.99),
          labelX: cx,
          labelY: cy - (rExt + rInt) / 2,
          esUnica: true,
        },
      ];
    }

    const minDeg = 6;
    const rawAngles = conDatos.map((d) => (d.articulos / total) * 360);
    const boosted = rawAngles.map((a) => Math.max(a, minDeg));
    const sumBoosted = boosted.reduce((acc, a) => acc + a, 0);
    const normalized = boosted.map((a) => (a / sumBoosted) * 360);

    let cursor = 0;
    return conDatos.map((item, idx) => {
      const span = normalized[idx];
      const startAngle = cursor;
      const endAngle = cursor + span;
      const midAngle = startAngle + span / 2;
      cursor = endAngle;

      const labelPos = polarToCartesian(cx, cy, (rExt + rInt) / 2, midAngle);
      return {
        item,
        startAngle,
        endAngle,
        midAngle,
        path: construirArcoDona(cx, cy, rExt, rInt, startAngle, endAngle),
        labelX: labelPos.x,
        labelY: labelPos.y,
        esUnica: false,
      };
    });
  })();

  const focoId = hoverId ?? categoriaActiva;
  const focoItem =
    distribucion.find((d) => d.id === focoId) ?? distribucion[0] ?? null;

  return (
    <div className="flex flex-col md:flex-row items-center gap-6 w-full min-w-0">
      {/* SVG Dona Interactiva */}
      <div className="relative shrink-0 w-[250px] h-[250px] sm:w-[270px] sm:h-[270px] mx-auto md:mx-0">
        <svg
          viewBox="0 0 260 260"
          className="w-full h-full overflow-visible select-none"
          role="img"
          aria-label="Gráfica de pastel de distribución del estado del inventario"
        >
          {rebanadas.length === 0 ? (
            <circle
              cx={cx}
              cy={cy}
              r={(rExt + rInt) / 2}
              fill="none"
              stroke="#e4e4e7"
              strokeWidth={rExt - rInt}
            />
          ) : (
            rebanadas.map((reb) => {
              const estilo = ESTILO_CATEGORIA[reb.item.id];
              const seleccionada = categoriaActiva === reb.item.id;
              const enHover = hoverId === reb.item.id;
              const esNegativo = reb.item.id === "negativos";
              const desplazamiento = reb.esUnica
                ? 0
                : seleccionada || enHover
                  ? 10
                  : esNegativo
                    ? 6
                    : 0;
              const rad = ((reb.midAngle - 90) * Math.PI) / 180;
              const dx = Math.cos(rad) * desplazamiento;
              const dy = Math.sin(rad) * desplazamiento;
              const mostrarPct = reb.endAngle - reb.startAngle >= 22;

              return (
                <g
                  key={reb.item.id}
                  transform={`translate(${dx.toFixed(2)}, ${dy.toFixed(2)})`}
                  className="transition-transform duration-200 ease-out cursor-pointer"
                  onMouseEnter={() => setHoverId(reb.item.id)}
                  onMouseLeave={() => setHoverId(null)}
                  onClick={() => onSeleccionar(reb.item.id)}
                >
                  <path
                    d={reb.path}
                    fill={estilo.color}
                    stroke="#ffffff"
                    strokeWidth={seleccionada ? 2.8 : 2}
                    opacity={hoverId && !enHover ? 0.78 : 1}
                  />
                  {mostrarPct && (
                    <text
                      x={reb.labelX}
                      y={reb.labelY}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize="11"
                      fontWeight="700"
                      fill={reb.item.id === "stock_estancado" ? "#18181b" : "#ffffff"}
                      className="pointer-events-none"
                    >
                      {reb.item.porcentaje.toFixed(1)}%
                    </text>
                  )}
                </g>
              );
            })
          )}

          {/* Texto central */}
          <circle cx={cx} cy={cy} r={rInt - 3} fill="#ffffff" />
          {focoItem ? (
            <>
              <text
                x={cx}
                y={cy - 10}
                textAnchor="middle"
                fontSize="22"
                fontWeight="800"
                fill="#111111"
              >
                {focoItem.articulos}
              </text>
              <text
                x={cx}
                y={cy + 8}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill={ESTILO_CATEGORIA[focoItem.id].borde}
              >
                {focoItem.porcentaje.toFixed(1)}%
              </text>
              <text
                x={cx}
                y={cy + 22}
                textAnchor="middle"
                fontSize="9"
                fontWeight="600"
                fill="#71717a"
              >
                {ESTILO_CATEGORIA[focoItem.id].textoCorto}
              </text>
            </>
          ) : (
            <text
              x={cx}
              y={cy + 4}
              textAnchor="middle"
              fontSize="12"
              fill="#71717a"
            >
              {totalArticulos} art.
            </text>
          )}
        </svg>
      </div>

      {/* Leyenda interactiva */}
      <div className="flex-1 w-full min-w-0 space-y-2">
        <p className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wide">
          Haz clic en una categoría para explorar sus artículos
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-1 gap-2">
          {distribucion.map((d) => {
            const estilo = ESTILO_CATEGORIA[d.id];
            const activo = categoriaActiva === d.id;
            return (
              <button
                key={d.id}
                type="button"
                onMouseEnter={() => setHoverId(d.id)}
                onMouseLeave={() => setHoverId(null)}
                onClick={() => onSeleccionar(d.id)}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition flex items-center justify-between gap-3 cursor-pointer ${
                  activo
                    ? "border-zinc-900 bg-zinc-50 shadow-xs"
                    : "border-zinc-200/80 bg-white hover:bg-zinc-50"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-3.5 h-3.5 rounded-full shrink-0 border border-black/10"
                    style={{ backgroundColor: estilo.color }}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-xs font-bold text-zinc-900">
                        {d.categoria}
                      </p>
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${estilo.badge}`}
                      >
                        {d.prioridad}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-500 mt-0.5">{d.accion}</p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <p className="text-sm font-extrabold text-zinc-900 tabular-nums leading-tight">
                    {d.articulos}
                  </p>
                  <p className="text-[11px] font-semibold text-zinc-500 tabular-nums">
                    {d.porcentaje.toFixed(1)}%
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="pt-1 flex items-center justify-between text-[11px] text-zinc-500 px-1">
          <span>Total catálogo evaluado</span>
          <span className="font-bold text-zinc-800">
            {totalArticulos} artículos (100%)
          </span>
        </div>
      </div>
    </div>
  );
}
