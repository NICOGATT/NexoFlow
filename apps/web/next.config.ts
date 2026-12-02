import type { NextConfig } from "next";
import { apiUrl } from "./src/lib/api-url";

const API_URL = apiUrl();

const nextConfig: NextConfig = {
  // Genera .next/standalone: un server.js con solo las dependencias necesarias (lo usa el Dockerfile).
  // En Vercel no hace falta: Vercel arma su propio paquete.
  output: process.env.VERCEL ? undefined : "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // El navegador habla siempre con /api/* del mismo dominio: la cookie de sesión es de primera parte
  // y no hace falta CORS. Next reenvía a la API de NestJS.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/:path*` }];
  },
};

export default nextConfig;
