"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { AlmacenBasico, ArticuloBusqueda } from "@/modules/inventario/types";
import type { ClienteRow } from "@/modules/clientes/types";
import { registrarMovimientoCarritoAction } from "@/modules/movimientos/actions";
import {
  ESPEJO_OFFLINE_VERSION,
  eliminarMovimientoOffline,
  guardarEspejoOffline,
  listarColaMovimientosOffline,
  marcarErrorMovimientoOffline,
  obtenerMetaOffline,
  type MovimientoOfflinePendiente,
} from "@/lib/offline-db";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface OfflineContextValue {
  enLinea: boolean;
  ultimoSync: string | null;
  totalArticulosCache: number;
  sincronizandoEspejo: boolean;
  colaPendiente: MovimientoOfflinePendiente[];
  sincronizandoCola: boolean;
  ultimoAvisoSync: string | null;
  puedeInstalarPwa: boolean;
  esIosNoInstalada: boolean;
  estaInstalada: boolean;
  instalarPwa: () => Promise<void>;
  sincronizarEspejoAhora: () => Promise<void>;
  sincronizarColaAhora: () => Promise<{ enviados: number; errores: number }>;
  recargarCola: () => Promise<void>;
  descartarMovimientoCola: (idLocal: string) => Promise<void>;
  limpiarAvisoSync: () => void;
}

const OfflineContext = createContext<OfflineContextValue | null>(null);

const INTERVALO_SYNC_MS = 3 * 60 * 1000; // 3 minutos
const RUTAS_CRITICAS_OFFLINE = ["/", "/movimientos", "/presupuestos"] as const;

