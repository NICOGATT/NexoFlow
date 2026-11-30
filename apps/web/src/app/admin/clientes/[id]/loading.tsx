// Límite de Suspense para la ficha: el id sale de la URL (useParams), que en el prerender todavía no existe.
export default function Loading() {
  return (
    <div className="space-y-4">
      <div className="skeleton h-8 w-56" />
      <div className="grid gap-4 md:grid-cols-[1fr_1.3fr]">
        <div className="skeleton h-64" />
        <div className="skeleton h-64" />
      </div>
    </div>
  );
}
