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

## Producción con Docker

`docker-compose.prod.yml` levanta la web y la API con las imágenes de producción.

| Servicio | Qué es | Cuándo corre |
| --- | --- | --- |
| `api` | La API. Al arrancar aplica las migraciones pendientes (`prisma migrate deploy`). | Siempre |
| `web` | La web en modo standalone, en `http://127.0.0.1:3001` (el 3000 lo usa Easypanel). | Siempre |
| `tunnel` | Cloudflare Tunnel: publica la web en tu dominio sin abrir puertos del router. | Con `--profile tunnel` |
| `updater` | Cada 5 minutos baja las imágenes nuevas de GHCR y reinicia lo que cambió. | Con `--profile autoupdate` |

1. Copiá `.env.prod.example` a `.env.prod` y completalo. Mientras no haya Supabase, `DATABASE_URL` puede apuntar al Postgres local (`host.docker.internal:5433`).
2. Para el túnel y la actualización automática, copiá `.env.deploy.example` a `.env.deploy`:
   - `TUNNEL_TOKEN`: Cloudflare → Zero Trust → Networks → Tunnels. En el "Public hostname", el servicio es `http://web:3000`.
   - `GHCR_USER` y `GHCR_TOKEN`: tu usuario de GitHub y un token con solo el permiso `read:packages`.
3. Levantarlo:

```powershell
docker compose -f docker-compose.prod.yml --profile tunnel --profile autoupdate up -d
```

Para probar imágenes armadas en esta PC en lugar de las de GHCR: `docker compose -f docker-compose.prod.yml up -d --build`.

### n8n y Evolution desde Railway

La web corre en Vercel y la API en Railway. n8n, Evolution y Ollama siguen en la PC, en `C:\Users\Usuario\Documents\Automatizaciones\docker-compose.yml`. Ese compose tiene un servicio `cloudflared` que los publica en:

| Dirección | Va a |
| --- | --- |
| `https://n8n.nexoflowlabs.com` | `http://n8n:5678` |
| `https://evolution.nexoflowlabs.com` | `http://evolution-api:8080` |

En Railway, `N8N_URL` y `EVOLUTION_URL` apuntan a esas direcciones. `N8N_WEBHOOK_URL` y `BOT_EVOLUTION_URL` siguen con los nombres internos de Docker, porque los usan n8n y Evolution entre ellos, dentro de la PC.

### Pasar la base a Supabase

1. En Supabase: *Project → Connect → Session pooler*. Esa cadena funciona por IPv4 y sirve para un servidor siempre prendido.
2. Ponela en `DATABASE_URL` de `.env.prod` y reiniciá la API: las migraciones se aplican solas.
3. Una sola vez, cargá planes y usuario admin: en `apps/api`, con esa misma `DATABASE_URL` en `.env`, `npm run db:seed`.

## CI/CD (GitHub Actions)

| Archivo | Cuándo corre | Qué hace |
| --- | --- | --- |
| `.github/workflows/ci.yml` | Cada pull request y cada push a una rama que no sea `main` | API: lint, tests y build. Web: lint, tipos y build. En pull requests, además, arma las dos imágenes Docker sin publicarlas. |
| `.github/workflows/deploy.yml` | Cada push a `main` (o a mano con *Run workflow*) | Corre el CI y, si pasa, publica en GHCR solo las imágenes que cambiaron: `ghcr.io/<usuario>/nexoflow-api` y `nexoflow-web`, con las etiquetas `latest` y el hash del commit. |

No hace falta configurar secrets en GitHub: el workflow publica con el token que GitHub le da a cada ejecución. Las claves de la app viven solo en `.env.prod`, en el servidor.

Volver a una versión anterior: frená el `updater` y levantá la versión que querías por el hash de su commit:

```powershell
docker compose -f docker-compose.prod.yml stop updater
$env:TAG = "<hash del commit>"; docker compose -f docker-compose.prod.yml up -d api web
```

## Pendiente antes de producción

- Confirmar la pasarela: Stripe no siempre acepta cuentas de Argentina. Alternativas: LLC en EE. UU., Paddle o Mercado Pago.
- Recuperar contraseña e invitar usuarios a una organización.
- Emails transaccionales (bienvenida, pago fallido).
- Deploy:
  - `web` en Vercel con `API_URL` apuntando a la API;
  - `api`, Postgres y n8n en el VPS con Docker y HTTPS;
  - `COOKIE_SECURE=true`.
- Con más de una instancia de la API, mover el bus de eventos a Redis.
