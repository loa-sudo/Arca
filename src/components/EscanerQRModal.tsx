"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import jsQR from "jsqr";
import {
  QrCode,
  Camera,
  X,
  Search,
  ShoppingCart,
  Eye,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Smartphone,
  Video,
  VideoOff,
  MapPin,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { buscarArticuloOfflinePorQr } from "@/lib/offline-db";
import { parsearQrArticulo } from "@/lib/qr-articulo";
import {
  desbloquearAudioEscaneo,
  reproducirBeepEscaneo,
} from "@/lib/sonido-escaner";
import type { ArticuloBusqueda } from "@/modules/inventario/types";

export interface ArticuloEscaneadoCarrito {
  id: string;
  codigo_base: string;
  descripcion: string;
  unidad: string;
  ubicacion_visible: string;
  stock_visible: number;
}

interface EscanerQRModalProps {
  abierto: boolean;
  onCerrar: () => void;
  puedeOperar: boolean;
  modoInicial?: "ficha" | "carrito";
  onArticuloParaCarrito?: (articulo: ArticuloEscaneadoCarrito) => void;
}

function decodificarImagenConJsQR(img: HTMLImageElement): string | null {
  const maxSides = [1200, 800];
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  // 1) Intentos a escala completa reducida
  for (const maxDim of maxSides) {
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    canvas.width = w;
    canvas.height = h;
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h);
    const res = jsQR(data.data, w, h, { inversionAttempts: "attemptBoth" });
    if (res?.data) return res.data;
  }

  // 2) Recorte central (útil si el QR ocupa una parte pequeña de la foto)
  const cropSide = Math.round(Math.min(img.width, img.height) * 0.6);
  if (cropSide >= 120) {
    const sx = Math.round((img.width - cropSide) / 2);
    const sy = Math.round((img.height - cropSide) / 2);
    canvas.width = 720;
    canvas.height = 720;
    ctx.drawImage(img, sx, sy, cropSide, cropSide, 0, 0, 720, 720);
    const data = ctx.getImageData(0, 0, 720, 720);
    const res = jsQR(data.data, 720, 720, { inversionAttempts: "attemptBoth" });
    if (res?.data) return res.data;
  }

  return null;
}

