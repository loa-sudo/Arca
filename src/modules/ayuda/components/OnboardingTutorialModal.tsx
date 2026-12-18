"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  X,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Sparkles,
  MessageSquareQuote,
  SkipForward,
} from "lucide-react";
import type { SesionUsuario } from "@/lib/auth";
import { EMPRESA } from "@/lib/empresa";
import { marcarTutorialUsuarioAction } from "@/modules/respaldos/actions";
import { PASOS_TUTORIAL_POR_ROL } from "../contenido-ayuda";
import { EscenaCapturaUI } from "./EscenaCapturaUI";

const SUB_NOOP = () => () => {};

const NOMBRE_ROL: Record<string, string> = {
  admin: "Administrador",
  almacenista: "Almacenista",
  consulta: "Consulta / Ventas",
};

interface OnboardingTutorialModalProps {
  sesion: Pick<
    SesionUsuario,
    "id" | "nombre" | "rol" | "sedeAsignada" | "tutorialCompletado"
  >;
}

export function OnboardingTutorialModal({ sesion }: OnboardingTutorialModalProps) {
  const montadoCliente = useSyncExternalStore(
    SUB_NOOP,
    () => true,
    () => false
  );

  const [cerradoEnSesion, setCerradoEnSesion] = useState(false);
  const [abiertoManual, setAbiertoManual] = useState(false);
  const [pasoIdx, setPasoIdx] = useState(0);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    const manejarAbrirManual = () => {
      setPasoIdx(0);
      setCerradoEnSesion(false);
      setAbiertoManual(true);
    };
    window.addEventListener("abrir-tutorial-guiado", manejarAbrirManual);
    return () => {
      window.removeEventListener("abrir-tutorial-guiado", manejarAbrirManual);
    };
  }, []);

  const claveLocal = `tutorial_visto_${sesion.id}`;
  const yaVistoEnNavegador = montadoCliente
    ? window.localStorage.getItem(claveLocal) === "1"
    : true;

  const autoAbierto =
    montadoCliente &&
    !sesion.tutorialCompletado &&
    !yaVistoEnNavegador &&
    !cerradoEnSesion;

  const abierto = abiertoManual || autoAbierto;

  const pasos = PASOS_TUTORIAL_POR_ROL[sesion.rol] ?? PASOS_TUTORIAL_POR_ROL.consulta;
  const indiceSeguro = Math.min(pasoIdx, Math.max(0, pasos.length - 1));
  const pasoActual = pasos[indiceSeguro];
  const esUltimo = indiceSeguro === pasos.length - 1;

  async function cerrarYGuardar() {
    setGuardando(true);
    try {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(claveLocal, "1");
      }
      setCerradoEnSesion(true);
      setAbiertoManual(false);
      await marcarTutorialUsuarioAction(true);
    } catch {
      setCerradoEnSesion(true);
      setAbiertoManual(false);
    } finally {
      setGuardando(false);
    }
  }

  if (!abierto || !pasoActual) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tutorial interactivo de bienvenida"
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <div className="bg-white border border-zinc-200 rounded-3xl max-w-2xl w-full shadow-2xl overflow-hidden my-auto">
        {/* Cabecera */}
        <div className="px-5 py-4 bg-zinc-900 text-white flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E00010] text-white text-[10px] font-extrabold uppercase tracking-wide">
                <Sparkles className="w-3 h-3" />
                Guía Inicial · {NOMBRE_ROL[sesion.rol] ?? sesion.rol}
              </span>
              <span className="text-[11px] text-zinc-400">
                Paso {indiceSeguro + 1} de {pasos.length}
              </span>
            </div>
            <h2 className="text-sm sm:text-base font-extrabold mt-1 truncate">
              {EMPRESA.nombre} — Hola, {sesion.nombre}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={guardando}
              onClick={() => void cerrarYGuardar()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span>Saltar tutorial</span>
            </button>
            <button
              type="button"
              aria-label="Cerrar tutorial"
              onClick={() => void cerrarYGuardar()}
              className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Barra de progreso */}
        <div className="h-1.5 bg-zinc-200 w-full">
          <div
            className="h-full bg-[#E00010] transition-all duration-300"
            style={{
              width: `${Math.round(((indiceSeguro + 1) / pasos.length) * 100)}%`,
            }}
          />
        </div>

        {/* Cuerpo */}
        <div className="p-5 space-y-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#E00010]">
              {pasoActual.subtitulo}
            </p>
            <h3 className="text-base sm:text-lg font-extrabold text-zinc-900 mt-0.5">
              {pasoActual.titulo}
            </h3>
          </div>

          {/* Globo de diálogo amigable */}
          <div className="p-3.5 rounded-2xl bg-red-50/70 border border-red-200/80 flex items-start gap-2.5 text-xs text-zinc-800">
            <MessageSquareQuote className="w-5 h-5 text-[#E00010] shrink-0 mt-0.5" />
            <p className="leading-relaxed font-medium">{pasoActual.dialogo}</p>
          </div>

          {/* Escena visual tipo captura */}
          <EscenaCapturaUI escena={pasoActual.escena} pasoActivo={indiceSeguro + 1} />

          {/* Puntos clave */}
          <ul className="space-y-1.5">
            {pasoActual.puntos.map((pt, i) => (
              <li
                key={i}
                className="flex items-start gap-2 text-xs text-zinc-700"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{pt}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Pie de controles */}
        <div className="px-5 py-3.5 bg-zinc-50 border-t border-zinc-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={indiceSeguro === 0}
              onClick={() => setPasoIdx((p) => Math.max(0, p - 1))}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-zinc-200 bg-white hover:border-zinc-400 disabled:opacity-40 text-xs font-semibold text-zinc-700 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Anterior</span>
            </button>

            <div className="hidden sm:flex items-center gap-1 px-1">
              {pasos.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Ir al paso ${i + 1}`}
                  onClick={() => setPasoIdx(i)}
                  className={`h-2 rounded-full transition cursor-pointer ${
                    i === indiceSeguro
                      ? "w-5 bg-[#E00010]"
                      : "w-2 bg-zinc-300 hover:bg-zinc-400"
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {pasoActual.rutaSugerida && (
              <Link
                href={pasoActual.rutaSugerida}
                onClick={() => void cerrarYGuardar()}
                className="px-3 py-2 rounded-xl border border-zinc-200 bg-white hover:border-[#E00010] hover:text-[#E00010] text-xs font-bold text-zinc-800 transition"
              >
                {pasoActual.textoBotonRuta ?? "Ir al módulo"}
              </Link>
            )}

            {!esUltimo ? (
              <button
                type="button"
                onClick={() =>
                  setPasoIdx((p) => Math.min(pasos.length - 1, p + 1))
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E00010] hover:bg-[#B8000D] text-white text-xs font-bold transition cursor-pointer"
              >
                <span>Siguiente</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={guardando}
                onClick={() => void cerrarYGuardar()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>¡Entendido, empezar a trabajar!</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
