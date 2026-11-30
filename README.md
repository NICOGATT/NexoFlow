# Portal NexoFlow

Landing, alta con pago (alta única + abono mensual), panel del cliente y panel de admin.

| Carpeta | Qué es |
| --- | --- |
| `apps/web` | Next.js 16 (App Router, Tailwind 4, Motion). Landing, login, checkout, bienvenida, paneles. |
| `apps/api` | NestJS 12 + Prisma 7 + PostgreSQL. Auth, cobros con Stripe, sync con n8n, eventos en vivo (SSE), soporte. |

El navegador solo habla con `web`: Next reenvía `/api/*` a la API, así la cookie de sesión es de primera parte y no hace falta CORS.

## Levantarlo en local

Requisitos: Node 24, Docker.

```powershell
docker compose up -d db                 # Postgres en el puerto 5433
cd apps/api
copy .env.example .env                  # completá JWT_SECRET y las contraseñas del seed
npm install
npx prisma migrate dev
npm run db:seed                         # planes, usuario admin y un cliente demo con 30 días de datos
npm run start:dev                       # API en http://localhost:4000
```

En otra terminal:

```powershell
cd apps/web
npm install
npm run dev                             # web en http://localhost:3000
```

Con `DEMO_SIMULATOR=true` en `apps/api/.env`, la API genera ejecuciones falsas para el cliente demo y el panel se mueve solo.

## Pagos

Sin `STRIPE_SECRET_KEY` el portal funciona en **modo demo**: el botón de pago simula un cobro aprobado (solo con `NODE_ENV=development`).

Para probar con Stripe en modo test:

1. Poné `STRIPE_SECRET_KEY=sk_test_…` en `apps/api/.env`.
2. `npm run stripe:setup` crea un producto por plan con sus dos precios (alta única + mensual) y guarda los ids en la base.
3. `stripe listen --forward-to localhost:4000/webhooks/stripe` y copiá el `whsec_…` a `STRIPE_WEBHOOK_SECRET`.
4. Tarjeta de prueba `4242 4242 4242 4242`.

El Checkout cobra en una sola factura el alta y el primer mes. Desde ahí, Stripe cobra el abono cada mes.

La cuenta se activa con `checkout.session.completed` y `invoice.paid`. Cada webhook verifica la firma sobre el body crudo y se procesa una sola vez (el id del evento es clave primaria). Siempre se lee la suscripción fresca de Stripe, así no importa en qué orden lleguen los eventos.

Estados de cuenta:

| Estado | Acceso al panel |
| --- | --- |
| `PENDING_PAYMENT` | No (402). Va a `/plan`. |
| `ACTIVE` | Sí. |
| `PAST_DUE` | Sí, durante `GRACE_DAYS` días. Después pasa a `SUSPENDED`. |
| `SUSPENDED` | No. Los workflows se apagan en n8n. Se reactiva sola con el pago. |
| `CANCELED` | No. |

## n8n

Con `N8N_API_KEY` (n8n → Settings → n8n API), la API lee cada `N8N_SYNC_SECONDS` las ejecuciones de los workflows vinculados. Con eso suma métricas diarias, guarda las últimas ejecuciones y avisa al panel en vivo.

Desde el admin se vincula un workflow a un cliente y se activa o pausa (eso lo prende o apaga también en n8n).

## Tests

```powershell
cd apps/api; npm test
```

Cubren:
- las reglas de estado de cuenta;
- los días de gracia;
- la separación entre alta y abono en la factura;
- el cursor de ejecuciones de n8n.

## Pendiente antes de producción

- Confirmar la pasarela: Stripe no siempre acepta cuentas de Argentina. Alternativas: LLC en EE. UU., Paddle o Mercado Pago.
- Recuperar contraseña e invitar usuarios a una organización.
- Emails transaccionales (bienvenida, pago fallido).
- Deploy:
  - `web` en Vercel con `API_URL` apuntando a la API;
  - `api`, Postgres y n8n en el VPS con Docker y HTTPS;
  - `COOKIE_SECURE=true`.
- Con más de una instancia de la API, mover el bus de eventos a Redis.
