"use client";

import { useState } from "react";
import {
  CloudUpload,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Info,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface GoogleSheetsCardProps {
  configurado: boolean;
}

export function GoogleSheetsCard({ configurado }: GoogleSheetsCardProps) {
  const [nombreHoja, setNombreHoja] = useState("Control_Stock_Web");
  const [sincronizando, setSincronizando] = useState(false);
  const [descargando, setDescargando] = useState(false);
  const [mostrarGuia, setMostrarGuia] = useState(false);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  async function sincronizarAhora() {
    setSincronizando(true);
    setOkMsg(null);
    setErrMsg(null);
    try {
      const resp = await fetch("/api/sheets/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombreHoja }),
      });
      const json = (await resp.json()) as {
        ok?: boolean;
        filas?: number;
        hoja?: string;
        error?: string;
      };
      if (!resp.ok || !json.ok) {
        setErrMsg(json.error ?? "No se pudo sincronizar con Google Sheets.");
        return;
      }
      setOkMsg(
        `Sincronización completada: ${json.filas} artículos enviados a la pestaña "${json.hoja}".`
      );
    } finally {
      setSincronizando(false);
    }
  }

  async function descargarRespaldoSheets() {
    setDescargando(true);
    setOkMsg(null);
    setErrMsg(null);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("articulos")
        .select(
          `
          codigo_base,
          descripcion,
          unidad,
          precio_ref,
          nombres_alternos,
          stock_almacen(cantidad, ubicacion, stock_minimo, almacen:almacenes(codigo))
        `
        )
        .eq("activo", true)
        .order("codigo_base");

      if (error) {
        setErrMsg(error.message);
        return;
      }

      const ExcelJS = (await import("exceljs")).default;
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("Control_Stock", {
        views: [{ state: "frozen", ySplit: 1 }],
      });
      ws.columns = [
        { width: 15 },
        { width: 44 },
        { width: 10 },
        { width: 13 },
        { width: 16 },
        { width: 26 },
        { width: 14 },
        { width: 28 },
      ];

      const hdr = ws.addRow([
        "Código",
        "Descripción",
        "Unidad",
        "Stock Total",
        "Ubicación",
        "Stock por Almacén",
        "Precio Ref ($)",
        "Nombres Alternos",
      ]);
      hdr.eachCell((c) => {
        c.font = { bold: true, color: { argb: "FFFFFFFF" } };
        c.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFE00010" },
        };
      });

      type ArtRow = {
        codigo_base: string;
        descripcion: string;
        unidad: string;
        precio_ref: number | null;
        nombres_alternos: string;
        stock_almacen: {
          cantidad: number;
          ubicacion: string;
          almacen: { codigo: string } | null;
        }[];
      };

      for (const art of (data ?? []) as unknown as ArtRow[]) {
        const stocks = art.stock_almacen ?? [];
        const total = stocks.reduce((acc, s) => acc + (s.cantidad ?? 0), 0);
        const ubic =
          stocks.find((s) => s.ubicacion?.trim())?.ubicacion?.trim() ?? "";
        const det = stocks
          .map((s) => `${s.almacen?.codigo ?? "?"}: ${s.cantidad}`)
          .join(" | ");
        const r = ws.addRow([
          art.codigo_base,
          art.descripcion,
          art.unidad || "UNI",
          total,
          ubic,
          det,
          Number(art.precio_ref ?? 0),
          art.nombres_alternos || "",
        ]);
        r.getCell(4).numFmt = "#,##0";
        r.getCell(7).numFmt = "$#,##0.00";
      }

      ws.autoFilter = {
        from: "A1",
        to: `H${Math.max(1, (data?.length ?? 0) + 1)}`,
      };

      const buf = await wb.xlsx.writeBuffer();
      const url = URL.createObjectURL(
        new Blob([buf], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        })
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = `Respaldo_GoogleSheets_${new Date()
        .toISOString()
        .slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      setOkMsg("Respaldo listo para abrir o importar en Google Sheets.");
    } finally {
      setDescargando(false);
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-zinc-200 p-4 sm:p-5 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-zinc-900 flex items-center gap-2">
            <CloudUpload className="w-5 h-5 text-emerald-600" />
            Sincronización y Respaldo con Google Sheets
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Envía el stock vivo de Supabase directo a tu hoja de Google Sheets o descarga un respaldo listo para Drive.
          </p>
        </div>

        <span
          className={`self-start sm:self-auto px-2.5 py-1 rounded-full text-[11px] font-bold border ${
            configurado
              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
              : "bg-zinc-100 text-zinc-600 border-zinc-200"
          }`}
        >
          {configurado ? "API conectada" : "Respaldo manual activo"}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {configurado && (
          <>
            <input
              type="text"
              value={nombreHoja}
              onChange={(e) => setNombreHoja(e.target.value)}
              placeholder="Nombre de pestaña destino"
              className="rounded-xl border border-zinc-200 px-3 py-2 text-xs font-medium w-48"
            />
            <button
              type="button"
              disabled={sincronizando}
              onClick={sincronizarAhora}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              {sincronizando ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CloudUpload className="w-4 h-4" />
              )}
              <span>Sincronizar ahora a Google Sheets</span>
            </button>
          </>
        )}

        <button
          type="button"
          disabled={descargando}
          onClick={descargarRespaldoSheets}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-800 hover:border-emerald-600 hover:text-emerald-700 disabled:opacity-50 cursor-pointer"
        >
          {descargando ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
          )}
          <span>Descargar respaldo para Google Sheets</span>
        </button>

        <button
          type="button"
          onClick={() => setMostrarGuia((v) => !v)}
          className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-500 hover:text-zinc-900 cursor-pointer ml-auto"
        >
          <Info className="w-3.5 h-3.5" />
          <span>{mostrarGuia ? "Ocultar guía API" : "Cómo conectar API directa"}</span>
        </button>
      </div>

      {mostrarGuia && (
        <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-3.5 text-xs text-zinc-600 space-y-1.5">
          <p className="font-bold text-zinc-900">
            Para activar el botón de sincronización automática por API (100% gratis):
          </p>
          <ol className="list-decimal list-inside space-y-1">
            <li>
              Crea una <strong>Cuenta de Servicio</strong> en Google Cloud Console y activa la API de <strong>Google Sheets</strong>.
            </li>
            <li>
              Comparte tu hoja de Google Sheets (en modo Editor) con el correo de la cuenta de servicio.
            </li>
            <li>
              Agrega estas 3 variables en <code>.env.local</code> y en tu proyecto de Vercel:{" "}
              <code>GOOGLE_SERVICE_ACCOUNT_EMAIL</code>, <code>GOOGLE_PRIVATE_KEY</code> y{" "}
              <code>GOOGLE_SPREADSHEET_ID</code>.
            </li>
          </ol>
        </div>
      )}

      {okMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800 flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{okMsg}</span>
        </div>
      )}
      {errMsg && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 flex items-center gap-1.5">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errMsg}</span>
        </div>
      )}
    </div>
  );
}
