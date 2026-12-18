"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Search,
  ShoppingCart,
  Users,
  BarChart3,
  Upload,
  LogOut,
  ShieldCheck,
  Calculator,
  ClipboardList,
  Scale,
  UserCog,
  Tag,
  QrCode,
  Menu,
  X,
  Grid2x2,
  Sun,
  Moon,
  Monitor,
  WifiOff,
  RefreshCw,
  Download,
  Share,
  CheckCircle2,
  CloudUpload,
  ScrollText,
  CircleHelp,
  HardDriveDownload,
  KeyRound,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { desbloquearAudioEscaneo } from "@/lib/sonido-escaner";
import type { SesionUsuario } from "@/lib/auth";
import { tieneAccesoModulo, type ModuloId } from "@/lib/permisos";
import { etiquetaSedeCorta } from "@/lib/sedes";
import { OnboardingTutorialModal } from "@/modules/ayuda/components/OnboardingTutorialModal";
import { EscanerQRModal } from "./EscanerQRModal";
import { OfflineProvider, useOffline } from "./OfflineProvider";
import { useTheme } from "./ThemeProvider";
import { EMPRESA } from "@/lib/empresa";

const SUB_NOOP = () => () => {};
let clienteAppAhoraMs = 0;
function obtenerAppAhoraMs(): number {
  if (!clienteAppAhoraMs && typeof window !== "undefined") {
    clienteAppAhoraMs = Date.now();
  }
  return clienteAppAhoraMs;
}

const ETIQUETA_ROL: Record<string, string> = {
  admin: "Administrador",
  almacenista: "Almacenista",
  consulta: "Consulta / Ventas",
};

interface AppShellProps {
  sesion: SesionUsuario;
  children: React.ReactNode;
}

export function AppShell({ sesion, children }: AppShellProps) {
  return (
    <OfflineProvider>
      <AppShellInner sesion={sesion}>{children}</AppShellInner>
    </OfflineProvider>
  );
}

