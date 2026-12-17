import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { obtenerSesionActual } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { UsuariosView } from "@/modules/usuarios/components/UsuariosView";
import type { AlmacenAdminRow, UsuarioPerfilRow } from "@/modules/usuarios/types";

async function ContenidoUsuarios() {
  const sesion = await obtenerSesionActual();
  if (!sesion.esAdmin) {
    redirect("/");
  }

  const supabase = await createClient();
  const [{ data: perfiles }, { data: almacenes }] = await Promise.all([
    supabase
      .from("perfiles")
      .select("id, nombre, email, rol, sede_asignada, activo, modulos_permitidos, creado_en")
      .order("creado_en", { ascending: false }),
    supabase
      .from("almacenes")
      .select("id, codigo, nombre, sede, activo, creado_en")
      .order("sede", { ascending: false })
      .order("codigo", { ascending: true }),
  ]);

  return (
    <AppShell sesion={sesion}>
      <UsuariosView
        usuariosIniciales={(perfiles ?? []) as unknown as UsuarioPerfilRow[]}
        almacenesIniciales={(almacenes ?? []) as unknown as AlmacenAdminRow[]}
        usuarioActualId={sesion.id}
      />
    </AppShell>
  );
}

export default function UsuariosPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f4f4f5] flex items-center justify-center text-sm text-zinc-500">
          Cargando panel de usuarios...
        </div>
      }
    >
      <ContenidoUsuarios />
    </Suspense>
  );
}
