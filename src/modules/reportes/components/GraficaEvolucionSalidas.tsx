"use client";

import { useState } from "react";
import type { SerieTiempoItem } from "../types";

export type AgrupacionSerie = "dia" | "semana" | "mes";

interface GraficaEvolucionSalidasProps {
  serieDiaria: SerieTiempoItem[];
  serieSemanal: SerieTiempoItem[];
  serieMensual: SerieTiempoItem[];
}

export function GraficaEvolucionSalidas({
  serieDiaria,
  serieSemanal,
  serieMensual,
}: GraficaEvolucionSalidasProps) {
  const [agrupacion, setAgrupacion] = useState<AgrupacionSerie>("semana");
  const [indiceHover, setIndiceHover] = useState<number | null>(null);

  const serie =
    agrupacion === "dia"
      ? serieDiaria
      : agrupacion === "semana"
        ? serieSemanal
        : serieMensual;

  const width = 680;
  const height = 225;
  const padL = 44;
  const padR = 20;
  const padT = 18;
  const padB = 38;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxValor = Math.max(10, ...serie.map((s) => s.salidas));
  const techo = Math.ceil(maxValor / 10) * 10;

  const puntos = serie.map((item, i) => {
    const x =
      serie.length <= 1
        ? padL + plotW / 2
        : padL + (i / (serie.length - 1)) * plotW;
    const y = padT + plotH - (item.salidas / techo) * plotH;
    return { x, y, item };
  });

  const lineaPath = puntos
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");

  const areaPath =
    puntos.length > 0
      ? `${lineaPath} L ${puntos[puntos.length - 1].x.toFixed(1)} ${(
          padT + plotH
        ).toFixed(1)} L ${puntos[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : "";

  const ticksY = [0, 0.25, 0.5, 0.75, 1].map((frac) => ({
    valor: Math.round(techo * frac),
    y: padT + plotH - plotH * frac,
  }));

  const pasoX = Math.max(1, Math.ceil(serie.length / 7));
  const puntoActivo =
    indiceHover !== null && puntos[indiceHover] ? puntos[indiceHover] : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-zinc-900">
            Evolución de Salidas por Ventas
          </h2>
          <p className="text-xs text-zinc-500">
            Unidades despachadas en el intervalo seleccionado
          </p>
        </div>

        <div className="inline-flex items-center rounded-xl bg-zinc-100 p-0.5 text-xs">
          {(
            [
              { id: "dia", label: "Por Día" },
              { id: "semana", label: "Por Semana" },
              { id: "mes", label: "Por Mes" },
            ] as const
          ).map((op) => (
            <button
              key={op.id}
              type="button"
              onClick={() => {
                setAgrupacion(op.id);
                setIndiceHover(null);
              }}
              className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer ${
                agrupacion === op.id
                  ? "bg-white text-zinc-900 shadow-xs"
                  : "text-zinc-500 hover:text-zinc-800"
              }`}
            >
              {op.label}
            </button>
          ))}
        </div>
      </div>

      {/* Barra de lectura interactiva */}
      <div className="min-h-[28px] flex flex-wrap items-center gap-3 text-xs px-3 py-1.5 rounded-xl bg-zinc-50 border border-zinc-200/70">
        {puntoActivo ? (
          <>
            <span className="font-bold text-zinc-900">
              {puntoActivo.item.etiqueta}
            </span>
            <span className="text-[#E00010] font-bold">
              Salidas: {puntoActivo.item.salidas.toLocaleString("es-VE")} u.
            </span>
            <span className="text-emerald-700 font-semibold">
              Entradas: {puntoActivo.item.entradas.toLocaleString("es-VE")} u.
            </span>
            <span className="text-zinc-500">
              {puntoActivo.item.movimientos} mov.
            </span>
          </>
        ) : (
          <span className="text-zinc-500">
            Pasa el cursor o toca un punto de la curva para ver el detalle del período.
          </span>
        )}
      </div>

      {serie.length === 0 ? (
        <div className="h-44 flex items-center justify-center text-xs text-zinc-400 border border-dashed border-zinc-200 rounded-xl">
          No hay salidas registradas en este intervalo de tiempo.
        </div>
      ) : (
        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto min-w-[460px] select-none"
            role="img"
            aria-label="Gráfica de evolución de salidas"
            onMouseLeave={() => setIndiceHover(null)}
          >
            <defs>
              <linearGradient id="areaRojaGrafica" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#E00010" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#E00010" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Rejilla horizontal + eje Y */}
            {ticksY.map((t) => (
              <g key={t.valor}>
                <line
                  x1={padL}
                  y1={t.y}
                  x2={width - padR}
                  y2={t.y}
                  stroke="#e4e4e7"
                  strokeDasharray={t.valor === 0 ? undefined : "3 3"}
                  strokeWidth="1"
                />
                <text
                  x={padL - 8}
                  y={t.y + 3}
                  textAnchor="end"
                  fontSize="10"
                  fill="#71717a"
                >
                  {t.valor}
                </text>
              </g>
            ))}

            {/* Área y línea */}
            {puntos.length > 1 && (
              <path d={areaPath} fill="url(#areaRojaGrafica)" />
            )}
            {puntos.length > 1 && (
              <path
                d={lineaPath}
                fill="none"
                stroke="#E00010"
                strokeWidth="2.6"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}

            {/* Línea guía vertical en hover */}
            {puntoActivo && (
              <line
                x1={puntoActivo.x}
                y1={padT}
                x2={puntoActivo.x}
                y2={padT + plotH}
                stroke="#E00010"
                strokeOpacity="0.35"
                strokeDasharray="4 3"
                strokeWidth="1.2"
              />
            )}

            {/* Puntos + etiquetas X */}
            {puntos.map((p, idx) => {
              const activo = indiceHover === idx;
              const mostrarLabel =
                idx === 0 || idx === puntos.length - 1 || idx % pasoX === 0;

              return (
                <g key={p.item.clave}>
                  {mostrarLabel && (
                    <text
                      x={p.x}
                      y={height - 12}
                      textAnchor="middle"
                      fontSize="9.5"
                      fill="#71717a"
                    >
                      {p.item.etiqueta}
                    </text>
                  )}

                  {/* Zona táctil invisible amplia */}
                  <rect
                    x={p.x - Math.max(10, plotW / Math.max(serie.length * 2, 1))}
                    y={padT}
                    width={Math.max(20, plotW / Math.max(serie.length, 1))}
                    height={plotH}
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => setIndiceHover(idx)}
                    onClick={() => setIndiceHover(idx)}
                  />

                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={activo ? 6 : 3.8}
                    fill={activo ? "#ffffff" : "#E00010"}
                    stroke="#E00010"
                    strokeWidth={activo ? 3 : 1.5}
                    className="transition-all duration-150 pointer-events-none"
                  />
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
}
