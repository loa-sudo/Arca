/**
 * Configuración White-Label centralizada de la empresa.
 * Personaliza estos valores mediante variables de entorno NEXT_PUBLIC_EMPRESA_*
 * antes de desplegar en Vercel o compilar el paquete comercial.
 */
export const EMPRESA = {
  nombre: process.env.NEXT_PUBLIC_EMPRESA_NOMBRE?.trim() || "StockPro",
  nombreLegal:
    process.env.NEXT_PUBLIC_EMPRESA_NOMBRE_LEGAL?.trim() || "MI EMPRESA, C.A.",
  subtitulo:
    process.env.NEXT_PUBLIC_EMPRESA_SUBTITULO?.trim() ||
    "Sistema de Inventario y Despachos",
  rif: process.env.NEXT_PUBLIC_EMPRESA_RIF?.trim() || "J-00000000-0",
  telefono:
    process.env.NEXT_PUBLIC_EMPRESA_TELEFONO?.trim() || "0400-000-0000",
  direccion:
    process.env.NEXT_PUBLIC_EMPRESA_DIRECCION?.trim() ||
    "Dirección Fiscal de tu Empresa",
  webUrl:
    process.env.NEXT_PUBLIC_EMPRESA_WEB?.trim() ||
    "https://miempresa.example.com/",
  colorPrimario:
    process.env.NEXT_PUBLIC_EMPRESA_COLOR?.trim() || "#E00010",
  colorOscuro: "#B8000D",
} as const;
