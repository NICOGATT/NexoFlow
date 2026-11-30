/** Fecha local (YYYY-MM-DD) en la zona horaria del negocio, como Date a medianoche UTC para columnas @db.Date. */
export function localDay(at: Date, timeZone: string): Date {
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
  return new Date(`${ymd}T00:00:00.000Z`);
}

export function daysAgo(day: Date, n: number): Date {
  return new Date(day.getTime() - n * 86_400_000);
}
