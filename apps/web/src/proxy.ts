import { NextResponse, type NextRequest } from "next/server";

/**
 * Chequeo optimista: sin cookie de sesión, /app y /admin mandan al login.
 * La autorización real (rol, pago al día) la decide la API en cada request.
 */
export function proxy(request: NextRequest) {
  if (!request.cookies.has("nf_session")) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/app/:path*", "/admin/:path*", "/plan", "/bienvenida"],
};
