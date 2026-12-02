/**
 * Una sesión (JWT) deja de valer si se emitió antes del último cambio de contraseña. Se compara en
 * segundos, como `iat`: la sesión nueva que se emite al cambiarla, en el mismo segundo, sigue valiendo.
 */
export function sessionRevoked(iat: number | undefined, passwordChangedAt: Date | null): boolean {
  if (!passwordChangedAt) return false;
  if (iat === undefined) return true;
  return iat < Math.floor(passwordChangedAt.getTime() / 1000);
}
