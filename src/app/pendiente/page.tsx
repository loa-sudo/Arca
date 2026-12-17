import { Suspense } from "react";
import { redirect } from "next/navigation";
import Image from "next/image";
import { EMPRESA } from "@/lib/empresa";
import Link from "next/link";
import { Clock, LogOut, RefreshCw, ShieldAlert } from "lucide-react";
import { createClient } from "@/lib/supabase/server";

async function ContenidoPendiente() {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;

  if (!userId) {
    redirect("/login");
  }

  const { data: perfil } = await supabase
    .from("perfiles")
    .select("nombre, email, rol, activo")
    .eq("id", userId)
    .single();

  if (perfil?.activo === true) {
    redirect("/");
  }

  const email =
    perfil?.email ||
    (typeof claimsData?.claims?.email === "string"
      ? claimsData.claims.email
      : "");
  const nombre = perfil?.nombre || "Usuario";

  return (
    <main className="min-h-screen bg-[#f4f4f5] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl border border-zinc-200 shadow-sm p-6 sm:p-8 text-center space-y-5">
        <div className="flex justify-center">
          <Image
            src="/logo.png"
            alt={EMPRESA.nombre}
            width={48}
            height={48}
            className="rounded-lg object-contain"
          />
        </div>

        <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
          <Clock className="w-6 h-6" />
        </div>

        <div className="space-y-1.5">
          <h1 className="text-lg font-bold text-zinc-900">
            Acceso pendiente de aprobación
          </h1>
          <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed">
            Hola <strong>{nombre}</strong>
            {email ? ` (${email})` : ""}. Tu cuenta fue registrada, pero por seguridad el{" "}
            <strong>Administrador del sistema</strong> debe aprobar tu acceso y asignarte un rol antes de ingresar al sistema.
          </p>
        </div>

        <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-3 text-xs text-zinc-600 flex items-start gap-2 text-left">
          <ShieldAlert className="w-4 h-4 text-[#E00010] shrink-0 mt-0.5" />
          <span>
            Mientras tu cuenta no esté aprobada, no es posible consultar ni modificar inventario, clientes, precios ni reportes.
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 pt-1">
          <Link
            href="/"
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-zinc-900 text-white text-xs font-semibold hover:bg-zinc-800 transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Verificar si ya fui aprobado</span>
          </Link>

          <form action="/auth/signout" method="post" className="flex-1">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 hover:border-[#E00010] hover:text-[#E00010] transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Cerrar sesión</span>
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}

export default function PendientePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f4f4f5] flex items-center justify-center text-sm text-zinc-500">
          Verificando estado de tu cuenta...
        </div>
      }
    >
      <ContenidoPendiente />
    </Suspense>
  );
}
