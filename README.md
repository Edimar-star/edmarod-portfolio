# Portfolio — `edmarod.com`

- **Dominio:** `https://edmarod.com` (y `https://www.edmarod.com`)
- **Hosting:** Cloudflare Workers Static Assets (capa gratuita, fuera del VPS)
- **Framework:** Astro 5

## Características

- Catálogo de los 6 proyectos principales con páginas dedicadas (`/projects/<slug>`).
- Badges de estado y uptime 24h en tiempo real consumiendo `https://status.edmarod.com/api/status`.
- Página de Arquitectura (`/architecture`) y enlace directo a `https://docs.edmarod.com`.
- CI con GitHub Actions y Preview URLs automáticas por Pull Request en Cloudflare.

## Build de producción

- **Build command:** `npm run build`
- **Deploy command:** `npx wrangler deploy` (sirve `./dist` vía `wrangler.jsonc`)