export function EscanerQRModal({
  abierto,
  onCerrar,
  puedeOperar,
  modoInicial = "ficha",
  onArticuloParaCarrito,
}: EscanerQRModalProps) {
  const router = useRouter();
  const [accionPostEscaneo, setAccionPostEscaneo] = useState<"ficha" | "carrito">(
    puedeOperar ? modoInicial : "ficha"
  );
  const [codigoManual, setCodigoManual] = useState("");
  const [buscando, setBuscando] = useState(false);
  const [camaraActiva, setCamaraActiva] = useState(false);
  const [errorCamara, setErrorCamara] = useState<string | null>(null);
  const [errorEscaneo, setErrorEscaneo] = useState<string | null>(null);
  const [exitoTxt, setExitoTxt] = useState<string | null>(null);
  const [fichaOffline, setFichaOffline] = useState<ArticuloBusqueda | null>(null);
  const [contextoSeguro, setContextoSeguro] = useState(true);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const procesandoRef = useRef(false);
  const lastScanRef = useRef<{ raw: string; ts: number }>({ raw: "", ts: 0 });

  const detenerCamara = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCamaraActiva(false);
  }, []);

  const resolverTextoQr = useCallback(
    async (textoCrudo: string) => {
      const limpio = textoCrudo.trim();
      if (!limpio || procesandoRef.current) return;

      const ahora = Date.now();
      if (lastScanRef.current.raw === limpio && ahora - lastScanRef.current.ts < 2200) {
        return;
      }
      lastScanRef.current = { raw: limpio, ts: ahora };

      const parsed = parsearQrArticulo(limpio);
      if (parsed.tipo !== "articulo" || (!parsed.articuloId && !parsed.codigo)) {
        setErrorEscaneo(`QR no reconocido como artículo del catálogo: "${limpio.slice(0, 60)}"`);
        return;
      }

      procesandoRef.current = true;
      setBuscando(true);
      setErrorEscaneo(null);
      setExitoTxt(null);
      setFichaOffline(null);

      try {
        // Si estamos offline (o falla red), resolver contra el espejo local IndexedDB
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          const artOff = await buscarArticuloOfflinePorQr({
            articuloId: parsed.articuloId,
            codigo: parsed.codigo,
          });
          if (!artOff) {
            setErrorEscaneo(
              `Sin conexión y el artículo "${parsed.codigo || parsed.articuloId}" no figura en la caché local.`
            );
            return;
          }
          if (typeof navigator !== "undefined" && navigator.vibrate) {
            navigator.vibrate(80);
          }
          if (accionPostEscaneo === "carrito" && puedeOperar && onArticuloParaCarrito) {
            reproducirBeepEscaneo();
            onArticuloParaCarrito({
              id: artOff.id,
              codigo_base: artOff.codigo_base,
              descripcion: artOff.descripcion,
              unidad: artOff.unidad || "UNI",
              ubicacion_visible: artOff.ubicacion_visible ?? "",
              stock_visible: Number(artOff.stock_visible ?? 0),
            });
            setExitoTxt(`(Offline) Agregado al carrito: ${artOff.codigo_base}`);
            setCodigoManual("");
          } else {
            setFichaOffline(artOff);
            setExitoTxt(`Ficha offline: ${artOff.codigo_base}`);
          }
          return;
        }

        const supabase = createClient();
        let artEncontrado: {
          id: string;
          codigo_base: string;
          descripcion: string;
          unidad: string;
        } | null = null;

        if (parsed.articuloId) {
          const { data } = await supabase
            .from("articulos")
            .select("id, codigo_base, descripcion, unidad")
            .eq("id", parsed.articuloId)
            .maybeSingle();
          if (data) artEncontrado = data;
        }

        if (!artEncontrado && parsed.codigo) {
          const { data } = await supabase
            .from("articulos")
            .select("id, codigo_base, descripcion, unidad")
            .ilike("codigo_base", parsed.codigo)
            .limit(1)
            .maybeSingle();
          if (data) artEncontrado = data;
        }

        if (!artEncontrado && parsed.codigo) {
          const { data: rpcData } = await supabase.rpc("buscar_articulos", {
            p_termino: parsed.codigo,
            p_estado: "todos",
            p_limite: 1,
          });
          const primero = Array.isArray(rpcData) ? rpcData[0] : null;
          if (primero) {
            artEncontrado = {
              id: primero.id,
              codigo_base: primero.codigo_base,
              descripcion: primero.descripcion,
              unidad: primero.unidad,
            };
          }
        }

        if (!artEncontrado) {
          setErrorEscaneo(
            `No se encontró ningún repuesto para "${parsed.codigo || parsed.articuloId}".`
          );
          return;
        }

        if (typeof navigator !== "undefined" && navigator.vibrate) {
          navigator.vibrate(80);
        }

        // Ejecutar acción elegida
        if (accionPostEscaneo === "carrito" && puedeOperar) {
          reproducirBeepEscaneo();
          if (onArticuloParaCarrito) {
            const { data: stocks } = await supabase
              .from("stock_almacen")
              .select("cantidad, ubicacion, almacen:almacenes(codigo)")
              .eq("articulo_id", artEncontrado.id);

            const listaStocks = (stocks ?? []) as unknown as {
              cantidad: number;
              ubicacion: string;
              almacen: { codigo: string } | { codigo: string }[] | null;
            }[];

            const stockS011 =
              listaStocks.find((s) => {
                const a = Array.isArray(s.almacen) ? s.almacen[0] : s.almacen;
                return a?.codigo === "S011";
              }) ?? listaStocks[0];

            onArticuloParaCarrito({
              id: artEncontrado.id,
              codigo_base: artEncontrado.codigo_base,
              descripcion: artEncontrado.descripcion,
              unidad: artEncontrado.unidad || "UNI",
              ubicacion_visible: stockS011?.ubicacion ?? "",
              stock_visible: Number(stockS011?.cantidad ?? 0),
            });
            setExitoTxt(
              `Agregado al carrito: ${artEncontrado.codigo_base} — ${artEncontrado.descripcion}`
            );
            setCodigoManual("");
          } else {
            detenerCamara();
            onCerrar();
            router.push(
              `/movimientos?agregar=${encodeURIComponent(artEncontrado.codigo_base)}`
            );
          }
        } else {
          setExitoTxt(
            `Abriendo ficha: ${artEncontrado.codigo_base} — ${artEncontrado.descripcion}`
          );
          detenerCamara();
          onCerrar();
          router.push(`/inventario/${artEncontrado.id}`);
        }
      } catch {
        const artOff = await buscarArticuloOfflinePorQr({
          articuloId: parsed.articuloId,
          codigo: parsed.codigo,
        });
        if (artOff) {
          if (accionPostEscaneo === "carrito" && puedeOperar && onArticuloParaCarrito) {
            reproducirBeepEscaneo();
            onArticuloParaCarrito({
              id: artOff.id,
              codigo_base: artOff.codigo_base,
              descripcion: artOff.descripcion,
              unidad: artOff.unidad || "UNI",
              ubicacion_visible: artOff.ubicacion_visible ?? "",
              stock_visible: Number(artOff.stock_visible ?? 0),
            });
            setExitoTxt(`(Offline) Agregado al carrito: ${artOff.codigo_base}`);
            setCodigoManual("");
          } else {
            setFichaOffline(artOff);
            setExitoTxt(`Modo offline: ${artOff.codigo_base}`);
          }
        } else {
          setErrorEscaneo("Error de conexión y el artículo no está en caché offline.");
        }
      } finally {
        setBuscando(false);
        procesandoRef.current = false;
      }
    },
    [
      accionPostEscaneo,
      puedeOperar,
      onArticuloParaCarrito,
      detenerCamara,
      onCerrar,
      router,
    ]
  );

  const iniciarCamaraEnVivo = useCallback(async () => {
    setErrorCamara(null);
    setErrorEscaneo(null);

    if (
      typeof window === "undefined" ||
      !window.isSecureContext ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setContextoSeguro(false);
      setErrorCamara(
        "El video continuo de cámara requiere HTTPS. Usa el botón de Cámara / Foto debajo, que funciona sin restricciones en red local."
      );
      return;
    }

    setContextoSeguro(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        detenerCamara();
        return;
      }
      video.srcObject = stream;
      await video.play();
      setCamaraActiva(true);

      const scanCanvas = document.createElement("canvas");
      const scanCtx = scanCanvas.getContext("2d", { willReadFrequently: true });
      let lastTick = 0;

      const tick = (ts: number) => {
        if (!streamRef.current || !videoRef.current) return;
        if (ts - lastTick >= 130 && video.readyState >= 2 && scanCtx) {
          lastTick = ts;
          const vw = video.videoWidth;
          const vh = video.videoHeight;
          if (vw > 0 && vh > 0) {
            const scale = Math.min(1, 720 / Math.max(vw, vh));
            const cw = Math.max(1, Math.round(vw * scale));
            const ch = Math.max(1, Math.round(vh * scale));
            scanCanvas.width = cw;
            scanCanvas.height = ch;
            scanCtx.drawImage(video, 0, 0, cw, ch);
            const frame = scanCtx.getImageData(0, 0, cw, ch);
            const decoded = jsQR(frame.data, cw, ch, {
              inversionAttempts: "dontInvert",
            });
            if (decoded?.data) {
              void resolverTextoQr(decoded.data);
            }
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      detenerCamara();
      const msg = err instanceof Error ? err.message : "";
      setErrorCamara(
        msg.toLowerCase().includes("permission") || msg.toLowerCase().includes("denied")
          ? "Permiso de cámara denegado. Puedes usar el botón de Foto o escribir el código manualmente."
          : "No se pudo abrir el video en vivo en este dispositivo. Usa el botón 'Tomar foto al QR'."
      );
    }
  }, [detenerCamara, resolverTextoQr]);

  // Limpieza de hardware al cerrar o desmontar; arranque y reseteo de estado dentro del callback
  useEffect(() => {
    if (!abierto) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
        streamRef.current = null;
      }
      return;
    }
    const timer = setTimeout(() => {
      desbloquearAudioEscaneo();
      void iniciarCamaraEnVivo();
    }, 60);

    return () => {
      clearTimeout(timer);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
        streamRef.current = null;
      }
    };
  }, [abierto, iniciarCamaraEnVivo]);

  async function manejarFotoArchivo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setBuscando(true);
    setErrorEscaneo(null);
    setExitoTxt(null);

    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new window.Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = dataUrl;
      });
      const texto = decodificarImagenConJsQR(img);
      if (!texto) {
        setErrorEscaneo(
          "No se detectó un código QR claro en la foto. Acerca un poco más la cámara e inténtalo de nuevo."
        );
        return;
      }
      await resolverTextoQr(texto);
    } catch {
      setErrorEscaneo("No se pudo procesar la imagen capturada.");
    } finally {
      setBuscando(false);
    }
  }

  function buscarManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!codigoManual.trim()) return;
    void resolverTextoQr(codigoManual.trim());
  }

  if (!abierto) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl shadow-2xl border border-zinc-200 overflow-hidden max-h-[94vh] flex flex-col">
        {/* Cabecera */}
        <div className="px-4 py-3.5 bg-zinc-900 text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#E00010] flex items-center justify-center shrink-0">
              <QrCode className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-extrabold truncate">
                Escáner QR de Estantes
              </p>
              <p className="text-[11px] text-zinc-400 truncate">
                Funciona en móvil (nube y local) o con lector manual
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              detenerCamara();
              onCerrar();
            }}
            className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5 overflow-y-auto">
          {/* Selector de acción al leer */}
          {puedeOperar && (
            <div className="grid grid-cols-2 gap-2 p-1 bg-zinc-100 rounded-xl">
              <button
                type="button"
                onClick={() => setAccionPostEscaneo("ficha")}
                className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  accionPostEscaneo === "ficha"
                    ? "bg-white text-zinc-900 shadow-xs"
                    : "text-zinc-600"
                }`}
              >
                <Eye className="w-3.5 h-3.5 text-[#E00010]" />
                <span>Ver ficha / Stock</span>
              </button>
              <button
                type="button"
                onClick={() => setAccionPostEscaneo("carrito")}
                className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  accionPostEscaneo === "carrito"
                    ? "bg-[#E00010] text-white shadow-xs"
                    : "text-zinc-600"
                }`}
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                <span>Agregar al Carrito</span>
              </button>
            </div>
          )}

          {/* Visor de cámara en vivo (si está disponible) */}
          <div className="relative rounded-2xl overflow-hidden bg-zinc-950 aspect-[4/3] flex items-center justify-center border border-zinc-200">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`w-full h-full object-cover ${
                camaraActiva ? "block" : "hidden"
              }`}
            />

            {camaraActiva && (
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="w-48 h-48 border-2 border-[#E00010] rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
                <span className="absolute bottom-3 px-3 py-1 rounded-full bg-black/70 text-white text-[11px] font-semibold flex items-center gap-1.5">
                  <Video className="w-3.5 h-3.5 text-emerald-400" />
                  Apunta al QR de la calcomanía
                </span>
              </div>
            )}

            {!camaraActiva && (
              <div className="p-5 text-center space-y-2.5 text-zinc-300">
                {contextoSeguro ? (
                  <Camera className="w-9 h-9 text-zinc-500 mx-auto" />
                ) : (
                  <Smartphone className="w-9 h-9 text-amber-400 mx-auto" />
                )}
                <p className="text-xs font-semibold text-white">
                  {!contextoSeguro
                    ? "Modo Red Local (HTTP) detectado"
                    : "Cámara en vivo en pausa"}
                </p>
                <p className="text-[11px] text-zinc-400 leading-relaxed max-w-xs mx-auto">
                  {errorCamara ||
                    "Pulsa el botón rojo de abajo para abrir tu cámara y leer cualquier etiqueta QR."}
                </p>
                {contextoSeguro && (
                  <button
                    type="button"
                    onClick={() => void iniciarCamaraEnVivo()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    <Video className="w-3.5 h-3.5" />
                    Reintentar cámara en vivo
                  </button>
                )}
              </div>
            )}

            {camaraActiva && (
              <button
                type="button"
                onClick={detenerCamara}
                title="Pausar video"
                className="absolute top-2.5 right-2.5 p-2 rounded-xl bg-black/60 text-white hover:bg-black/80 cursor-pointer"
              >
                <VideoOff className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Botón grande de Cámara / Foto nativo (100% compatible con HTTP local y cualquier celular) */}
          <label className="w-full py-3 px-4 rounded-xl bg-[#E00010] hover:bg-[#B8000D] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer shadow-xs">
            <Camera className="w-4 h-4" />
            <span>Abrir Cámara / Foto y Leer QR (Funciona en Local)</span>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={manejarFotoArchivo}
              className="hidden"
            />
          </label>

          {/* Mensajes de estado */}
          {buscando && (
            <div className="p-2.5 rounded-xl bg-zinc-100 text-xs text-zinc-700 flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#E00010]" />
              <span>Identificando artículo en el catálogo…</span>
            </div>
          )}

          {exitoTxt && (
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{exitoTxt}</span>
            </div>
          )}

          {fichaOffline && (
            <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-extrabold text-zinc-900">
                  {fichaOffline.codigo_base}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                  Stock local: {fichaOffline.stock_visible} {fichaOffline.unidad}
                </span>
              </div>
              <p className="font-semibold text-zinc-800">
                {fichaOffline.descripcion}
              </p>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-600">
                {fichaOffline.ubicacion_visible && (
                  <span className="inline-flex items-center gap-1 text-blue-700 font-semibold">
                    <MapPin className="w-3 h-3" />
                    {fichaOffline.ubicacion_visible}
                  </span>
                )}
                {Number(fichaOffline.precio_ref) > 0 && (
                  <span className="font-bold text-zinc-800">
                    Precio ref: ${Number(fichaOffline.precio_ref).toFixed(2)}
                  </span>
                )}
              </div>
            </div>
          )}

          {errorEscaneo && (
            <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorEscaneo}</span>
            </div>
          )}

          {/* Entrada rápida manual / pistola USB-Bluetooth */}
          <form onSubmit={buscarManualSubmit} className="pt-1 border-t border-zinc-100 space-y-1.5">
            <label className="block text-[11px] font-semibold text-zinc-500">
              O escribe el código / escanea con pistola USB-Bluetooth:
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={codigoManual}
                  onChange={(e) => setCodigoManual(e.target.value)}
                  placeholder="Ej. MOT061 o URL escaneada…"
                  className="w-full pl-8 pr-3 py-2 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                />
              </div>
              <button
                type="submit"
                disabled={buscando || !codigoManual.trim()}
                className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 disabled:opacity-45 text-white text-xs font-bold cursor-pointer"
              >
                Buscar
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
