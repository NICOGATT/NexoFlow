/**
 * Dirección de la API de NestJS, tomada de API_URL. Acepta "api.ejemplo.com" sin https:// (como se suele
 * cargar en Vercel o Railway) y saca la barra final. Sin valor, usa la API local.
 */
export function apiUrl(value = process.env.API_URL): string {
  const url = value?.trim().replace(/\/+$/, "");
  if (!url) return "http://localhost:4000";
  return /^https?:\/\//.test(url) ? url : `https://${url}`;
}