function AppShellInner({ sesion, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const rolTexto = ETIQUETA_ROL[sesion.rol] ?? "Consulta";
  const esEntornoPruebas = process.env.NEXT_PUBLIC_ENTORNO === "pruebas";

  useEffect(() => {
    const supabase = createClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        router.push("/actualizar-clave?verificado=1");
      }
    });
    return () => subscription.unsubscribe();
  }, [router]);

  const [escanerAbierto, setEscanerAbierto] = useState(false);
  const [drawerMovilAbierto, setDrawerMovilAbierto] = useState(false);
  const [modalIosAbierto, setModalIosAbierto] = useState(false);
  const [avisoRespaldoCerrado, setAvisoRespaldoCerrado] = useState(false);

  const ahoraAppMs = useSyncExternalStore(
    SUB_NOOP,
    obtenerAppAhoraMs,
    () => 0
  );

  const infoRecordatorioRespaldo = useMemo(() => {
    if (!sesion.esAdmin || !ahoraAppMs || avisoRespaldoCerrado) {
      return null;
    }
    if (
      typeof window !== "undefined" &&
      window.sessionStorage.getItem("aviso_respaldo_oculto") === "1"
    ) {
      return null;
    }
    if (!sesion.ultimoRespaldoEn) {
      return {
        texto:
          "Aún no has descargado un respaldo completo del sistema. Te recomendamos generar una copia JSON (SHA-256) y Excel en Importar → Respaldos.",
      };
    }
    const dias = Math.floor(
      (ahoraAppMs - new Date(sesion.ultimoRespaldoEn).getTime()) / 86_400_000
    );
    if (dias >= 7) {
      return {
        texto: `Han pasado ${dias} días desde tu último respaldo completo. Conviene descargar una copia actualizada en Importar → Respaldos.`,
      };
    }
    return null;
  }, [sesion.esAdmin, sesion.ultimoRespaldoEn, ahoraAppMs, avisoRespaldoCerrado]);

  function ocultarAvisoRespaldo() {
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem("aviso_respaldo_oculto", "1");
    }
    setAvisoRespaldoCerrado(true);
  }

  const { mode, cycleMode } = useTheme();
  const {
    enLinea,
    totalArticulosCache,
    colaPendiente,
    sincronizandoCola,
    ultimoAvisoSync,
    puedeInstalarPwa,
    esIosNoInstalada,
    instalarPwa,
    sincronizarColaAhora,
    limpiarAvisoSync,
  } = useOffline();

  const IconoTema = mode === "dark" ? Moon : mode === "light" ? Sun : Monitor;
  const etiquetaTema =
    mode === "dark" ? "Oscuro" : mode === "light" ? "Claro" : "Auto";

  const puedeVer = (mod: ModuloId) =>
    tieneAccesoModulo(sesion.rol, sesion.modulosPermitidos, mod);

  const enInventario =
    pathname === "/" ||
    (pathname.startsWith("/inventario") &&
      !pathname.startsWith("/inventario/importar"));
  const enImportar = pathname.startsWith("/inventario/importar");
  const enPresupuestos = pathname.startsWith("/presupuestos");
  const enMovimientos = pathname.startsWith("/movimientos");
  const enEtiquetas = pathname.startsWith("/etiquetas");
  const enClientes = pathname.startsWith("/clientes");
  const enSolicitudes = pathname.startsWith("/solicitudes");
  const enReportes = pathname.startsWith("/reportes");
  const enConciliacion = pathname.startsWith("/conciliacion");
  const enUsuarios = pathname.startsWith("/usuarios");
  const enAuditoria = pathname.startsWith("/auditoria");
  const enAyuda = pathname.startsWith("/ayuda");

  const navDesktop = [
    {
      id: "inventario" as ModuloId,
      href: "/",
      activo: enInventario,
      label: "Inventario",
      Icono: Search,
      visible: true,
    },
    {
      id: "movimientos" as ModuloId,
      href: "/movimientos",
      activo: enMovimientos,
      label: "Movimientos",
      Icono: ShoppingCart,
      visible: puedeVer("movimientos"),
    },
    {
      id: "etiquetas" as ModuloId,
      href: "/etiquetas",
      activo: enEtiquetas,
      label: "Etiquetas",
      Icono: Tag,
      visible: puedeVer("etiquetas"),
    },
    {
      id: "clientes" as ModuloId,
      href: "/clientes",
      activo: enClientes,
      label: "Clientes",
      Icono: Users,
      visible: puedeVer("clientes"),
    },
    {
      id: "presupuestos" as ModuloId,
      href: "/presupuestos",
      activo: enPresupuestos,
      label: "Presupuestos",
      Icono: Calculator,
      visible: puedeVer("presupuestos"),
    },
    {
      id: "solicitudes" as ModuloId,
      href: "/solicitudes",
      activo: enSolicitudes,
      label: "Solicitudes",
      Icono: ClipboardList,
      visible: puedeVer("solicitudes"),
    },
    {
      id: "reportes" as ModuloId,
      href: "/reportes",
      activo: enReportes,
      label: "Reportes",
      Icono: BarChart3,
      visible: puedeVer("reportes"),
    },
    {
      id: "conciliacion" as ModuloId,
      href: "/conciliacion",
      activo: enConciliacion,
      label: "Profit 2K8",
      Icono: Scale,
      visible: puedeVer("conciliacion"),
    },
    {
      id: "importar" as ModuloId,
      href: "/inventario/importar",
      activo: enImportar,
      label: "Importar",
      Icono: Upload,
      visible: puedeVer("importar"),
    },
  ].filter((x) => x.visible);

  return (
    <div className="min-h-screen flex flex-col pb-24 md:pb-8 bg-[#f4f4f5]">
      <header className="sticky top-0 z-30 bg-white border-b border-zinc-200 shadow-2xs">
        {/* Fila superior: Logo destacado + Escáner QR + Tema + Instalar + Usuario */}
        <div className="max-w-7xl mx-auto px-3 sm:px-5 h-16 sm:h-[70px] flex items-center justify-between gap-2.5">
          <Link href="/" className="flex items-center gap-2.5 sm:gap-3 shrink-0 group min-w-0">
            <Image
              src="/logo.png"
              alt={EMPRESA.nombre}
              width={48}
              height={48}
              className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl object-contain shrink-0"
              priority
            />
            <div className="leading-tight min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-base sm:text-lg font-extrabold tracking-tight text-zinc-900 group-hover:text-[#E00010] transition">
                  {EMPRESA.nombre}
                </p>
                {esEntornoPruebas && (
                  <span
                    title="Conectado a base de datos de pruebas (Base de datos de pruebas)"
                    className="px-2 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-[10px] font-extrabold text-amber-900 tracking-wide"
                  >
                    PRUEBAS
                  </span>
                )}
              </div>
              <p className="text-[11px] sm:text-xs text-zinc-500 font-medium truncate">
                Sistema de Inventario y Despachos
              </p>
            </div>
          </Link>

          {/* Controles Móvil (< md): Tema + QR + Menú */}
          <div className="flex md:hidden items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={cycleMode}
              title={`Tema: ${etiquetaTema}`}
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-zinc-200 bg-white text-zinc-700 cursor-pointer"
            >
              <IconoTema className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                desbloquearAudioEscaneo();
                setEscanerAbierto(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#E00010] text-white text-xs font-bold shadow-xs cursor-pointer"
            >
              <QrCode className="w-4 h-4" />
              <span>QR</span>
            </button>
            <button
              type="button"
              onClick={() => setDrawerMovilAbierto(true)}
              aria-label="Abrir menú completo"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 bg-white text-zinc-800 text-xs font-semibold cursor-pointer"
            >
              <Menu className="w-4 h-4" />
              <span>Menú</span>
            </button>
          </div>

          {/* Controles Desktop (>= md) */}
          <div className="hidden md:flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                desbloquearAudioEscaneo();
                setEscanerAbierto(true);
              }}
              title="Escanear código QR de estante (cámara o pistola lectora)"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-900 hover:bg-[#E00010] text-white text-xs font-bold transition cursor-pointer"
            >
              <QrCode className="w-4 h-4" />
              <span>Escanear QR</span>
            </button>

            {(puedeInstalarPwa || esIosNoInstalada) && (
              <button
                type="button"
                onClick={() =>
                  puedeInstalarPwa ? void instalarPwa() : setModalIosAbierto(true)
                }
                title="Instalar aplicación en este equipo o teléfono"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold hover:opacity-90 transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Instalar App</span>
              </button>
            )}

            <button
              type="button"
              onClick={cycleMode}
              title={`Cambiar apariencia (Actual: ${etiquetaTema})`}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-700 hover:border-zinc-400 transition cursor-pointer"
            >
              <IconoTema className="w-4 h-4 text-[#E00010]" />
              <span className="hidden lg:inline">{etiquetaTema}</span>
            </button>

            <Link
              href="/ayuda"
              title="Centro de Ayuda ABC, Preguntas Frecuentes y Seguridad"
              className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-semibold transition ${
                enAyuda
                  ? "border-[#E00010] bg-red-50 text-[#E00010]"
                  : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400 hover:bg-zinc-50"
              }`}
            >
              <CircleHelp className="w-4 h-4 text-[#E00010]" />
              <span className="hidden lg:inline">Ayuda</span>
            </Link>

            {sesion.esAdmin && (
              <>
                <Link
                  href="/auditoria"
                  title="Bitácora de Auditoría Inalterable (solo lectura)"
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition ${
                    enAuditoria
                      ? "border-[#E00010] bg-red-50 text-[#E00010]"
                      : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400 hover:bg-zinc-50"
                  }`}
                >
                  <ScrollText className="w-4 h-4 text-[#E00010]" />
                  <span>Auditoría</span>
                </Link>
                <Link
                  href="/usuarios"
                  title="Administrar usuarios, roles y permisos"
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition ${
                    enUsuarios
                      ? "border-[#E00010] bg-red-50 text-[#E00010]"
                      : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400 hover:bg-zinc-50"
                  }`}
                >
                  <UserCog className="w-4 h-4 text-[#E00010]" />
                  <span>Usuarios</span>
                </Link>
              </>
            )}

            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-zinc-100 border border-zinc-200/70 text-xs text-zinc-700 whitespace-nowrap">
              <ShieldCheck className="w-4 h-4 text-[#E00010] shrink-0" />
              <span className="font-semibold max-w-[140px] truncate">
                {sesion.nombre}
              </span>
              <span className="text-zinc-400">·</span>
              <span className="text-zinc-500 font-medium">{rolTexto}</span>
              <span className="px-1.5 py-0.5 rounded bg-zinc-200/80 text-[10px] font-bold text-zinc-800">
                {etiquetaSedeCorta(sesion.sedeAsignada)}
              </span>
            </div>

            <Link
              href="/actualizar-clave"
              title={`Cambiar contraseña con verificación por correo (${sesion.email})`}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-700 hover:border-[#E00010] hover:text-[#E00010] transition"
            >
              <KeyRound className="w-3.5 h-3.5 text-[#E00010]" />
              <span className="hidden xl:inline">Clave</span>
            </Link>

            <form action="/auth/signout" method="post">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 hover:border-[#E00010] hover:text-[#E00010] transition cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Salir</span>
              </button>
            </form>
          </div>
        </div>

        {/* Fila inferior (Desktop): Barra de navegación amplia y cómoda */}
        <div className="hidden md:block bg-zinc-50/90 border-t border-zinc-200/80">
          <nav className="max-w-7xl mx-auto px-3 sm:px-5 py-2 flex flex-wrap items-center gap-1.5">
            {navDesktop.map((item) => {
              const Icono = item.Icono;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-[13px] font-semibold whitespace-nowrap transition ${
                    item.activo
                      ? "bg-[#E00010] text-white shadow-xs"
                      : "text-zinc-700 hover:bg-white hover:text-zinc-950 hover:shadow-2xs border border-transparent hover:border-zinc-200"
                  }`}
                >
                  <Icono className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Banners dinámicos de Modo Offline, Sincronización y Recordatorio de Respaldo */}
      {(!enLinea ||
        colaPendiente.length > 0 ||
        ultimoAvisoSync ||
        infoRecordatorioRespaldo) && (
        <div className="max-w-7xl w-full mx-auto px-3 sm:px-5 pt-3 space-y-2">
          {infoRecordatorioRespaldo && !enImportar && (
            <div className="p-3 rounded-xl bg-amber-50/90 border border-amber-200 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-medium">
                <HardDriveDownload className="w-4 h-4 text-amber-700 shrink-0" />
                {infoRecordatorioRespaldo.texto}
              </span>
              <div className="flex items-center gap-2 ml-auto">
                <Link
                  href="/inventario/importar#respaldos"
                  className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-[#E00010] text-white text-[11px] font-bold transition"
                >
                  Ir a respaldar
                </Link>
                <button
                  type="button"
                  onClick={ocultarAvisoRespaldo}
                  aria-label="Cerrar recordatorio por hoy"
                  className="p-1 text-amber-700 hover:text-amber-950 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
          {!enLinea && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-semibold">
                <WifiOff className="w-4 h-4 shrink-0" />
                Modo Offline activo · Buscador, escáner QR y Carrito disponibles usando copia local ({totalArticulosCache} artículos).
              </span>
            </div>
          )}

          {colaPendiente.length > 0 && (
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-semibold">
                <CloudUpload className="w-4 h-4 shrink-0" />
                Tienes {colaPendiente.length} movimiento(s) guardados en cola offline{" "}
                {enLinea ? "listos para subir." : "(se enviarán automáticamente al volver la señal)."}
              </span>
              {enLinea && (
                <button
                  type="button"
                  disabled={sincronizandoCola}
                  onClick={() => void sincronizarColaAhora()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E00010] text-white font-bold text-[11px] cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${sincronizandoCola ? "animate-spin" : ""}`}
                  />
                  <span>
                    {sincronizandoCola ? "Sincronizando…" : "Sincronizar ahora"}
                  </span>
                </button>
              )}
            </div>
          )}

          {ultimoAvisoSync && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {ultimoAvisoSync}
              </span>
              <button type="button" onClick={limpiarAvisoSync} className="cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-5 py-4 sm:py-6">
        {children}
      </main>

      {/* Barra fija inferior en móvil optimizada para pulgar (con botón central Escanear QR) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-xs border-t border-zinc-200 px-1 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] grid grid-cols-5 items-end gap-0.5 text-[10px]">
        <Link
          href="/"
          className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-lg ${
            enInventario ? "text-[#E00010] font-bold" : "text-zinc-500"
          }`}
        >
          <Search className="w-5 h-5" />
          <span>Buscar</span>
        </Link>

        {puedeVer("movimientos") ? (
          <Link
            href="/movimientos"
            className={`relative flex flex-col items-center justify-center gap-0.5 py-1 rounded-lg ${
              enMovimientos ? "text-[#E00010] font-bold" : "text-zinc-500"
            }`}
          >
            <ShoppingCart className="w-5 h-5" />
            <span>Carrito</span>
            {colaPendiente.length > 0 && (
              <span className="absolute top-0.5 right-3 w-2 h-2 rounded-full bg-amber-500" />
            )}
          </Link>
        ) : (
          <Link
            href={puedeVer("presupuestos") ? "/presupuestos" : "/"}
            className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-lg ${
              enPresupuestos ? "text-[#E00010] font-bold" : "text-zinc-500"
            }`}
          >
            <Calculator className="w-5 h-5" />
            <span>Precios</span>
          </Link>
        )}

        {/* Botón central flotante Escanear QR */}
        <button
          type="button"
          onClick={() => setEscanerAbierto(true)}
          className="flex flex-col items-center justify-center -mt-4 cursor-pointer"
        >
          <span className="w-12 h-12 rounded-2xl bg-[#E00010] text-white shadow-md flex items-center justify-center border-2 border-white">
            <QrCode className="w-6 h-6" />
          </span>
          <span className="text-[10px] font-bold text-[#E00010] mt-0.5">
            Escanear
          </span>
        </button>

        {puedeVer("etiquetas") ? (
          <Link
            href="/etiquetas"
            className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-lg ${
              enEtiquetas ? "text-[#E00010] font-bold" : "text-zinc-500"
            }`}
          >
            <Tag className="w-5 h-5" />
            <span>Etiquetas</span>
          </Link>
        ) : (
          <Link
            href={puedeVer("reportes") ? "/reportes" : "/clientes"}
            className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-lg ${
              enReportes ? "text-[#E00010] font-bold" : "text-zinc-500"
            }`}
          >
            <BarChart3 className="w-5 h-5" />
            <span>Reportes</span>
          </Link>
        )}

        <button
          type="button"
          onClick={() => setDrawerMovilAbierto(true)}
          className="flex flex-col items-center justify-center gap-0.5 py-1 rounded-lg text-zinc-600 cursor-pointer"
        >
          <Grid2x2 className="w-5 h-5" />
          <span>Más</span>
        </button>
      </nav>

      {/* Drawer / Menú Completo Móvil */}
      {drawerMovilAbierto && (
        <div className="md:hidden fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex justify-end">
          <div
            className="flex-1"
            onClick={() => setDrawerMovilAbierto(false)}
          />
          <div className="w-[84%] max-w-xs bg-white h-full shadow-2xl flex flex-col overflow-hidden">
            <div className="p-4 border-b border-zinc-200 flex items-center justify-between bg-zinc-50">
              <div className="flex items-center gap-2.5 min-w-0">
                <ShieldCheck className="w-5 h-5 text-[#E00010] shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-zinc-900 truncate">
                    {sesion.nombre}
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    {rolTexto} · Sede {etiquetaSedeCorta(sesion.sedeAsignada)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerMovilAbierto(false)}
                className="p-2 rounded-xl border border-zinc-200 bg-white text-zinc-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              <button
                type="button"
                onClick={() => {
                  setDrawerMovilAbierto(false);
                  setEscanerAbierto(true);
                }}
                className="w-full flex items-center gap-3 px-3.5 py-3 rounded-xl bg-zinc-900 text-white text-xs font-bold cursor-pointer"
              >
                <QrCode className="w-4 h-4 text-[#E00010]" />
                <span>Escanear QR de Estante</span>
              </button>

              {(puedeInstalarPwa || esIosNoInstalada) && (
                <button
                  type="button"
                  onClick={() => {
                    setDrawerMovilAbierto(false);
                    if (puedeInstalarPwa) void instalarPwa();
                    else setModalIosAbierto(true);
                  }}
                  className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold cursor-pointer"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>Instalar como App en el teléfono</span>
                </button>
              )}

              <button
                type="button"
                onClick={cycleMode}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-800 cursor-pointer"
              >
                <span className="flex items-center gap-3">
                  <IconoTema className="w-4 h-4 text-[#E00010]" />
                  <span>Apariencia</span>
                </span>
                <span className="text-[11px] text-zinc-500">{etiquetaTema}</span>
              </button>

              <div className="pt-1 border-t border-zinc-100 space-y-1">
                {navDesktop.map((item) => {
                  const Icono = item.Icono;
                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      onClick={() => setDrawerMovilAbierto(false)}
                      className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition ${
                        item.activo
                          ? "bg-[#E00010] text-white"
                          : "text-zinc-800 hover:bg-zinc-100"
                      }`}
                    >
                      <Icono className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>

              {puedeVer("etiquetas") && (
                <Link
                  href="/etiquetas?tab=estantes"
                  onClick={() => setDrawerMovilAbierto(false)}
                  className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-zinc-800 hover:bg-zinc-100"
                >
                  <QrCode className="w-4 h-4 shrink-0 text-[#E00010]" />
                  <span>Calcomanías de Estantes (QR)</span>
                </Link>
              )}

              <Link
                href="/ayuda"
                onClick={() => setDrawerMovilAbierto(false)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition ${
                  enAyuda
                    ? "bg-[#E00010] text-white"
                    : "text-zinc-800 hover:bg-zinc-100"
                }`}
              >
                <CircleHelp className="w-4 h-4 shrink-0 text-[#E00010]" />
                <span>Ayuda ABC, Seguridad y Tutorial</span>
              </Link>

              <Link
                href="/actualizar-clave"
                onClick={() => setDrawerMovilAbierto(false)}
                className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-zinc-800 hover:bg-zinc-100"
              >
                <KeyRound className="w-4 h-4 shrink-0 text-[#E00010]" />
                <span>Cambiar contraseña (verificación por correo)</span>
              </Link>

              {sesion.esAdmin && (
                <>
                  <Link
                    href="/auditoria"
                    onClick={() => setDrawerMovilAbierto(false)}
                    className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition ${
                      enAuditoria
                        ? "bg-[#E00010] text-white"
                        : "text-zinc-800 hover:bg-zinc-100"
                    }`}
                  >
                    <ScrollText className="w-4 h-4 shrink-0 text-[#E00010]" />
                    <span>Auditoría Inalterable</span>
                  </Link>
                  <Link
                    href="/usuarios"
                    onClick={() => setDrawerMovilAbierto(false)}
                    className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition ${
                      enUsuarios
                        ? "bg-[#E00010] text-white"
                        : "text-zinc-800 hover:bg-zinc-100"
                    }`}
                  >
                    <UserCog className="w-4 h-4 shrink-0 text-[#E00010]" />
                    <span>Administrar Usuarios y Roles</span>
                  </Link>
                </>
              )}
            </div>

            <div className="p-3 border-t border-zinc-200 bg-zinc-50">
              <Link
              href="/actualizar-clave"
              title={`Cambiar contraseña con verificación por correo (${sesion.email})`}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-700 hover:border-[#E00010] hover:text-[#E00010] transition"
            >
              <KeyRound className="w-3.5 h-3.5 text-[#E00010]" />
              <span className="hidden xl:inline">Clave</span>
            </Link>

            <form action="/auth/signout" method="post">
                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-xl border border-zinc-300 bg-white text-xs font-bold text-zinc-700 hover:text-[#E00010] hover:border-[#E00010] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Cerrar sesión</span>
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Guía rápida de instalación en iPhone/iPad (Safari) */}
      {modalIosAbierto && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white border border-zinc-200 rounded-2xl max-w-sm w-full p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-zinc-900">
                Instalar en iPhone / iPad
              </h3>
              <button
                type="button"
                onClick={() => setModalIosAbierto(false)}
                className="p-1.5 rounded-lg border border-zinc-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="text-xs text-zinc-700 space-y-2 list-decimal pl-4">
              <li>
                Pulsa el botón <strong className="inline-flex items-center gap-1"><Share className="w-3.5 h-3.5 inline" /> Compartir</strong> en la barra inferior de Safari.
              </li>
              <li>
                Desliza y selecciona <strong>&quot;Agregar a pantalla de inicio&quot;</strong>.
              </li>
              <li>
                Pulsa <strong>Agregar</strong> arriba a la derecha. ¡Listo!
              </li>
            </ol>
          </div>
        </div>
      )}

      {/* Modal global de Escáner QR */}
      <EscanerQRModal
        abierto={escanerAbierto}
        onCerrar={() => setEscanerAbierto(false)}
        puedeOperar={sesion.puedeOperar}
      />

      {/* Tutorial guiado por rol en primer acceso */}
      <OnboardingTutorialModal sesion={sesion} />
    </div>
  );
}
