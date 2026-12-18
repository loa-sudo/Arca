/**
 * Configuración White-Label centralizada de la empresa y créditos.
 * Personaliza estos valores mediante variables de entorno NEXT_PUBLIC_EMPRESA_* y NEXT_PUBLIC_AUTOR_*
 * antes de desplegar en Vercel o compilar el paquete comercial.
 */
export const EMPRESA = {
  nombre: process.env.NEXT_PUBLIC_EMPRESA_NOMBRE?.trim() || "Arca",
  nombreLegal:
    process.env.NEXT_PUBLIC_EMPRESA_NOMBRE_LEGAL?.trim() || "MI EMPRESA, C.A.",
  subtitulo:
    process.env.NEXT_PUBLIC_EMPRESA_SUBTITULO?.trim() ||
    "Sistema de Inventario y Despachos",
  rif: process.env.NEXT_PUBLIC_EMPRESA_RIF?.trim() || "J-00000000-0",
  telefono:
    process.env.NEXT_PUBLIC_EMPRESA_TELEFONO?.trim() || "0400-000-0000",
  telefonoSecundario:
    process.env.NEXT_PUBLIC_EMPRESA_TELEFONO_2?.trim() || "",
  direccion:
    process.env.NEXT_PUBLIC_EMPRESA_DIRECCION?.trim() ||
    "Dirección Fiscal de tu Empresa",
  direccionSecundaria:
    process.env.NEXT_PUBLIC_EMPRESA_DIRECCION_2?.trim() || "",
  webUrl:
    process.env.NEXT_PUBLIC_EMPRESA_WEB?.trim() ||
    "https://miempresa.example.com/",
  colorPrimario:
    process.env.NEXT_PUBLIC_EMPRESA_COLOR?.trim() || "#E00010",
  colorOscuro: "#B8000D",
  autorNombre: process.env.NEXT_PUBLIC_AUTOR_NOMBRE?.trim() || "Carlos Díaz",
  autorRol:
    process.env.NEXT_PUBLIC_AUTOR_ROL?.trim() ||
    "Diseño, Arquitectura de Software y Desarrollo Full-Stack",
  autorContacto: process.env.NEXT_PUBLIC_AUTOR_CONTACTO?.trim() || "",
  versionSistema: "1.2.0",
} as const;
