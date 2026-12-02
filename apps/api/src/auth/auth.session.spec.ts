import { describe, expect, it } from 'vitest';
import { sessionRevoked } from './auth.session.js';

describe('sessionRevoked', () => {
  const changedAt = new Date('2026-12-01T12:00:00.500Z');
  const changedSec = Math.floor(changedAt.getTime() / 1000);

  it('deja pasar cualquier sesión si nunca se cambió la contraseña', () => {
    expect(sessionRevoked(1, null)).toBe(false);
  });

  it('corta las sesiones emitidas antes del cambio', () => {
    expect(sessionRevoked(changedSec - 1, changedAt)).toBe(true);
  });

  it('mantiene la sesión que se emite al cambiarla, en el mismo segundo', () => {
    expect(sessionRevoked(changedSec, changedAt)).toBe(false);
    expect(sessionRevoked(changedSec + 60, changedAt)).toBe(false);
  });

  it('corta un token sin fecha de emisión', () => {
    expect(sessionRevoked(undefined, changedAt)).toBe(true);
  });
});
