"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ShieldCheck,
  Users,
  Clock,
  CheckCircle2,
  XCircle,
  Lock,
  AlertTriangle,
  Loader2,
  RotateCcw,
  SlidersHorizontal,
  Eye,
  EyeOff,
  Warehouse,
  Building2,
  Plus,
} from "lucide-react";
import {
  MATRIZ_CAPACIDADES_BD,
  MODULOS_DEFAULT_POR_ROL,
  MODULOS_SISTEMA,
  modulosEfectivos,
  type ModuloId,
  type RolUsuario,
} from "@/lib/permisos";
import {
  OPCIONES_SEDE_USUARIO,
  agruparAlmacenesPorSede,
  type CodigoSede,
  type SedeAsignada,
} from "@/lib/sedes";
import { actualizarUsuarioAction, guardarAlmacenAction } from "../actions";
import type { AlmacenAdminRow, UsuarioPerfilRow } from "../types";

interface UsuariosViewProps {
  usuariosIniciales: UsuarioPerfilRow[];
  almacenesIniciales: AlmacenAdminRow[];
  usuarioActualId: string;
}

const ETIQUETA_ROL: Record<RolUsuario, { nombre: string; badge: string }> = {
  admin: {
    nombre: "Administrador",
    badge: "bg-red-50 text-[#E00010] border-red-200",
  },
  almacenista: {
    nombre: "Almacenista",
    badge: "bg-blue-50 text-blue-700 border-blue-200",
  },
  consulta: {
    nombre: "Consulta / Ventas",
    badge: "bg-zinc-100 text-zinc-700 border-zinc-200",
  },
};

