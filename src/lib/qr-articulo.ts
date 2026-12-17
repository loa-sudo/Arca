export type ModoContenidoQr = "url" | "codigo";

export interface ResultadoParseoQr {
  tipo: "articulo" | "desconocido";
  articuloId?: string;
  codigo?: string;
  raw: string;
}

/**
 * Extrae la letra o identificador destacado del lugar asignado a partir de una ubicación física.
 * Ejemplos:
 * - "P1-02-03-E" -> "E"
 * - "P2-08-A"    -> "A"
 * - "EST-B3"     -> "B3"
 * - "C"          -> "C"
 */
export function extraerLetraUbicacion(ubicacion: string | null | undefined): string {
  const limpio = (ubicacion ?? "").trim().toUpperCase();
  if (!limpio) return "-";

  const partes = limpio.split(/[\s\-_/]+/).filter(Boolean);
  if (partes.length === 0) return "-";

  const ultimo = partes[partes.length - 1];
  if (ultimo.length <= 3) return ultimo;

  const letraSola = partes.find((p) => /^[A-Z]$/.test(p));
  if (letraSola) return letraSola;

  return ultimo.slice(0, 3);
}

/**
 * Genera el contenido del código QR de un artículo de estante.
 */
export function generarContenidoQrArticulo(params: {
  id: string;
  codigo: string;
  descripcion?: string;
  modo: ModoContenidoQr;
  baseUrl?: string;
}): string {
  const codigo = params.codigo.trim().toUpperCase();
  if (params.modo === "codigo") {
    return `STOCKPRO|${codigo}|${params.id}`;
  }
  const base = (params.baseUrl || "").trim().replace(/\/+$/, "");
  if (base) {
    return `${base}/inventario/${params.id}?cod=${encodeURIComponent(codigo)}`;
  }
  return `STOCKPRO|${codigo}|${params.id}`;
}

/**
 * Interpreta cualquier QR escaneado (URL o código directo del catálogo)
 * para abrir la ficha o añadir al carrito en el servidor actual.
 */
export function parsearQrArticulo(textoCrudo: string): ResultadoParseoQr {
  const raw = textoCrudo.trim();
  if (!raw) return { tipo: "desconocido", raw };

  // 1) Formato estructurado: STOCKPRO|MOT061|<uuid?>
  if (
    raw.toUpperCase().startsWith("STOCKPRO|") ||
    raw.toUpperCase().startsWith("STOCKPRO:")
  ) {
    const sep = raw.includes("|") ? "|" : ":";
    const partes = raw.split(sep).map((s) => s.trim());
    const codigo = partes[1]?.toUpperCase() || undefined;
    const idCandidato = partes[2] || undefined;
    const esUuid =
      !!idCandidato &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        idCandidato
      );
    if (codigo || esUuid) {
      return {
        tipo: "articulo",
        codigo,
        articuloId: esUuid ? idCandidato : undefined,
        raw,
      };
    }
  }

  // 2) URL hacia /inventario/<uuid>?cod=COD001
  try {
    const url = new URL(raw);
    const match = url.pathname.match(
      /\/inventario\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i
    );
    const codParam = url.searchParams.get("cod")?.trim().toUpperCase() || undefined;
    if (match || codParam) {
      return {
        tipo: "articulo",
        articuloId: match?.[1],
        codigo: codParam,
        raw,
      };
    }
  } catch {
    // No es URL, continuar
  }

  // 3) Código directo de artículo
  const primerToken = raw.split(/[\s|;,\n]+/)[0]?.trim().toUpperCase() ?? "";
  if (/^[A-Z0-9][A-Z0-9\-_.]{1,24}$/.test(primerToken)) {
    return {
      tipo: "articulo",
      codigo: primerToken,
      raw,
    };
  }

  return { tipo: "desconocido", raw };
}
