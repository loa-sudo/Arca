"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import * as XLSX from "xlsx";
import {
  Search,
  Plus,
  Users,
  Phone,
  MapPin,
  Pencil,
  Archive,
  RotateCcw,
  Upload,
  X,
  Loader2,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import {
  actualizarClienteAction,
  cambiarEstadoClienteAction,
  crearClienteAction,
  importarClientesLoteAction,
} from "../actions";
import type { ClienteInput, ClienteRow } from "../types";

interface ClientesViewProps {
  clientesIniciales: ClienteRow[];
  puedeOperar: boolean;
}

const VACIO: ClienteInput = {
  rif_cedula: "",
  nombre: "",
  telefono: "",
  ciudad: "",
  direccion: "",
};

export function ClientesView({
  clientesIniciales,
  puedeOperar,
}: ClientesViewProps) {
  const router = useRouter();
  const [clientes, setClientes] = useState<ClienteRow[]>(clientesIniciales);
  const [busqueda, setBusqueda] = useState("");
  const [verArchivados, setVerArchivados] = useState(false);

  const [modalAbierto, setModalAbierto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [form, setForm] = useState<ClienteInput>(VACIO);
  const [guardando, setGuardando] = useState(false);
  const [importando, setImportando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return clientes.filter((c) => {
      if (verArchivados ? c.activo : !c.activo) return false;
      if (!q) return true;
      return (
        c.nombre.toLowerCase().includes(q) ||
        c.rif_cedula.toLowerCase().includes(q) ||
        c.telefono.toLowerCase().includes(q) ||
        c.ciudad.toLowerCase().includes(q)
      );
    });
  }, [clientes, busqueda, verArchivados]);

  function abrirNuevo() {
    setEditandoId(null);
    setForm(VACIO);
    setError(null);
    setModalAbierto(true);
  }

  function abrirEditar(c: ClienteRow) {
    setEditandoId(c.id);
    setForm({
      rif_cedula: c.rif_cedula,
      nombre: c.nombre,
      telefono: c.telefono,
      ciudad: c.ciudad,
      direccion: c.direccion,
    });
    setError(null);
    setModalAbierto(true);
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    setAviso(null);
    try {
      if (editandoId) {
        const res = await actualizarClienteAction(editandoId, form);
        if (res.error) {
          setError(res.error);
          return;
        }
        setClientes((prev) =>
          prev.map((c) =>
            c.id === editandoId
              ? {
                  ...c,
                  rif_cedula: form.rif_cedula.trim().toUpperCase(),
                  nombre: form.nombre.trim(),
                  telefono: form.telefono.trim(),
                  ciudad: form.ciudad.trim(),
                  direccion: form.direccion.trim(),
                }
              : c
          )
        );
        setAviso("Cliente actualizado correctamente.");
      } else {
        const res = await crearClienteAction(form);
        if (res.error || !res.cliente) {
          setError(res.error || "No se pudo crear el cliente.");
          return;
        }
        setClientes((prev) =>
          [res.cliente!, ...prev].sort((a, b) => a.nombre.localeCompare(b.nombre))
        );
        setAviso(`Cliente "${res.cliente.nombre}" agregado al catálogo.`);
      }
      setModalAbierto(false);
      router.refresh();
    } finally {
      setGuardando(false);
    }
  }

  async function alternarArchivo(c: ClienteRow) {
    setError(null);
    setAviso(null);
    const res = await cambiarEstadoClienteAction(c.id, !c.activo);
    if (res.error) {
      setError(res.error);
      return;
    }
    setClientes((prev) =>
      prev.map((x) => (x.id === c.id ? { ...x, activo: !c.activo } : x))
    );
    setAviso(
      c.activo
        ? `Cliente "${c.nombre}" archivado.`
        : `Cliente "${c.nombre}" restaurado.`
    );
    router.refresh();
  }

  async function importarExcelClientes(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (!archivo) return;

    setImportando(true);
    setError(null);
    setAviso(null);

    try {
      const buffer = await archivo.arrayBuffer();
      const libro = XLSX.read(buffer, { type: "array" });
      const hojaNombre =
        libro.SheetNames.find((n) =>
          /client|destinat|envios_etiquetas/i.test(n)
        ) ?? libro.SheetNames[0];
      const matriz = XLSX.utils.sheet_to_json<unknown[]>(
        libro.Sheets[hojaNombre],
        { header: 1, defval: "" }
      );

      let hdr = -1;
      let cNom = -1;
      let cRif = -1;
      let cTel = -1;
      let cCiu = -1;
      let cDir = -1;

      for (let i = 0; i < Math.min(15, matriz.length); i++) {
        const textos = (matriz[i] ?? []).map((v) =>
          String(v ?? "").trim().toLowerCase()
        );
        const iNom = textos.findIndex(
          (t) =>
            t.includes("nombre") ||
            t.includes("destinatario") ||
            t.includes("razon") ||
            t.includes("cliente")
        );
        if (iNom !== -1) {
          hdr = i;
          cNom = iNom;
          cRif = textos.findIndex((t) => t.includes("rif") || t.includes("ced"));
          cTel = textos.findIndex((t) => t.includes("tel") || t.includes("cel"));
          cCiu = textos.findIndex(
            (t) => t.includes("ciudad") || t.includes("estado")
          );
          cDir = textos.findIndex((t) => t.includes("direc"));
          break;
        }
      }

      if (hdr === -1 || cNom === -1) {
        setError(
          "No se encontró una columna de Nombre / Destinatario / Cliente en el archivo."
        );
        return;
      }

      const items: ClienteInput[] = [];
      for (let i = hdr + 1; i < matriz.length; i++) {
        const f = matriz[i] ?? [];
        const nombre = String(f[cNom] ?? "").trim();
        if (!nombre) continue;
        items.push({
          nombre,
          rif_cedula: cRif !== -1 ? String(f[cRif] ?? "").trim() : "",
          telefono: cTel !== -1 ? String(f[cTel] ?? "").trim() : "",
          ciudad: cCiu !== -1 ? String(f[cCiu] ?? "").trim() : "",
          direccion: cDir !== -1 ? String(f[cDir] ?? "").trim() : "",
        });
      }

      const res = await importarClientesLoteAction(items);
      if (res.error) {
        setError(res.error);
        return;
      }
      setAviso(
        `Importación lista: ${res.creados} cliente(s) nuevo(s), ${res.omitidos} duplicado(s) omitido(s).`
      );
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error leyendo el archivo."
      );
    } finally {
      setImportando(false);
    }
  }

  const activosCount = clientes.filter((c) => c.activo).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-zinc-900 flex items-center gap-2">
            <span>Clientes</span>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-zinc-200/80 text-zinc-700">
              {activosCount} activos
            </span>
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Base compartida para Movimientos/Despachos, Presupuestos y futuras
            etiquetas de envío.
          </p>
        </div>

        {puedeOperar && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-zinc-200 hover:border-[#E00010] text-xs font-semibold text-zinc-800 cursor-pointer transition">
              {importando ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E00010]" />
              ) : (
                <Upload className="w-3.5 h-3.5 text-[#E00010]" />
              )}
              <span>Importar Excel/CSV</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={importarExcelClientes}
                disabled={importando}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={abrirNuevo}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E00010] hover:bg-[#B8000D] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Nuevo cliente</span>
            </button>
          </div>
        )}
      </div>

      {/* Buscador */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre, RIF/Cédula, teléfono o ciudad…"
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010]"
          />
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setVerArchivados(false)}
            className={`px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
              !verArchivados
                ? "bg-zinc-900 text-white border-zinc-900"
                : "bg-white text-zinc-700 border-zinc-200"
            }`}
          >
            Activos ({activosCount})
          </button>
          <button
            type="button"
            onClick={() => setVerArchivados(true)}
            className={`px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
              verArchivados
                ? "bg-zinc-900 text-white border-zinc-900"
                : "bg-white text-zinc-700 border-zinc-200"
            }`}
          >
            Archivados ({clientes.length - activosCount})
          </button>
        </div>
      </div>

      {aviso && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {aviso}
          </span>
          <button type="button" onClick={() => setAviso(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {visibles.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center space-y-2">
          <Users className="w-8 h-8 text-zinc-300 mx-auto" />
          <p className="text-sm font-semibold text-zinc-700">
            {verArchivados
              ? "No hay clientes archivados"
              : "Aún no hay clientes registrados"}
          </p>
          <p className="text-xs text-zinc-500">
            Crea clientes manualmente o importa un Excel/CSV (también lee la hoja{" "}
            <code>Envios_Etiquetas</code> de tu libro histórico).
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {visibles.map((c) => (
            <div
              key={c.id}
              className="bg-white border border-zinc-200 rounded-2xl p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-bold text-zinc-900 leading-snug">
                    {c.nombre}
                  </h3>
                  {c.rif_cedula && (
                    <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-700 shrink-0">
                      {c.rif_cedula}
                    </span>
                  )}
                </div>
                {c.telefono && (
                  <p className="text-xs text-zinc-600 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    <span>{c.telefono}</span>
                  </p>
                )}
                {(c.ciudad || c.direccion) && (
                  <p className="text-xs text-zinc-500 flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-zinc-400 shrink-0 mt-0.5" />
                    <span className="line-clamp-2">
                      {[c.ciudad, c.direccion].filter(Boolean).join(" · ")}
                    </span>
                  </p>
                )}
              </div>

              {puedeOperar && (
                <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-zinc-100">
                  <button
                    type="button"
                    onClick={() => abrirEditar(c)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-xs font-semibold text-zinc-700 cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Editar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => alternarArchivo(c)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-zinc-200 hover:border-zinc-400 text-xs font-semibold text-zinc-600 cursor-pointer"
                  >
                    {c.activo ? (
                      <>
                        <Archive className="w-3 h-3" />
                        <span>Archivar</span>
                      </>
                    ) : (
                      <>
                        <RotateCcw className="w-3 h-3 text-emerald-700" />
                        <span>Restaurar</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modal crear / editar cliente */}
      {modalAbierto && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl shadow-xl">
            <div className="border-b border-zinc-200 px-5 py-3.5 flex items-center justify-between">
              <h2 className="text-base font-bold text-zinc-900">
                {editandoId ? "Editar cliente" : "Nuevo cliente"}
              </h2>
              <button
                type="button"
                onClick={() => setModalAbierto(false)}
                className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={guardar} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Nombre o Razón social *
                </label>
                <input
                  type="text"
                  required
                  value={form.nombre}
                  onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                  placeholder="Ej. Agropecuaria Central C.A."
                  className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    RIF / Cédula
                  </label>
                  <input
                    type="text"
                    value={form.rif_cedula}
                    onChange={(e) =>
                      setForm({ ...form, rif_cedula: e.target.value })
                    }
                    placeholder="J-12345678-9"
                    className="w-full px-3 py-2 text-sm uppercase bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Teléfono
                  </label>
                  <input
                    type="text"
                    value={form.telefono}
                    onChange={(e) =>
                      setForm({ ...form, telefono: e.target.value })
                    }
                    placeholder="0414-0000000"
                    className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Ciudad / Estado
                </label>
                <input
                  type="text"
                  value={form.ciudad}
                  onChange={(e) => setForm({ ...form, ciudad: e.target.value })}
                  placeholder="Ej. Acarigua, Portuguesa"
                  className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Dirección / Agencia de envío
                </label>
                <textarea
                  rows={2}
                  value={form.direccion}
                  onChange={(e) =>
                    setForm({ ...form, direccion: e.target.value })
                  }
                  placeholder="Dirección fiscal o agencia MRW/Zoom…"
                  className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalAbierto(false)}
                  className="px-4 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardando}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E00010] hover:bg-[#B8000D] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {guardando && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Guardar cliente</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
