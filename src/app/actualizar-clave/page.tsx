"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import {
  KeyRound,
  Mail,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { EMPRESA } from "@/lib/empresa";

function ActualizarClaveContenido() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const verificadoPorUrl = searchParams.get("verificado") === "1";
  const errorEnlaceUrl = searchParams.get("error_enlace") === "1";

  const [email, setEmail] = useState("");
  const [sesionActiva, setSesionActiva] = useState(false);
  const [verificado, setVerificado] = useState(verificadoPorUrl);
  const [correoEnviado, setCorreoEnviado] = useState(false);
  const [codigoOtp, setCodigoOtp] = useState("");
  const [verificandoOtp, setVerificandoOtp] = useState(false);

  const [nuevaClave, setNuevaClave] = useState("");
  const [confirmarClave, setConfirmarClave] = useState("");
  const [mostrarClave, setMostrarClave] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [actualizadaOk, setActualizadaOk] = useState(false);
  const [error, setError] = useState<string | null>(
    errorEnlaceUrl
      ? "El enlace del correo expiró o ya fue utilizado. Solicita uno nuevo aquí debajo."
      : null
  );
  const [mensaje, setMensaje] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    let cancelado = false;

    const timer = setTimeout(async () => {
      const { data } = await supabase.auth.getUser();
      if (cancelado) return;
      if (data.user?.email) {
        setEmail(data.user.email);
        setSesionActiva(true);
      }
      if (verificadoPorUrl && data.user) {
        setVerificado(true);
      }
    }, 30);

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (cancelado) return;
      if (session?.user?.email) {
        setEmail(session.user.email);
        setSesionActiva(true);
      }
      if (event === "PASSWORD_RECOVERY") {
        setVerificado(true);
        setError(null);
      }
    });

    return () => {
      cancelado = true;
      clearTimeout(timer);
      subscription.unsubscribe();
    };
  }, [verificadoPorUrl]);

  async function enviarVerificacionCorreo(e: React.FormEvent) {
    e.preventDefault();
    const correoLimpio = email.trim();
    if (!correoLimpio) return;

    setCargando(true);
    setError(null);
    setMensaje(null);
    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=/actualizar-clave`;
      const { error: err } = await supabase.auth.resetPasswordForEmail(
        correoLimpio,
        { redirectTo }
      );
      if (err) {
        setError(err.message);
        return;
      }
      setCorreoEnviado(true);
      setMensaje(
        `Enviamos un enlace de verificación a ${correoLimpio}. Abre el correo (revisa también Spam/Promociones) y pulsa el enlace para habilitar tu nueva contraseña.`
      );
    } finally {
      setCargando(false);
    }
  }

  async function verificarCodigoManual(e: React.FormEvent) {
    e.preventDefault();
    const token = codigoOtp.trim();
    const correoLimpio = email.trim();
    if (!token || !correoLimpio) return;

    setVerificandoOtp(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: err } = await supabase.auth.verifyOtp({
        email: correoLimpio,
        token,
        type: "recovery",
      });
      if (err) {
        setError(
          "Código inválido o expirado. Verifica los dígitos o usa el enlace directo enviado a tu correo."
        );
        return;
      }
      setVerificado(true);
      setMensaje("Correo verificado correctamente. Ahora elige tu nueva contraseña.");
    } finally {
      setVerificandoOtp(false);
    }
  }

  async function guardarNuevaClave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMensaje(null);

    if (nuevaClave.length < 6) {
      setError("La nueva contraseña debe tener al menos 6 caracteres.");
      return;
    }
    if (nuevaClave !== confirmarClave) {
      setError("Las contraseñas no coinciden. Verifícalas antes de guardar.");
      return;
    }

    setCargando(true);
    try {
      const supabase = createClient();
      const { error: err } = await supabase.auth.updateUser({
        password: nuevaClave,
      });
      if (err) {
        setError(err.message);
        return;
      }
      setActualizadaOk(true);
      setNuevaClave("");
      setConfirmarClave("");
    } finally {
      setCargando(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-[#f4f4f5]">
      <div className="w-full max-w-md bg-white border border-zinc-200 rounded-2xl shadow-sm p-6 sm:p-8 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Image
              src="/logo.png"
              alt={EMPRESA.nombre}
              width={42}
              height={42}
              className="rounded-lg object-contain"
            />
            <div>
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-zinc-900">
                Cambiar Contraseña
              </h1>
              <p className="text-xs text-zinc-500">
                Verificación de seguridad por correo electrónico
              </p>
            </div>
          </div>
          <Link
            href={sesionActiva ? "/" : "/login"}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-600 hover:text-zinc-900"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Volver</span>
          </Link>
        </div>

        {actualizadaOk ? (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-sm">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>¡Contraseña actualizada con éxito!</span>
              </div>
              <p className="text-xs text-emerald-800 leading-relaxed">
                Tu nueva clave ya quedó activa para iniciar sesión en computadoras y dispositivos móviles.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                router.push("/");
                router.refresh();
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-[#E00010] hover:bg-[#B8000D] text-white text-sm font-bold cursor-pointer transition"
            >
              Continuar al sistema
            </button>
          </div>
        ) : verificado ? (
          <form onSubmit={guardarNuevaClave} className="space-y-4">
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2 font-semibold">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                Identidad verificada{email ? ` (${email})` : ""}. Ingresa tu nueva contraseña.
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Nueva contraseña
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={mostrarClave ? "text" : "password"}
                  required
                  minLength={6}
                  value={nuevaClave}
                  onChange={(e) => setNuevaClave(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full pl-9 pr-10 py-2.5 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setMostrarClave((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                >
                  {mostrarClave ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Confirmar nueva contraseña
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={mostrarClave ? "text" : "password"}
                  required
                  minLength={6}
                  value={confirmarClave}
                  onChange={(e) => setConfirmarClave(e.target.value)}
                  placeholder="Repite la nueva contraseña"
                  className="w-full pl-9 pr-3 py-2.5 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                />
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={cargando}
              className="w-full py-2.5 px-4 rounded-xl bg-[#E00010] hover:bg-[#B8000D] disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition"
            >
              {cargando ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <KeyRound className="w-4 h-4" />
                  <span>Guardar nueva contraseña</span>
                </>
              )}
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <p className="text-xs text-zinc-600 leading-relaxed">
              Para proteger tu cuenta, enviaremos un mensaje de confirmación a tu correo electrónico registrado antes de habilitar el cambio de contraseña.
            </p>

            <form onSubmit={enviarVerificacionCorreo} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Correo electrónico de tu cuenta
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="tu@correo.com"
                    className="w-full pl-9 pr-3 py-2.5 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                  />
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {mensaje && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 leading-relaxed">
                  {mensaje}
                </div>
              )}

              <button
                type="submit"
                disabled={cargando || !email.trim()}
                className="w-full py-2.5 px-4 rounded-xl bg-[#E00010] hover:bg-[#B8000D] disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition"
              >
                {cargando ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <Mail className="w-4 h-4" />
                    <span>
                      {correoEnviado
                        ? "Reenviar verificación al correo"
                        : "Enviar verificación por correo"}
                    </span>
                  </>
                )}
              </button>
            </form>

            {correoEnviado && (
              <form
                onSubmit={verificarCodigoManual}
                className="pt-3 border-t border-zinc-100 space-y-2"
              >
                <label className="block text-[11px] font-semibold text-zinc-600">
                  ¿Tu correo incluye un código numérico de verificación? Puedes ingresarlo aquí:
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={codigoOtp}
                    onChange={(e) => setCodigoOtp(e.target.value)}
                    placeholder="Código del correo"
                    className="flex-1 px-3 py-2 text-xs font-mono font-bold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010]"
                  />
                  <button
                    type="submit"
                    disabled={verificandoOtp || !codigoOtp.trim()}
                    className="px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                  >
                    {verificandoOtp ? "Verificando…" : "Verificar código"}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </main>
  );
}

export default function ActualizarClavePage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center bg-[#f4f4f5] text-sm text-zinc-500">
          Cargando verificación de seguridad…
        </main>
      }
    >
      <ActualizarClaveContenido />
    </Suspense>
  );
}
