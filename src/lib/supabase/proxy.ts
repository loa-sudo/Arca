import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
          Object.entries(headers).forEach(([key, value]) =>
            supabaseResponse.headers.set(key, value)
          );
        },
      },
    }
  );

  // Valida la firma JWT en el servidor usando claves públicas (nunca usar getSession aquí).
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims;

  const ruta = request.nextUrl.pathname;
  const params = request.nextUrl.searchParams;

  if (
    ruta === "/" &&
    (params.has("code") ||
      (params.has("token_hash") && params.get("type") === "recovery") ||
      params.get("error_code") === "otp_expired")
  ) {
    const callbackUrl = request.nextUrl.clone();
    callbackUrl.pathname = "/auth/callback";
    if (!callbackUrl.searchParams.has("next")) {
      callbackUrl.searchParams.set("next", "/actualizar-clave");
    }
    return NextResponse.redirect(callbackUrl);
  }

  const esPublica =
    ruta === "/login" ||
    ruta === "/actualizar-clave" ||
    ruta.startsWith("/auth") ||
    ruta === "/manifest.webmanifest" ||
    ruta === "/offline" ||
    ruta === "/sw.js" ||
    ruta.startsWith("/.well-known/");

  if (!user && !esPublica) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  if (user && ruta === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}