export function UsuariosView({
  usuariosIniciales,
  almacenesIniciales,
  usuarioActualId,
}: UsuariosViewProps) {
  const router = useRouter();
  const [pestana, setPestana] = useState<"usuarios" | "sedes" | "matriz">(
    "usuarios"
  );
  const [usuarios, setUsuarios] =
    useState<UsuarioPerfilRow[]>(usuariosIniciales);
  const [almacenes, setAlmacenes] =
    useState<AlmacenAdminRow[]>(almacenesIniciales);
  const [expandidoId, setExpandidoId] = useState<string | null>(null);
  const [guardandoId, setGuardandoId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  // Estado formulario de Almacenes / Sedes
  const [editAlmId, setEditAlmId] = useState<string | undefined>(undefined);
  const [almCodigo, setAlmCodigo] = useState("");
  const [almNombre, setAlmNombre] = useState("");
  const [almSede, setAlmSede] = useState<CodigoSede>("S02");
  const [almActivo, setAlmActivo] = useState(true);
  const [guardandoAlm, setGuardandoAlm] = useState(false);

  const conteos = useMemo(() => {
    const pendientes = usuarios.filter((u) => !u.activo).length;
    const activos = usuarios.filter((u) => u.activo).length;
    const admins = usuarios.filter((u) => u.activo && u.rol === "admin").length;
    return { total: usuarios.length, pendientes, activos, admins };
  }, [usuarios]);

  // Ordenar: pendientes primero, luego admins, luego resto por nombre
  const usuariosOrdenados = useMemo(() => {
    return [...usuarios].sort((a, b) => {
      if (a.activo !== b.activo) return a.activo ? 1 : -1;
      if (a.rol === "admin" && b.rol !== "admin") return -1;
      if (b.rol === "admin" && a.rol !== "admin") return 1;
      return a.nombre.localeCompare(b.nombre);
    });
  }, [usuarios]);

  async function guardarCambios(
    u: UsuarioPerfilRow,
    patch: {
      rol?: RolUsuario;
      sede_asignada?: SedeAsignada;
      activo?: boolean;
      modulos_permitidos?: string[] | null;
    },
    mensajeExito: string
  ) {
    setErrorMsg(null);
    setOkMsg(null);
    setGuardandoId(u.id);

    const nuevoRol = patch.rol ?? u.rol;
    const nuevaSede: SedeAsignada =
      nuevoRol === "admin" ? "TODAS" : (patch.sede_asignada ?? u.sede_asignada ?? "TODAS");
    const nuevoActivo = patch.activo ?? u.activo;
    const nuevosModulos =
      patch.modulos_permitidos !== undefined
        ? patch.modulos_permitidos
        : u.modulos_permitidos;

    try {
      const res = await actualizarUsuarioAction({
        usuario_id: u.id,
        rol: nuevoRol,
        sede_asignada: nuevaSede,
        activo: nuevoActivo,
        modulos_permitidos: nuevoRol === "admin" ? null : nuevosModulos,
      });

      if (res.error) {
        setErrorMsg(res.error);
        return;
      }

      setUsuarios((prev) =>
        prev.map((x) =>
          x.id === u.id
            ? {
                ...x,
                rol: nuevoRol,
                sede_asignada: nuevaSede,
                activo: nuevoActivo,
                modulos_permitidos: nuevoRol === "admin" ? null : nuevosModulos,
              }
            : x
        )
      );
      setOkMsg(mensajeExito);
      router.refresh();
    } finally {
      setGuardandoId(null);
    }
  }

  function limpiarFormAlmacen() {
    setEditAlmId(undefined);
    setAlmCodigo("");
    setAlmNombre("");
    setAlmSede("S02");
    setAlmActivo(true);
  }

  function cargarAlmacenEditar(a: AlmacenAdminRow) {
    setEditAlmId(a.id);
    setAlmCodigo(a.codigo);
    setAlmNombre(a.nombre);
    setAlmSede(a.sede);
    setAlmActivo(a.activo);
  }

  async function submitAlmacen(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setOkMsg(null);
    setGuardandoAlm(true);
    try {
      const res = await guardarAlmacenAction({
        id: editAlmId,
        codigo: almCodigo,
        nombre: almNombre,
        sede: almSede,
        activo: almActivo,
      });
      if (res.error || !res.almacen) {
        setErrorMsg(res.error || "No se pudo guardar el almacén.");
        return;
      }
      const saved = res.almacen;
      setAlmacenes((prev) => {
        const existe = prev.some((x) => x.id === saved.id);
        const next = existe
          ? prev.map((x) => (x.id === saved.id ? saved : x))
          : [...prev, saved];
        return next.sort((a, b) => a.codigo.localeCompare(b.codigo));
      });
      setOkMsg(`Almacén ${saved.codigo} (${saved.sede}) guardado correctamente.`);
      limpiarFormAlmacen();
      router.refresh();
    } finally {
      setGuardandoAlm(false);
    }
  }

  function alternarModuloUsuario(u: UsuarioPerfilRow, modId: ModuloId) {
    if (u.rol === "admin" || modId === "inventario" || modId === "usuarios") {
      return;
    }
    const actuales = new Set(modulosEfectivos(u.rol, u.modulos_permitidos));
    if (actuales.has(modId)) {
      actuales.delete(modId);
    } else {
      actuales.add(modId);
    }
    const lista = [...actuales];
    void guardarCambios(
      u,
      { modulos_permitidos: lista },
      `Menús actualizados para ${u.nombre}.`
    );
  }

  return (
    <div className="space-y-4">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-[#E00010]" />
            Usuarios, Roles y Permisos
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 mt-0.5">
            Aprueba cuentas nuevas, asigna roles, controla a qué menús accede cada persona y audita permisos RLS.
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-white border border-zinc-200 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setPestana("usuarios")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition cursor-pointer ${
              pestana === "usuarios"
                ? "bg-zinc-900 text-white"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Usuarios ({conteos.total})</span>
            {conteos.pendientes > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#E00010] text-white">
                {conteos.pendientes}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setPestana("sedes")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition cursor-pointer ${
              pestana === "sedes"
                ? "bg-zinc-900 text-white"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            <Warehouse className="w-3.5 h-3.5" />
            <span>Sedes y Almacenes ({almacenes.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setPestana("matriz")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition cursor-pointer ${
              pestana === "matriz"
                ? "bg-zinc-900 text-white"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Matriz de Roles y Menús</span>
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-zinc-200 p-4">
          <p className="text-[11px] font-semibold text-zinc-500 uppercase">
            Total Usuarios
          </p>
          <p className="text-2xl font-extrabold text-zinc-900 mt-1">
            {conteos.total}
          </p>
        </div>
        <div
          className={`rounded-2xl border p-4 ${
            conteos.pendientes > 0
              ? "bg-amber-50 border-amber-300"
              : "bg-white border-zinc-200"
          }`}
        >
          <p className="text-[11px] font-semibold text-amber-800 uppercase flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            Pendientes / Bloqueados
          </p>
          <p className="text-2xl font-extrabold text-amber-700 mt-1">
            {conteos.pendientes}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-zinc-200 p-4">
          <p className="text-[11px] font-semibold text-emerald-700 uppercase">
            Cuentas Activas
          </p>
          <p className="text-2xl font-extrabold text-emerald-700 mt-1">
            {conteos.activos}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-zinc-200 p-4">
          <p className="text-[11px] font-semibold text-[#E00010] uppercase">
            Administradores
          </p>
          <p className="text-2xl font-extrabold text-[#E00010] mt-1">
            {conteos.admins}
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {okMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{okMsg}</span>
        </div>
      )}

      {/* PESTAÑA 1: GESTIÓN DE USUARIOS */}
      {pestana === "usuarios" && (
        <div className="space-y-3">
          {usuariosOrdenados.map((u) => {
            const esYo = u.id === usuarioActualId;
            const cargando = guardandoId === u.id;
            const efectivos = modulosEfectivos(u.rol, u.modulos_permitidos);
            const expandido = expandidoId === u.id;
            const metaRol = ETIQUETA_ROL[u.rol];

            return (
              <div
                key={u.id}
                className={`bg-white rounded-2xl border p-4 space-y-3 transition ${
                  !u.activo
                    ? "border-amber-300 bg-amber-50/30"
                    : "border-zinc-200"
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  {/* Datos del usuario */}
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-zinc-900">
                        {u.nombre}
                      </span>
                      {esYo && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-900 text-white">
                          Tú
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${metaRol.badge}`}
                      >
                        {metaRol.nombre}
                      </span>
                      {u.activo ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3" />
                          Activo
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                          <Clock className="w-3 h-3" />
                          Pendiente / Bloqueado
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-500">
                      {u.email || "Sin correo"} · Registrado el{" "}
                      {new Date(u.creado_en).toLocaleString("es-VE")}
                    </p>
                  </div>

                  {/* Controles rápidos */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      disabled={esYo || cargando}
                      value={u.rol}
                      onChange={(e) => {
                        const nuevoRol = e.target.value as RolUsuario;
                        void guardarCambios(
                          u,
                          { rol: nuevoRol, modulos_permitidos: null },
                          `Rol de ${u.nombre} cambiado a ${ETIQUETA_ROL[nuevoRol].nombre}.`
                        );
                      }}
                      className="rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold disabled:opacity-60 focus:outline-none focus:border-[#E00010]"
                    >
                      <option value="admin">Administrador</option>
                      <option value="almacenista">Almacenista</option>
                      <option value="consulta">Consulta / Ventas</option>
                    </select>

                    {u.rol !== "admin" && (
                      <select
                        disabled={cargando}
                        value={u.sede_asignada || "TODAS"}
                        title="Sede donde este usuario puede operar movimientos"
                        onChange={(e) => {
                          const nuevaSede = e.target.value as SedeAsignada;
                          void guardarCambios(
                            u,
                            { sede_asignada: nuevaSede },
                            `Sede operativa de ${u.nombre} cambiada a ${nuevaSede}.`
                          );
                        }}
                        className="rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold disabled:opacity-60 focus:outline-none focus:border-[#E00010]"
                      >
                        {OPCIONES_SEDE_USUARIO.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.etiqueta}
                          </option>
                        ))}
                      </select>
                    )}

                    {!esYo &&
                      (u.activo ? (
                        <button
                          type="button"
                          disabled={cargando}
                          onClick={() =>
                            guardarCambios(
                              u,
                              { activo: false },
                              `Acceso suspendido para ${u.nombre}.`
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 disabled:opacity-50 cursor-pointer"
                        >
                          {cargando ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5" />
                          )}
                          <span>Suspender</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={cargando}
                          onClick={() =>
                            guardarCambios(
                              u,
                              { activo: true },
                              `Acceso aprobado y activado para ${u.nombre}.`
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                        >
                          {cargando ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          <span>Aprobar acceso</span>
                        </button>
                      ))}

                    <button
                      type="button"
                      onClick={() =>
                        setExpandidoId(expandido ? null : u.id)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>Menús ({efectivos.length})</span>
                    </button>
                  </div>
                </div>

                {/* Resumen visual rápido de menús a los que tiene y no tiene acceso */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-zinc-100">
                  {MODULOS_SISTEMA.map((mod) => {
                    const tiene = efectivos.includes(mod.id);
                    const bloqueadoPorRol =
                      (mod.soloAdmin && u.rol !== "admin") ||
                      (mod.requiereOperar && u.rol === "consulta");

                    return (
                      <span
                        key={mod.id}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                          tiene
                            ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                            : bloqueadoPorRol
                              ? "bg-zinc-50 text-zinc-400 border-zinc-200 line-through"
                              : "bg-red-50/60 text-red-600 border-red-200 line-through"
                        }`}
                      >
                        {tiene ? (
                          <Eye className="w-3 h-3" />
                        ) : (
                          <EyeOff className="w-3 h-3" />
                        )}
                        {mod.nombre.split(" ")[0]}
                      </span>
                    );
                  })}
                </div>

                {/* Editor granular de menús (expandible) */}
                {expandido && (
                  <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold text-zinc-800">
                        Personalizar menús visibles para {u.nombre}
                      </p>
                      {u.rol !== "admin" && u.modulos_permitidos !== null && (
                        <button
                          type="button"
                          disabled={cargando}
                          onClick={() =>
                            guardarCambios(
                              u,
                              { modulos_permitidos: null },
                              `Menús restaurados al perfil por defecto de ${metaRol.nombre}.`
                            )
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#E00010] hover:underline cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Usar por defecto del rol</span>
                        </button>
                      )}
                    </div>

                    {u.rol === "admin" ? (
                      <p className="text-xs text-zinc-500">
                        Los <strong>Administradores</strong> tienen acceso permanente a todos los menús del sistema.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {MODULOS_SISTEMA.map((mod) => {
                          const tiene = efectivos.includes(mod.id);
                          const noEditable =
                            mod.id === "inventario" ||
                            mod.soloAdmin ||
                            (mod.requiereOperar && u.rol === "consulta");

                          return (
                            <button
                              key={mod.id}
                              type="button"
                              disabled={noEditable || cargando}
                              onClick={() => alternarModuloUsuario(u, mod.id)}
                              className={`text-left p-2.5 rounded-xl border transition flex items-start justify-between gap-2 ${
                                noEditable
                                  ? "bg-zinc-100/70 border-zinc-200 opacity-65 cursor-not-allowed"
                                  : tiene
                                    ? "bg-white border-emerald-300 hover:border-emerald-500 cursor-pointer"
                                    : "bg-white border-zinc-200 hover:border-zinc-400 cursor-pointer"
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-zinc-900">
                                  {mod.nombre}
                                </p>
                                <p className="text-[11px] text-zinc-500 leading-snug mt-0.5">
                                  {mod.id === "inventario"
                                    ? "Pantalla principal (siempre activa)"
                                    : mod.soloAdmin
                                      ? "Exclusivo de Administrador"
                                      : mod.requiereOperar &&
                                          u.rol === "consulta"
                                        ? "Requiere rol Almacenista o Admin"
                                        : mod.descripcion}
                                </p>
                              </div>
                              <span
                                className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  tiene
                                    ? "bg-emerald-600 text-white"
                                    : "bg-zinc-200 text-zinc-600"
                                }`}
                              >
                                {tiene ? "SÍ" : "NO"}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* PESTAÑA: SEDES Y ALMACENES (S01 / S02) */}
      {pestana === "sedes" && (() => {
        const agrupados = agruparAlmacenesPorSede(almacenes);
        const sedesBloques: {
          codigo: CodigoSede;
          titulo: string;
          subtitulo: string;
          lista: AlmacenAdminRow[];
        }[] = [
          {
            codigo: "S01",
            titulo: "Sede Principal (S01)",
            subtitulo: "Almacenes principales — Código base S01*",
            lista: agrupados.s01,
          },
          {
            codigo: "S02",
            titulo: "Sucursal 2 (S02)",
            subtitulo: "Sucursal secundaria — Código base S02*",
            lista: agrupados.s02,
          },
        ];

        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7 space-y-4">
              {sedesBloques.map((bloque) => (
                <div
                  key={bloque.codigo}
                  className="bg-white border border-zinc-200 rounded-2xl overflow-hidden"
                >
                  <div className="px-4 py-3 border-b border-zinc-200 bg-zinc-50 flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-bold text-zinc-900 flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-[#E00010]" />
                        <span>{bloque.titulo}</span>
                      </h2>
                      <p className="text-[11px] text-zinc-500">
                        {bloque.subtitulo}
                      </p>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-zinc-900 text-white text-[11px] font-bold">
                      {bloque.lista.length} almacén(es)
                    </span>
                  </div>

                  <div className="divide-y divide-zinc-100">
                    {bloque.lista.map((a) => (
                      <div
                        key={a.id}
                        className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-zinc-50"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-extrabold text-[#E00010]">
                              {a.codigo}
                            </span>
                            <span className="text-xs font-bold text-zinc-900 truncate">
                              {a.nombre}
                            </span>
                            {!a.activo && (
                              <span className="px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-500 text-[10px] font-semibold">
                                Inactivo
                              </span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => cargarAlmacenEditar(a)}
                          className="px-3 py-1 rounded-lg border border-zinc-200 hover:border-zinc-400 text-xs font-semibold text-zinc-700 cursor-pointer shrink-0"
                        >
                          Editar
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={submitAlmacen}
              className="lg:col-span-5 bg-white border border-zinc-200 rounded-2xl p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-zinc-800 uppercase tracking-wide flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5 text-[#E00010]" />
                  <span>
                    {editAlmId ? "Editar almacén" : "Nuevo almacén en sede"}
                  </span>
                </p>
                {editAlmId && (
                  <button
                    type="button"
                    onClick={limpiarFormAlmacen}
                    className="text-[11px] text-zinc-500 hover:text-zinc-900 cursor-pointer"
                  >
                    Cancelar
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                    Sede *
                  </label>
                  <select
                    value={almSede}
                    onChange={(e) => setAlmSede(e.target.value as CodigoSede)}
                    className="w-full px-3 py-2 text-xs font-semibold bg-zinc-50 border border-zinc-200 rounded-xl"
                  >
                    <option value="S02">S02 · Sucursal 2</option>
                    <option value="S01">S01 · Sede Principal</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                    Código de almacén * (ej. S011, S021, S022)
                  </label>
                  <input
                    type="text"
                    required
                    value={almCodigo}
                    onChange={(e) => setAlmCodigo(e.target.value.toUpperCase())}
                    placeholder="S022"
                    className="w-full px-3 py-2 text-xs font-mono uppercase bg-zinc-50 border border-zinc-200 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                    Nombre descriptivo *
                  </label>
                  <input
                    type="text"
                    required
                    value={almNombre}
                    onChange={(e) => setAlmNombre(e.target.value)}
                    placeholder="Almacén Principal (Sucursal 2)"
                    className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl"
                  />
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-zinc-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={almActivo}
                    onChange={(e) => setAlmActivo(e.target.checked)}
                    className="accent-[#E00010]"
                  />
                  <span>Almacén activo y visible en el sistema</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={guardandoAlm}
                className="w-full py-2.5 rounded-xl bg-[#E00010] hover:bg-[#B8000D] text-white text-xs font-bold cursor-pointer"
              >
                {guardandoAlm ? "Guardando…" : "Guardar almacén"}
              </button>
            </form>
          </div>
        );
      })()}

      {/* PESTAÑA 2: MATRIZ COMPLETA DE ROLES, MENÚS Y PERMISOS RLS */}
      {pestana === "matriz" && (
        <div className="space-y-4">
          {/* Tabla 1: Menús por defecto por Rol */}
          <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
            <div className="px-4 py-3.5 border-b border-zinc-200">
              <h2 className="text-sm font-bold text-zinc-900">
                1. Menús habilitados por defecto según Rol
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Puedes activar o desactivar menús individuales para cada usuario desde la pestaña &ldquo;Usuarios&rdquo;.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-zinc-900 text-white">
                    <th className="text-left px-4 py-2.5 font-semibold">
                      Menú / Módulo
                    </th>
                    <th className="text-center px-3 py-2.5 font-semibold">
                      Administrador
                    </th>
                    <th className="text-center px-3 py-2.5 font-semibold">
                      Almacenista
                    </th>
                    <th className="text-center px-3 py-2.5 font-semibold">
                      Consulta / Ventas
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {MODULOS_SISTEMA.map((mod) => (
                    <tr key={mod.id} className="hover:bg-zinc-50">
                      <td className="px-4 py-2.5">
                        <p className="font-bold text-zinc-900">{mod.nombre}</p>
                        <p className="text-[11px] text-zinc-500">
                          {mod.descripcion}
                        </p>
                      </td>
                      {(["admin", "almacenista", "consulta"] as const).map(
                        (rol) => {
                          const si = MODULOS_DEFAULT_POR_ROL[rol].includes(
                            mod.id
                          );
                          return (
                            <td key={rol} className="px-3 py-2.5 text-center">
                              {si ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[11px]">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Sí
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-400 border border-zinc-200 font-semibold text-[11px]">
                                  <XCircle className="w-3 h-3" />
                                  No
                                </span>
                              )}
                            </td>
                          );
                        }
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Tabla 2: Permisos de Base de Datos (PostgreSQL RLS) */}
          <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
            <div className="px-4 py-3.5 border-b border-zinc-200">
              <h2 className="text-sm font-bold text-zinc-900">
                2. Acciones y Permisos protegidos en Base de Datos (PostgreSQL RLS)
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Estas reglas se aplican directamente en el servidor de Supabase: incluso si alguien intenta llamar la API manualmente, la base de datos bloquea cualquier acción fuera de su rol.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-zinc-900 text-white">
                    <th className="text-left px-4 py-2.5 font-semibold">
                      Acción / Permiso
                    </th>
                    <th className="text-center px-3 py-2.5 font-semibold">
                      Administrador
                    </th>
                    <th className="text-center px-3 py-2.5 font-semibold">
                      Almacenista
                    </th>
                    <th className="text-center px-3 py-2.5 font-semibold">
                      Consulta / Ventas
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {MATRIZ_CAPACIDADES_BD.map((cap) => (
                    <tr key={cap.nombre} className="hover:bg-zinc-50">
                      <td className="px-4 py-2.5">
                        <p className="font-bold text-zinc-900">{cap.nombre}</p>
                        <p className="text-[11px] text-zinc-500">
                          {cap.detalle}
                        </p>
                      </td>
                      {(["admin", "almacenista", "consulta"] as const).map(
                        (rol) => (
                          <td key={rol} className="px-3 py-2.5 text-center">
                            {cap[rol] ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[11px]">
                                <CheckCircle2 className="w-3 h-3" />
                                Permitido
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 text-red-600 border border-red-200 font-semibold text-[11px]">
                                <Lock className="w-3 h-3" />
                                Bloqueado
                              </span>
                            )}
                          </td>
                        )
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
