import { NextResponse } from "next/server";
import { obtenerSesionActual } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  escribirHojaGoogleSheets,
  obtenerConfigGoogleSheets,
} from "@/modules/sheets/google-api";

export async function GET() {
  const cfg = obtenerConfigGoogleSheets();
  return NextResponse.json({
    configurado: Boolean(cfg),
    spreadsheetId: cfg ? cfg.spreadsheetId : null,
  });
}

export async function POST(request: Request) {
  try {
    const sesion = await obtenerSesionActual();
    if (!sesion.puedeOperar) {
      return NextResponse.json(
        { error: "No tienes permisos para sincronizar hacia Google Sheets." },
        { status: 403 }
      );
    }

    const cfg = obtenerConfigGoogleSheets();
    if (!cfg) {
      return NextResponse.json(
        {
          configurado: false,
          error:
            "Aún no están configuradas las variables GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY y GOOGLE_SPREADSHEET_ID.",
        },
        { status: 400 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      nombreHoja?: string;
    };
    const nombreHoja = (body.nombreHoja || "Control_Stock_Web").trim();

    const supabase = await createClient();
    const { data: articulos, error } = await supabase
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
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    type ArtRow = {
      codigo_base: string;
      descripcion: string;
      unidad: string;
      precio_ref: number | null;
      nombres_alternos: string;
      stock_almacen: {
        cantidad: number;
        ubicacion: string;
        stock_minimo: number;
        almacen: { codigo: string } | null;
      }[];
    };

    const filas: (string | number)[][] = [
      [
        "Código",
        "Descripción",
        "Unidad",
        "Stock Total",
        "Ubicación Principal",
        "Detalle Almacenes",
        "Precio Ref ($)",
        "Nombres Alternos",
        "Sincronizado",
      ],
    ];

    const ahora = new Date().toLocaleString("es-VE");
    for (const art of (articulos ?? []) as unknown as ArtRow[]) {
      const stocks = art.stock_almacen ?? [];
      const total = stocks.reduce((acc, s) => acc + (s.cantidad ?? 0), 0);
      const ubic =
        stocks.find((s) => s.ubicacion?.trim())?.ubicacion?.trim() ?? "";
      const detalle = stocks
        .map((s) => `${s.almacen?.codigo ?? "?"}: ${s.cantidad}`)
        .join(" | ");

      filas.push([
        art.codigo_base,
        art.descripcion,
        art.unidad || "UNI",
        total,
        ubic,
        detalle,
        Number(art.precio_ref ?? 0),
        art.nombres_alternos || "",
        ahora,
      ]);
    }

    await escribirHojaGoogleSheets(cfg, `${nombreHoja}!A1:I${filas.length}`, filas);

    return NextResponse.json({
      ok: true,
      hoja: nombreHoja,
      filas: filas.length - 1,
      actualizado: ahora,
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Error al sincronizar Google Sheets.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
