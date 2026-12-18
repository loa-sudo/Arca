"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  HelpCircle,
  ShieldCheck,
  Award,
  Sparkles,
  Search,
  MessageSquareQuote,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Lock,
  Phone,
  MapPin,
  Globe,
  Code2,
  Building2,
} from "lucide-react";
import { EMPRESA } from "@/lib/empresa";
import type { RolUsuario } from "@/lib/permisos";
import {
  GUIAS_ABC,
  PILARES_SEGURIDAD,
  PREGUNTAS_FRECUENTES,
} from "../contenido-ayuda";
import { EscenaCapturaUI } from "./EscenaCapturaUI";

interface AyudaViewProps {
  rolUsuario: RolUsuario;
  nombreUsuario: string;
}

type PestanaAyuda = "abc" | "faq" | "seguridad" | "creditos";

export function AyudaView({ rolUsuario, nombreUsuario }: AyudaViewProps) {
  const [pestana, setPestana] = useState<PestanaAyuda>("abc");
  const [filtroRolAbc, setFiltroRolAbc] = useState<"todos" | RolUsuario>("todos");

  // FAQ state
  const [busquedaFaq, setBusquedaFaq] = useState("");
  const [catFaq, setCatFaq] = useState("todas");
  const [faqAbiertas, setFaqAbiertas] = useState<Set<string>>(
    () => new Set(["faq-1", "faq-2"])
  );

  const guiasFiltradas = useMemo(() => {
    if (filtroRolAbc === "todos") return GUIAS_ABC;
    return GUIAS_ABC.filter((g) => g.roles.includes(filtroRolAbc));
  }, [filtroRolAbc]);

  const categoriasFaq = useMemo(() => {
    const s = new Set<string>();
    for (const f of PREGUNTAS_FRECUENTES) s.add(f.categoria);
    return Array.from(s);
  }, []);

  const faqsFiltradas = useMemo(() => {
    const q = busquedaFaq.trim().toLowerCase();
    return PREGUNTAS_FRECUENTES.filter((f) => {
      if (catFaq !== "todas" && f.categoria !== catFaq) return false;
      if (!q) return true;
      return (
        f.pregunta.toLowerCase().includes(q) ||
        f.respuesta.toLowerCase().includes(q) ||
        f.categoria.toLowerCase().includes(q)
      );
    });
  }, [busquedaFaq, catFaq]);

  function toggleFaq(id: string) {
    setFaqAbiertas((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function lanzarTutorialInteractivo() {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("abrir-tutorial-guiado"));
    }
  }

  return (
    <div className="space-y-5">
      {/* Cabecera */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg sm:text-xl font-extrabold text-zinc-900 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#E00010]" />
            <span>Centro de Ayuda y Guía ABC — {EMPRESA.nombre}</span>
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Hola <strong>{nombreUsuario}</strong>: aquí tienes el manual visual
            paso a paso, preguntas frecuentes, explicación simple de seguridad y
            contacto de soporte.
          </p>
        </div>

        <button
          type="button"
          onClick={lanzarTutorialInteractivo}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#E00010] hover:bg-[#B8000D] text-white text-xs font-bold shadow-xs transition cursor-pointer shrink-0 self-start"
        >
          <Sparkles className="w-4 h-4" />
          <span>Iniciar recorrido guiado para mi rol</span>
        </button>
      </div>

      {/* Pestañas principales */}
      <div className="flex flex-wrap gap-1.5 bg-white border border-zinc-200 rounded-2xl p-1.5">
        {(
          [
            {
              id: "abc",
              label: "1 · Tutorial ABC Paso a Paso",
              Icono: BookOpen,
            },
            {
              id: "faq",
              label: "2 · Preguntas Frecuentes",
              Icono: HelpCircle,
            },
            {
              id: "seguridad",
              label: "3 · Seguridad de tus Datos",
              Icono: ShieldCheck,
            },
            {
              id: "creditos",
              label: "4 · Créditos y Contacto",
              Icono: Award,
            },
          ] as const
        ).map((tab) => {
          const Icono = tab.Icono;
          const activo = pestana === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPestana(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                activo
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-600 hover:bg-zinc-100"
              }`}
            >
              <Icono className={`w-4 h-4 ${activo ? "text-[#E00010]" : ""}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* PESTAÑA 1: ABC PASO A PASO */}
      {pestana === "abc" && (
        <div className="space-y-4">
          <div className="bg-white border border-zinc-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-zinc-600">
              Filtra las guías según lo que hace cada perfil en el sistema:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["todos", "Todas (A → H)"],
                  ["consulta", "Consulta / Ventas"],
                  ["almacenista", "Almacenista"],
                  ["admin", "Administrador"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFiltroRolAbc(id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    filtroRolAbc === id
                      ? "bg-[#E00010] text-white border-[#E00010]"
                      : "bg-zinc-50 text-zinc-700 border-zinc-200 hover:border-zinc-400"
                  }`}
                >
                  {label}
                  {id === rolUsuario ? " (Tu rol)" : ""}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {guiasFiltradas.map((g) => (
              <div
                key={g.letra}
                className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3.5 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-xl bg-[#E00010] text-white font-extrabold text-sm flex items-center justify-center shrink-0">
                        {g.letra}
                      </span>
                      <div className="min-w-0">
                        <h2 className="text-sm font-extrabold text-zinc-900">
                          {g.titulo}
                        </h2>
                        <p className="text-xs text-zinc-500 mt-0.5">
                          {g.resumen}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Diálogo amigable */}
                  <div className="p-3 rounded-xl bg-red-50/60 border border-red-200/70 flex items-start gap-2 text-xs text-zinc-800">
                    <MessageSquareQuote className="w-4 h-4 text-[#E00010] shrink-0 mt-0.5" />
                    <p className="leading-relaxed">{g.dialogoGuia}</p>
                  </div>

                  {/* Vista previa tipo captura */}
                  <EscenaCapturaUI escena={g.escena} />

                  {/* Pasos 1-2-3 */}
                  <div className="space-y-2 pt-1">
                    {g.pasos.map((p, idx) => (
                      <div key={idx} className="flex items-start gap-2.5 text-xs">
                        <span className="w-5 h-5 rounded-full bg-zinc-900 text-white text-[10px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                          {idx + 1}
                        </span>
                        <div>
                          <p className="font-bold text-zinc-900">{p.titulo}</p>
                          <p className="text-[11px] text-zinc-600 mt-0.5 leading-relaxed">
                            {p.detalle}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-zinc-100 flex items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1">
                    {g.roles.map((r) => (
                      <span
                        key={r}
                        className="px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 text-[10px] font-semibold uppercase"
                      >
                        {r}
                      </span>
                    ))}
                  </div>
                  <Link
                    href={g.ruta}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#E00010] hover:underline shrink-0"
                  >
                    <span>Abrir módulo</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PESTAÑA 2: PREGUNTAS FRECUENTES */}
      {pestana === "faq" && (
        <div className="space-y-3">
          <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={busquedaFaq}
                  onChange={(e) => setBusquedaFaq(e.target.value)}
                  placeholder="Busca una duda (ej. Nota de entrega, offline, IVA, respaldo, QR…)"
                  className="w-full pl-9 pr-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                />
              </div>
              <select
                value={catFaq}
                onChange={(e) => setCatFaq(e.target.value)}
                className="px-3 py-2 text-xs font-semibold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010]"
              >
                <option value="todas">Todas las categorías</option>
                {categoriasFaq.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            {faqsFiltradas.length === 0 ? (
              <div className="bg-white border border-zinc-200 rounded-2xl p-8 text-center text-xs text-zinc-500">
                No hay preguntas que coincidan con &quot;{busquedaFaq}&quot;.
              </div>
            ) : (
              faqsFiltradas.map((f) => {
                const abierta = faqAbiertas.has(f.id);
                return (
                  <div
                    key={f.id}
                    className="bg-white border border-zinc-200 rounded-2xl overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => toggleFaq(f.id)}
                      className="w-full p-4 text-left flex items-center justify-between gap-3 hover:bg-zinc-50/70 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <span className="inline-block px-2 py-0.5 rounded-md bg-zinc-100 text-[10px] font-bold text-zinc-600 mb-1">
                          {f.categoria}
                        </span>
                        <p className="text-xs sm:text-sm font-bold text-zinc-900">
                          {f.pregunta}
                        </p>
                      </div>
                      {abierta ? (
                        <ChevronUp className="w-4 h-4 text-zinc-400 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
                      )}
                    </button>
                    {abierta && (
                      <div className="px-4 pb-4 pt-1 border-t border-zinc-100 text-xs text-zinc-700 leading-relaxed bg-zinc-50/40">
                        {f.respuesta}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* PESTAÑA 3: INFORME SIMPLIFICADO DE SEGURIDAD */}
      {pestana === "seguridad" && (
        <div className="space-y-4">
          <div className="p-5 rounded-2xl bg-zinc-900 text-white border border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-extrabold uppercase tracking-wide text-[#E00010] flex items-center gap-1.5">
                <Lock className="w-4 h-4" />
                <span>Informe Simplificado de Seguridad</span>
              </p>
              <h2 className="text-base sm:text-lg font-extrabold">
                Cómo protegemos el inventario, tus precios y el historial de {EMPRESA.nombre}
              </h2>
              <p className="text-xs text-zinc-300 max-w-2xl leading-relaxed">
                Este sistema no solo valida lo que ves en pantalla: cada regla se
                aplica directamente en la base de datos para impedir accesos no
                autorizados, borrados accidentales o alteraciones de bitácora.
              </p>
            </div>
            {rolUsuario === "admin" && (
              <Link
                href="/auditoria"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#E00010] hover:bg-[#B8000D] text-white text-xs font-bold shrink-0 self-start"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Ir a Auditoría Inalterable</span>
              </Link>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {PILARES_SEGURIDAD.map((p) => (
              <div
                key={p.titulo}
                className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-zinc-900">
                    {p.titulo}
                  </h3>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold shrink-0">
                    {p.nivel}
                  </span>
                </div>
                <p className="text-xs text-zinc-700 leading-relaxed">
                  {p.descripcionSimple}
                </p>
                <div className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-200/80 text-[11px] text-zinc-600">
                  <strong className="text-zinc-800">En la práctica:</strong>{" "}
                  {p.ejemploPractico}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PESTAÑA 4: CRÉDITOS Y CONTACTO */}
      {pestana === "creditos" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Autoría y Desarrollo */}
          <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 rounded-2xl bg-[#E00010] text-white flex items-center justify-center shrink-0">
                <Code2 className="w-6 h-6" />
              </span>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#E00010]">
                  Créditos del Sistema
                </p>
                <h2 className="text-base font-extrabold text-zinc-900">
                  {EMPRESA.autorNombre}
                </h2>
                <p className="text-xs text-zinc-500">{EMPRESA.autorRol}</p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 space-y-1.5 text-xs text-zinc-700">
              <p>
                <strong>Plataforma:</strong> {EMPRESA.nombre} · Gestión de Inventario,
                Despachos, Presupuestos y Auditoría
              </p>
              <p>
                <strong>Versión instalada:</strong> v{EMPRESA.versionSistema} (Web
                + PWA Offline + Android APK)
              </p>
              <p>
                <strong>Arquitectura:</strong> Next.js App Router + TypeScript +
                Tailwind CSS + Supabase PostgreSQL (RLS)
              </p>
              {EMPRESA.autorContacto && (
                <p>
                  <strong>Canal:</strong> {EMPRESA.autorContacto}
                </p>
              )}
            </div>
          </div>

          {/* Datos de contacto y sedes de la empresa */}
          <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 rounded-2xl bg-zinc-900 text-white flex items-center justify-center shrink-0">
                <Building2 className="w-6 h-6" />
              </span>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-zinc-500">
                  Empresa Operadora y Soporte Interno
                </p>
                <h2 className="text-base font-extrabold text-zinc-900">
                  {EMPRESA.nombreLegal}
                </h2>
                <p className="text-xs text-zinc-500">RIF: {EMPRESA.rif}</p>
              </div>
            </div>

            <div className="space-y-2.5 text-xs text-zinc-700">
              <div className="flex items-start gap-2.5">
                <Phone className="w-4 h-4 text-[#E00010] shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-zinc-900">Teléfonos de contacto</p>
                  <p>
                    {EMPRESA.telefono}
                    {EMPRESA.telefonoSecundario
                      ? ` · ${EMPRESA.telefonoSecundario}`
                      : ""}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#E00010] shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-zinc-900">Sedes configuradas</p>
                  <p>{EMPRESA.direccion}</p>
                  {EMPRESA.direccionSecundaria && (
                    <p className="mt-0.5">{EMPRESA.direccionSecundaria}</p>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Globe className="w-4 h-4 text-[#E00010] shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-zinc-900">Sitio web</p>
                  <p className="break-all text-zinc-600">{EMPRESA.webUrl}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
