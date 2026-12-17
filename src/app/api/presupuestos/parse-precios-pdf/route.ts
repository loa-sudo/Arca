import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { parsearPreciosProfitPdf } from "@/modules/presupuestos/parser-precios-pdf";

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
        { error: "Adjunta el archivo PDF de Lista de Precios de Profit Plus." },
        { status: 400 }
      );
    }

    const nombre = archivo.name;
    if (!nombre.toLowerCase().endsWith(".pdf")) {
      return NextResponse.json(
        { error: "El archivo debe tener extensión .pdf." },
        { status: 400 }
      );
    }

    const bytes = new Uint8Array(await archivo.arrayBuffer());
    const resultado = await parsearPreciosProfitPdf(bytes, nombre);

    return NextResponse.json(resultado);
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : "No se pudo procesar el PDF de lista de precios.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
