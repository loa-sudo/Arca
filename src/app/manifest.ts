import type { MetadataRoute } from "next";
import { EMPRESA } from "@/lib/empresa";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: `${EMPRESA.nombre} — Inventario y Despachos`,
    short_name: `${EMPRESA.nombre} Stock`,
    description:
      "Control de inventario, ubicaciones, carrito de movimientos, etiquetas QR y conciliación Profit.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#F4F4F5",
    theme_color: "#E00010",
    categories: ["business", "productivity"],
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
