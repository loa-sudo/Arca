"use client";

import { useMemo, useState } from "react";
import {
  ShieldCheck,
  Search,
  Lock,
  FileSpreadsheet,
  FileText,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  User,
  Calendar,
} from "lucide-react";
import {
  etiquetaAccion,
  etiquetaModulo,
  type EventoAuditoriaRow,
} from "../types";
import { exportarAuditoriaExcel, exportarAuditoriaPdf } from "../exportadores";

interface AuditoriaViewProps {
  eventosIniciales: EventoAuditoriaRow[];
}

function colorAccion(accion: string): string {
  switch (accion) {
    case "anular_movimiento":
    case "suspender_usuario":
    case "rechazar_solicitud":
    case "archivar_articulo":
      return "bg-red-50 text-red-700 border-red-200";
    case "cambiar_documento":
    case "cambiar_rol_usuario":
    case "editar_permisos_usuario":
      return "bg-indigo-50 text-indigo-700 border-indigo-200";
    case "aprobar_solicitud":
    case "aprobar_usuario":
    case "crear_articulo":
    case "reactivar_articulo":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "cambiar_precio_iva":
      return "bg-amber-50 text-amber-800 border-amber-200";
    default:
      return "bg-zinc-100 text-zinc-700 border-zinc-200";
  }
}

function renderValor(val: unknown): string {
  if (val === null || val === undefined || val === "") return "—";
  if (typeof val === "boolean") return val ? "Sí" : "No";
  if (Array.isArray(val)) {
    if (val.length === 0) return "[]";
    return val
      .map((item) =>
        typeof item === "object" && item !== null
          ? Object.entries(item as Record<string, unknown>)
              .map(([k, v]) => `${k}: ${String(v)}`)
              .join(", ")
          : String(item)
      )
      .join(" · ");
  }
  if (typeof val === "object") {
    return JSON.stringify(val);
  }
  return String(val);
}

