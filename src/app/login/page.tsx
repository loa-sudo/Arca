"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Lock, Mail, User, ArrowRight, Loader2, KeyRound } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { EMPRESA } from "@/lib/empresa";

export default function LoginPage() {
  const router = useRouter();
  const [modo, setModo] = useState<"login" | "registro" | "recuperar">("login");
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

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

  async function manejarEnvio(e: React.FormEvent) {
    e.preventDefault();
    setCargando(true);
    setError(null);
    setMensaje(null);

    const supabase = createClient();

    if (modo === "recuperar") {
      const redirectTo = `${window.location.origin}/auth/callback?next=/actualizar-clave`;
      const { error: err } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        { redirectTo }
      );
      if (err) {
        setError(err.message);
        setCargando(false);
        return;
      }
      setMensaje(
        `Enviamos un correo de verificación a ${email.trim()}. Abre el enlace recibido (revisa también Spam) para crear tu nueva contraseña.`
      );
      setCargando(false);
      return;
    }

    if (modo === "login") {
      const { error: err } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (err) {
        setError("Correo o contraseña incorrectos. Verifica tus datos.");
        setCargando(false);
        return;
      }
      router.push("/");
      router.refresh();
      return;
    }

    const { data, error: err } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { nombre: nombre.trim() },
      },
    });

    if (err) {
      setError(err.message);
      setCargando(false);
      return;
    }

    if (data.session) {
      router.push("/");
      router.refresh();
    } else {
      setMensaje(
        "Cuenta creada. Si ya existe un Administrador, tu acceso quedará pendiente hasta que lo apruebe y te asigne un rol."
      );
      setCargando(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-[#f4f4f5]">
      <div className="w-full max-w-md bg-white border border-zinc-200 rounded-2xl shadow-sm p-6 sm:p-8">
        <div className="flex items-center gap-3 mb-6">
          <Image
            src="/logo.png"
            alt={EMPRESA.nombre}
            width={44}
            height={44}
            className="rounded-lg object-contain"
          />
          <div>
            <h1 className="text-lg font-bold tracking-tight text-zinc-900">
              {EMPRESA.nombre} Stock
            </h1>
            <p className="text-xs text-zinc-500">
              Ecosistema de Inventario y Despachos
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 mb-6 bg-zinc-100 rounded-xl text-sm font-medium">
          <button
            type="button"
            onClick={() => {
              setModo("login");
              setError(null);
              setMensaje(null);
            }}
            className={`py-2 rounded-lg transition ${
              modo === "login"
                ? "bg-white text-zinc-900 shadow-xs"
                : "text-zinc-500 hover:text-zinc-800"
            }`}
          >
            Iniciar sesión
          </button>
          <button
            type="button"
            onClick={() => {
              setModo("registro");
              setError(null);
              setMensaje(null);
            }}
            className={`py-2 rounded-lg transition ${
              modo === "registro"
                ? "bg-white text-zinc-900 shadow-xs"
                : "text-zinc-500 hover:text-zinc-800"
            }`}
          >
            Crear cuenta
          </button>
        </div>

        <form onSubmit={manejarEnvio} className="space-y-4">
          {modo === "registro" && (
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Nombre completo
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej. María González"
                  className="w-full pl-9 pr-3 py-2.5 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">
              Correo electrónico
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

          {modo !== "recuperar" ? (
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-semibold text-zinc-700">
                  Contraseña
                </label>
                {modo === "login" && (
                  <button
                    type="button"
                    onClick={() => {
                      setModo("recuperar");
                      setError(null);
                      setMensaje(null);
                    }}
                    className="text-[11px] font-semibold text-[#E00010] hover:underline cursor-pointer"
                  >
                    ¿Olvidaste o deseas cambiar tu clave?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full pl-9 pr-3 py-2.5 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#E00010] focus:bg-white"
                />
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-xs text-zinc-600 flex items-start gap-2">
              <KeyRound className="w-4 h-4 text-[#E00010] shrink-0 mt-0.5" />
              <span>
                Te enviaremos un enlace de verificación a tu correo electrónico para que elijas tu nueva contraseña de forma segura.
              </span>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          {mensaje && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
              {mensaje}
            </div>
          )}

          <button
            type="submit"
            disabled={cargando}
            className="w-full py-2.5 px-4 rounded-xl bg-[#E00010] hover:bg-[#B8000D] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
          >
            {cargando ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                {modo === "login"
                  ? "Entrar al sistema"
                  : modo === "registro"
                  ? "Registrar usuario"
                  : "Enviar verificación por correo"}
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>

          {modo === "recuperar" && (
            <button
              type="button"
              onClick={() => {
                setModo("login");
                setError(null);
                setMensaje(null);
              }}
              className="w-full py-2 text-xs font-semibold text-zinc-600 hover:text-zinc-900 cursor-pointer"
            >
              ← Volver a iniciar sesión
            </button>
          )}
        </form>

        <p className="mt-5 text-[11px] text-center text-zinc-500">
          El acceso al sistema requiere aprobación del{" "}
          <span className="font-semibold text-zinc-700">Administrador</span>.
        </p>
      </div>
    </main>
  );
}
