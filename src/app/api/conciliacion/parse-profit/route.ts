import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  parsearProfitExcel,
  parsearProfitPdf,
} from "@/modules/conciliacion/parser-profit";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: claimsData } = await supabase.auth.getClaims();
    if (!claimsData?.claims?.sub) {
      return NextResponse.json({ error: "No autenticado." }, { status: 401 });
    }

    const formData = await request.formData();
    const archivo = formData.get("archivo");

    if (!(archivo instanceof File)) {
      return NextResponse.json(
        { error: "Adjunta un archivo PDF, XLSX, XLS o CSV de Profit Plus." },
        { status: 400 }
      );
    }

    const nombre = archivo.name;
    const lower = nombre.toLowerCase();
    const arrayBuffer = await archivo.arrayBuffer();

    const resultado = lower.endsWith(".pdf")
      ? await parsearProfitPdf(new Uint8Array(arrayBuffer), nombre)
      : parsearProfitExcel(arrayBuffer, nombre);

    return NextResponse.json(resultado);
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Error al procesar el archivo.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