export function AuditoriaView({ eventosIniciales }: AuditoriaViewProps) {
  const [busqueda, setBusqueda] = useState("");
  const [moduloFiltro, setModuloFiltro] = useState("todos");
  const [accionFiltro, setAccionFiltro] = useState("todas");
  const [usuarioFiltro, setUsuarioFiltro] = useState("todos");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [expandidos, setExpandidos] = useState<Set<string>>(new Set());

  const usuariosUnicos = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const e of eventosIniciales) {
      const clave = e.usuario_nombre || "Sistema";
      if (!mapa.has(clave)) mapa.set(clave, clave);
    }
    return Array.from(mapa.values()).sort((a, b) => a.localeCompare(b));
  }, [eventosIniciales]);

  const accionesUnicas = useMemo(() => {
    const set = new Set<string>();
    for (const e of eventosIniciales) set.add(e.accion);
    return Array.from(set).sort();
  }, [eventosIniciales]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return eventosIniciales.filter((e) => {
      if (moduloFiltro !== "todos" && e.modulo !== moduloFiltro) return false;
      if (accionFiltro !== "todas" && e.accion !== accionFiltro) return false;
      if (
        usuarioFiltro !== "todos" &&
        (e.usuario_nombre || "Sistema") !== usuarioFiltro
      ) {
        return false;
      }
      if (desde && e.fecha.slice(0, 10) < desde) return false;
      if (hasta && e.fecha.slice(0, 10) > hasta) return false;
      if (!q) return true;
      const texto = [
        e.usuario_nombre,
        e.usuario_rol,
        e.modulo,
        etiquetaModulo(e.modulo),
        e.accion,
        etiquetaAccion(e.accion),
        e.entidad_ref,
        e.resumen,
        e.motivo,
        e.datos_anteriores ? JSON.stringify(e.datos_anteriores) : "",
        e.datos_nuevos ? JSON.stringify(e.datos_nuevos) : "",
      ]
        .join(" ")
        .toLowerCase();
      return texto.includes(q);
    });
  }, [
    eventosIniciales,
    busqueda,
    moduloFiltro,
    accionFiltro,
    usuarioFiltro,
    desde,
    hasta,
  ]);

  const resumenKpis = useMemo(() => {
    let anulaciones = 0;
    let cambiosDoc = 0;
    let seguridadUsuarios = 0;
    for (const e of filtrados) {
      if (e.accion === "anular_movimiento") anulaciones++;
      if (e.accion === "cambiar_documento") cambiosDoc++;
      if (e.modulo === "usuarios") seguridadUsuarios++;
    }
    return {
      total: filtrados.length,
      anulaciones,
      cambiosDoc,
      seguridadUsuarios,
    };
  }, [filtrados]);

  function toggleExpandir(id: string) {
    setExpandidos((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function limpiarFiltros() {
    setBusqueda("");
    setModuloFiltro("todos");
    setAccionFiltro("todas");
    setUsuarioFiltro("todos");
    setDesde("");
    setHasta("");
  }

  const descripcionFiltros = [
    moduloFiltro !== "todos" ? `Módulo: ${etiquetaModulo(moduloFiltro)}` : "Todos los módulos",
    accionFiltro !== "todas" ? `Acción: ${etiquetaAccion(accionFiltro)}` : null,
    usuarioFiltro !== "todos" ? `Usuario: ${usuarioFiltro}` : null,
    desde ? `Desde: ${desde}` : null,
    hasta ? `Hasta: ${hasta}` : null,
    busqueda.trim() ? `Búsqueda: "${busqueda.trim()}"` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="space-y-4">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-extrabold text-zinc-900 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#E00010]" />
            <span>Bitácora de Auditoría Inalterable</span>
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Trazabilidad integral de solo lectura: quién ejecutó cada movimiento,
            conversión N/E→Factura, anulación, cambio de precio/IVA o permiso.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <button
            type="button"
            disabled={filtrados.length === 0}
            onClick={() => exportarAuditoriaExcel(filtrados)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-zinc-200 bg-white hover:border-emerald-600 hover:text-emerald-700 disabled:opacity-45 text-xs font-bold text-zinc-800 transition cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            <span>Exportar Excel</span>
          </button>
          <button
            type="button"
            disabled={filtrados.length === 0}
            onClick={() => exportarAuditoriaPdf(filtrados, descripcionFiltros)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E00010] hover:bg-[#B8000D] disabled:opacity-45 text-white text-xs font-bold transition cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            <span>Exportar PDF</span>
          </button>
        </div>
      </div>

      {/* Sello de inalterabilidad */}
      <div className="p-3.5 rounded-2xl bg-zinc-900 text-zinc-100 border border-zinc-800 flex items-start sm:items-center gap-3 text-xs">
        <span className="w-8 h-8 rounded-xl bg-[#E00010] text-white flex items-center justify-center shrink-0">
          <Lock className="w-4 h-4" />
        </span>
        <div>
          <p className="font-bold text-white">
            Registro blindado contra alteración y borrado (solo inserción en PostgreSQL)
          </p>
          <p className="text-[11px] text-zinc-400 mt-0.5">
            Los triggers de base de datos rechazan automáticamente cualquier intento de{" "}
            <code className="text-zinc-200">UPDATE</code> o{" "}
            <code className="text-zinc-200">DELETE</code>, incluso desde sesiones de
            Administrador. Solo los Administradores tienen permiso de lectura.
          </p>
        </div>
      </div>

      {/* KPIs rápidos */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-zinc-200 rounded-2xl p-3.5">
          <p className="text-[11px] font-semibold text-zinc-500">Eventos filtrados</p>
          <p className="text-xl font-extrabold text-zinc-900 mt-0.5 tabular-nums">
            {resumenKpis.total}
          </p>
        </div>
        <div className="bg-white border border-zinc-200 rounded-2xl p-3.5">
          <p className="text-[11px] font-semibold text-zinc-500">Cambios N/E → Factura</p>
          <p className="text-xl font-extrabold text-indigo-700 mt-0.5 tabular-nums">
            {resumenKpis.cambiosDoc}
          </p>
        </div>
        <div className="bg-white border border-zinc-200 rounded-2xl p-3.5">
          <p className="text-[11px] font-semibold text-zinc-500">Anulaciones contables</p>
          <p className="text-xl font-extrabold text-red-700 mt-0.5 tabular-nums">
            {resumenKpis.anulaciones}
          </p>
        </div>
        <div className="bg-white border border-zinc-200 rounded-2xl p-3.5">
          <p className="text-[11px] font-semibold text-zinc-500">Eventos de usuarios/roles</p>
          <p className="text-xl font-extrabold text-zinc-900 mt-0.5 tabular-nums">
            {resumenKpis.seguridadUsuarios}
          </p>
        </div>
      </div>

      {/* Filtros */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar usuario, correlativo, código, motivo…"
              className="w-full pl-9 pr-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
            />
          </div>

          <div className="md:col-span-2">
            <select
              value={moduloFiltro}
              onChange={(e) => setModuloFiltro(e.target.value)}
              className="w-full px-3 py-2 text-xs font-semibold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010]"
            >
              <option value="todos">Todos los módulos</option>
              <option value="movimientos">Movimientos</option>
              <option value="inventario">Inventario</option>
              <option value="presupuestos">Precios / IVA</option>
              <option value="solicitudes">Solicitudes</option>
              <option value="usuarios">Usuarios y Roles</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={accionFiltro}
              onChange={(e) => setAccionFiltro(e.target.value)}
              className="w-full px-3 py-2 text-xs font-semibold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010]"
            >
              <option value="todas">Todas las acciones</option>
              {accionesUnicas.map((acc) => (
                <option key={acc} value={acc}>
                  {etiquetaAccion(acc)}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={usuarioFiltro}
              onChange={(e) => setUsuarioFiltro(e.target.value)}
              className="w-full px-3 py-2 text-xs font-semibold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010]"
            >
              <option value="todos">Todos los usuarios</option>
              {usuariosUnicos.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex items-center gap-1.5">
            <button
              type="button"
              onClick={limpiarFiltros}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 bg-white hover:border-zinc-400 text-xs font-semibold text-zinc-700 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Limpiar</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-zinc-400" />
            <span className="text-[11px] font-semibold text-zinc-500">Desde:</span>
            <input
              type="date"
              value={desde}
              onChange={(e) => setDesde(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-zinc-50 border border-zinc-200 rounded-lg"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-zinc-500">Hasta:</span>
            <input
              type="date"
              value={hasta}
              onChange={(e) => setHasta(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-zinc-50 border border-zinc-200 rounded-lg"
            />
          </div>
        </div>
      </div>

      {/* Lista de eventos */}
      {filtrados.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center space-y-1">
          <ShieldCheck className="w-8 h-8 text-zinc-300 mx-auto" />
          <p className="text-xs font-bold text-zinc-700">
            No hay eventos de auditoría con los filtros actuales
          </p>
          <p className="text-[11px] text-zinc-500">
            Cada nueva acción (movimientos, conversiones N/E→Factura, anulaciones,
            ediciones de artículos, precios/IVA o roles) quedará registrada aquí automáticamente.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtrados.slice(0, 200).map((e) => {
            const abierto = expandidos.has(e.id);
            const tieneDiff = Boolean(e.datos_anteriores || e.datos_nuevos);
            return (
              <div
                key={e.id}
                className="bg-white border border-zinc-200 rounded-2xl overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => tieneDiff && toggleExpandir(e.id)}
                  className={`w-full p-3.5 text-left flex items-start sm:items-center justify-between gap-3 ${
                    tieneDiff ? "hover:bg-zinc-50/80 cursor-pointer" : "cursor-default"
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase ${colorAccion(
                          e.accion
                        )}`}
                      >
                        {etiquetaAccion(e.accion)}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-zinc-100 border border-zinc-200 text-[10px] font-semibold text-zinc-700">
                        {etiquetaModulo(e.modulo)}
                      </span>
                      {e.entidad_ref && (
                        <span className="font-mono text-xs font-bold text-zinc-900">
                          {e.entidad_ref}
                        </span>
                      )}
                      <span className="text-[11px] text-zinc-400">
                        {new Date(e.fecha).toLocaleString("es-VE", {
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                          second: "2-digit",
                        })}
                      </span>
                    </div>

                    <p className="text-xs font-medium text-zinc-800 break-words">
                      {e.resumen}
                    </p>

                    {e.motivo && (
                      <p className="text-[11px] text-zinc-600">
                        <strong className="text-zinc-800">Motivo:</strong> {e.motivo}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <p className="text-xs font-bold text-zinc-900 flex items-center justify-end gap-1">
                        <User className="w-3 h-3 text-zinc-400" />
                        <span>{e.usuario_nombre || "Sistema"}</span>
                      </p>
                      <p className="text-[10px] text-zinc-400 uppercase font-semibold">
                        {e.usuario_rol || "sistema"}
                      </p>
                    </div>
                    {tieneDiff &&
                      (abierto ? (
                        <ChevronUp className="w-4 h-4 text-zinc-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-zinc-400" />
                      ))}
                  </div>
                </button>

                {abierto && tieneDiff && (
                  <div className="border-t border-zinc-100 bg-zinc-50/80 px-4 py-3 grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                    <div className="p-3 rounded-xl bg-white border border-zinc-200 space-y-1">
                      <p className="text-[10px] font-extrabold uppercase tracking-wide text-zinc-500">
                        Estado Anterior
                      </p>
                      {e.datos_anteriores &&
                      Object.keys(e.datos_anteriores).length > 0 ? (
                        <dl className="space-y-1">
                          {Object.entries(e.datos_anteriores).map(([k, v]) => (
                            <div key={k} className="flex items-start justify-between gap-2">
                              <dt className="font-mono text-zinc-500 shrink-0">{k}:</dt>
                              <dd className="text-zinc-800 font-semibold text-right break-all">
                                {renderValor(v)}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      ) : (
                        <p className="text-zinc-400 italic">Sin estado previo (alta inicial)</p>
                      )}
                    </div>

                    <div className="p-3 rounded-xl bg-white border border-zinc-200 space-y-1">
                      <p className="text-[10px] font-extrabold uppercase tracking-wide text-emerald-700">
                        Estado Nuevo / Resultado
                      </p>
                      {e.datos_nuevos && Object.keys(e.datos_nuevos).length > 0 ? (
                        <dl className="space-y-1">
                          {Object.entries(e.datos_nuevos).map(([k, v]) => (
                            <div key={k} className="flex items-start justify-between gap-2">
                              <dt className="font-mono text-zinc-500 shrink-0">{k}:</dt>
                              <dd className="text-zinc-900 font-semibold text-right break-all">
                                {renderValor(v)}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      ) : (
                        <p className="text-zinc-400 italic">—</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