export function OfflineProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [enLinea, setEnLinea] = useState(true);
  const [ultimoSync, setUltimoSync] = useState<string | null>(null);
  const [totalArticulosCache, setTotalArticulosCache] = useState(0);
  const [sincronizandoEspejo, setSincronizandoEspejo] = useState(false);

  const [colaPendiente, setColaPendiente] = useState<MovimientoOfflinePendiente[]>([]);
  const [sincronizandoCola, setSincronizandoCola] = useState(false);
  const [ultimoAvisoSync, setUltimoAvisoSync] = useState<string | null>(null);

  const [promptInstalacion, setPromptInstalacion] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [estaInstalada, setEstaInstalada] = useState(false);
  const [esIosNoInstalada, setEsIosNoInstalada] = useState(false);

  const syncColaLockRef = useRef(false);
  const syncEspejoLockRef = useRef(false);

  const recargarCola = useCallback(async () => {
    const lista = await listarColaMovimientosOffline();
    setColaPendiente(lista);
  }, []);

  const sincronizarEspejoAhora = useCallback(async () => {
    if (
      typeof navigator !== "undefined" &&
      !navigator.onLine
    ) {
      return;
    }
    if (syncEspejoLockRef.current) return;
    syncEspejoLockRef.current = true;
    setSincronizandoEspejo(true);
    try {
      const supabase = createClient();
      const [artRes, ivaRes, almRes, cliRes, cfgRes] = await Promise.all([
        supabase.rpc("buscar_articulos", {
          p_termino: "",
          p_estado: "todos",
          p_limite: 5000,
          p_orden: "frecuencia",
        }),
        supabase
          .from("articulos")
          .select("id, aplica_iva")
          .eq("activo", true)
          .limit(5000),
        supabase
          .from("almacenes")
          .select("id, codigo, nombre, sede")
          .eq("activo", true)
          .order("codigo"),
        supabase
          .from("clientes")
          .select("id, rif_cedula, nombre, telefono, ciudad, direccion, activo, creado_en")
          .eq("activo", true)
          .order("nombre")
          .limit(5000),
        supabase
          .from("configuracion_fiscal")
          .select("tasa_bcv, fecha_lista_precios")
          .eq("id", 1)
          .maybeSingle(),
      ]);

      const mapaIva = new Map<string, boolean>(
        ((ivaRes.data ?? []) as { id: string; aplica_iva: boolean }[]).map((r) => [
          r.id,
          Boolean(r.aplica_iva),
        ])
      );

      const articulos = ((artRes.data ?? []) as unknown as ArticuloBusqueda[]).map(
        (a) => ({
          ...a,
          aplica_iva: mapaIva.get(a.id) ?? Boolean(a.aplica_iva),
        })
      );
      const almacenes = (almRes.data ?? []) as AlmacenBasico[];
      const clientes = (cliRes.data ?? []) as ClienteRow[];
      const tasaBcv = Number(cfgRes.data?.tasa_bcv) || 0;
      const fechaListaPrecios = cfgRes.data?.fecha_lista_precios ?? "";

      if (articulos.length > 0 || almacenes.length > 0) {
        await guardarEspejoOffline({
          articulos,
          almacenes,
          clientes,
          tasaBcv,
          fechaListaPrecios,
        });
        const meta = await obtenerMetaOffline();
        setUltimoSync(meta.ultimoSyncIso);
        setTotalArticulosCache(meta.totalArticulos);
      }
    } catch {
      // Silencioso si no hay sesión o red
    } finally {
      syncEspejoLockRef.current = false;
      setSincronizandoEspejo(false);
    }
  }, []);

  const sincronizarColaAhora = useCallback(async (): Promise<{
    enviados: number;
    errores: number;
  }> => {
    if (syncColaLockRef.current) return { enviados: 0, errores: 0 };
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      return { enviados: 0, errores: 0 };
    }

    const pendientes = await listarColaMovimientosOffline();
    if (pendientes.length === 0) return { enviados: 0, errores: 0 };

    syncColaLockRef.current = true;
    setSincronizandoCola(true);
    let enviados = 0;
    let errores = 0;

    try {
      for (const item of pendientes) {
        try {
          const res = await registrarMovimientoCarritoAction(item.payload);
          if (res?.error) {
            errores++;
            await marcarErrorMovimientoOffline(item.idLocal, res.error);
          } else {
            enviados++;
            await eliminarMovimientoOffline(item.idLocal);
          }
        } catch (err) {
          errores++;
          const msg =
            err instanceof Error ? err.message : "Error de conexión al sincronizar.";
          await marcarErrorMovimientoOffline(item.idLocal, msg);
        }
      }

      await recargarCola();
      if (enviados > 0) {
        setUltimoAvisoSync(
          `Se sincronizaron ${enviados} movimiento(s) offline con la nube.` +
            (errores > 0 ? ` (${errores} con error por revisar).` : "")
        );
        void sincronizarEspejoAhora();
        router.refresh();
      } else if (errores > 0) {
        setUltimoAvisoSync(
          `No se pudieron enviar ${errores} movimiento(s) pendientes. Revisa el detalle en Movimientos.`
        );
      }
    } finally {
      syncColaLockRef.current = false;
      setSincronizandoCola(false);
    }

    return { enviados, errores };
  }, [recargarCola, sincronizarEspejoAhora, router]);

  const descartarMovimientoCola = useCallback(
    async (idLocal: string) => {
      await eliminarMovimientoOffline(idLocal);
      await recargarCola();
    },
    [recargarCola]
  );

  const instalarPwa = useCallback(async () => {
    if (!promptInstalacion) return;
    await promptInstalacion.prompt();
    const choice = await promptInstalacion.userChoice;
    if (choice.outcome === "accepted") {
      setPromptInstalacion(null);
      setEstaInstalada(true);
    }
  }, [promptInstalacion]);

  // Inicialización de PWA, detección de red y caché offline (siempre mediante callbacks/async)
  useEffect(() => {
    let cancelado = false;

    async function inicializar() {
      if (typeof navigator !== "undefined") {
        setEnLinea(navigator.onLine);
      }

      // Detectar si ya corre instalada (standalone) o si es Safari iOS
      if (typeof window !== "undefined") {
        const isStandalone =
          window.matchMedia?.("(display-mode: standalone)")?.matches ||
          (window.navigator as Navigator & { standalone?: boolean }).standalone === true ||
          document.referrer.startsWith("android-app://");
        setEstaInstalada(Boolean(isStandalone));

        const ua = window.navigator.userAgent.toLowerCase();
        const esIos = /iphone|ipad|ipod/.test(ua);
        setEsIosNoInstalada(esIos && !isStandalone);

        // Registrar Service Worker
        if (
          "serviceWorker" in navigator &&
          (window.isSecureContext || window.location.hostname === "localhost")
        ) {
          try {
            await navigator.serviceWorker.register("/sw.js", { scope: "/" });
          } catch {
            // Ignorar fallo de registro SW
          }
        }
      }

      const [meta, cola] = await Promise.all([
        obtenerMetaOffline(),
        listarColaMovimientosOffline(),
      ]);
      if (cancelado) return;

      setUltimoSync(meta.ultimoSyncIso);
      setTotalArticulosCache(meta.totalArticulos);
      setColaPendiente(cola);

      const requierePrecargaCompleta =
        !meta.ultimoSyncIso ||
        (meta.espejoVersion ?? 0) < ESPEJO_OFFLINE_VERSION ||
        Date.now() - new Date(meta.ultimoSyncIso).getTime() > INTERVALO_SYNC_MS ||
        meta.totalArticulos === 0;

      if (requierePrecargaCompleta && navigator.onLine) {
        await sincronizarEspejoAhora();
      }

      if (typeof window !== "undefined" && navigator.onLine) {
        for (const ruta of RUTAS_CRITICAS_OFFLINE) {
          router.prefetch(ruta);
        }
        if (
          window.sessionStorage.getItem("offline_rutas_precargadas_v2") !== "1"
        ) {
          window.sessionStorage.setItem("offline_rutas_precargadas_v2", "1");
          void Promise.allSettled(
            RUTAS_CRITICAS_OFFLINE.map((ruta) =>
              fetch(ruta, {
                credentials: "same-origin",
                headers: { "x-offline-warm": "1" },
              })
            )
          );
        }
      }

      if (cola.length > 0 && navigator.onLine) {
        await sincronizarColaAhora();
      }
    }

    const timer = setTimeout(() => {
      void inicializar();
    }, 80);

    const alConectar = () => {
      setEnLinea(true);
      void sincronizarColaAhora();
      void sincronizarEspejoAhora();
    };
    const alDesconectar = () => {
      setEnLinea(false);
    };
    const alAntesInstalar = (e: Event) => {
      e.preventDefault();
      setPromptInstalacion(e as BeforeInstallPromptEvent);
    };
    const alInstalada = () => {
      setPromptInstalacion(null);
      setEstaInstalada(true);
    };

    window.addEventListener("online", alConectar);
    window.addEventListener("offline", alDesconectar);
    window.addEventListener("beforeinstallprompt", alAntesInstalar);
    window.addEventListener("appinstalled", alInstalada);

    return () => {
      cancelado = true;
      clearTimeout(timer);
      window.removeEventListener("online", alConectar);
      window.removeEventListener("offline", alDesconectar);
      window.removeEventListener("beforeinstallprompt", alAntesInstalar);
      window.removeEventListener("appinstalled", alInstalada);
    };
  }, [sincronizarEspejoAhora, sincronizarColaAhora, router]);

  return (
    <OfflineContext.Provider
      value={{
        enLinea,
        ultimoSync,
        totalArticulosCache,
        sincronizandoEspejo,
        colaPendiente,
        sincronizandoCola,
        ultimoAvisoSync,
        puedeInstalarPwa: Boolean(promptInstalacion) && !estaInstalada,
        esIosNoInstalada,
        estaInstalada,
        instalarPwa,
        sincronizarEspejoAhora,
        sincronizarColaAhora,
        recargarCola,
        descartarMovimientoCola,
        limpiarAvisoSync: () => setUltimoAvisoSync(null),
      }}
    >
      {children}
    </OfflineContext.Provider>
  );
}

const FALLBACK_OFFLINE: OfflineContextValue = {
  enLinea: true,
  ultimoSync: null,
  totalArticulosCache: 0,
  sincronizandoEspejo: false,
  colaPendiente: [],
  sincronizandoCola: false,
  ultimoAvisoSync: null,
  puedeInstalarPwa: false,
  esIosNoInstalada: false,
  estaInstalada: false,
  instalarPwa: async () => {},
  sincronizarEspejoAhora: async () => {},
  sincronizarColaAhora: async () => ({ enviados: 0, errores: 0 }),
  recargarCola: async () => {},
  descartarMovimientoCola: async () => {},
  limpiarAvisoSync: () => {},
};

export function useOffline(): OfflineContextValue {
  const ctx = useContext(OfflineContext);
  return ctx ?? FALLBACK_OFFLINE;
}
