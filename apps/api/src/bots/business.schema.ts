import { z } from 'zod';

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Usá el formato HH:MM');

/** Lo que el dueño carga en "Tu negocio" y su bot usa para atender. */
export const businessProfileSchema = z.object({
  rubro: z.string().trim().max(80).default(''),
  direccion: z.string().trim().max(200).default(''),
  info: z.string().trim().max(1000).default(''),
  servicios: z
    .array(
      z.object({
        nombre: z.string().trim().min(1, 'Cada servicio necesita un nombre').max(80),
        duracionMin: z.coerce.number().int().min(5).max(600),
        // En la moneda del negocio, sin centavos. null = "a confirmar".
        precio: z.coerce.number().min(0).max(100_000_000).nullable().default(null),
        descripcion: z.string().trim().max(300).default(''),
      }),
    )
    .max(40)
    .default([]),
  // Día de la semana (1 = lunes … 7 = domingo) → horario de atención. Un día sin entrada está cerrado.
  horario: z
    .partialRecord(
      z.enum(['1', '2', '3', '4', '5', '6', '7']),
      z.object({ abre: time, cierra: time }).refine((h) => h.abre < h.cierra, 'El cierre tiene que ser después de la apertura'),
    )
    .default({}),
});
export type BusinessProfile = z.infer<typeof businessProfileSchema>;

export const EMPTY_PROFILE: BusinessProfile = businessProfileSchema.parse({});

/** Lee lo guardado; si está vacío o viejo, devuelve un perfil válido en vez de romper el bot. */
export function readProfile(raw: unknown): BusinessProfile {
  const parsed = businessProfileSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : EMPTY_PROFILE;
}

/** Lo que recibe el workflow, con los nombres de campo que ya usa su código. */
export function botContext(org: { name: string; calendarId: string | null }, profile: BusinessProfile) {
  return {
    negocio: org.name,
    rubro: profile.rubro || 'un negocio',
    negocio_texto: [profile.direccion && `Dirección: ${profile.direccion}`, profile.info].filter(Boolean).join('\n') || 'Sin datos adicionales.',
    servicios: profile.servicios.map((s) => ({
      nombre: s.nombre,
      duracion_min: s.duracionMin,
      precio: s.precio,
      descripcion: s.descripcion,
    })),
    horario: Object.fromEntries(Object.entries(profile.horario).map(([dia, h]) => [dia, [h.abre, h.cierra]])),
    calendarId: org.calendarId,
  };
}
