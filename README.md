# Portfolio — edmarod.com

- **Dominio:** `https://edmarod.com`
- **Fase:** Fase 3
- **Hosting:** Cloudflare Pages (fuera del VPS)

## Resumen

Portafolio publico e interfaz principal del ecosistema edmarod.com. Consume el JSON publico del Cloudflare Worker para mostrar el Live Status de los 5 proyectos.

## Estandar de despliegue (edmarod.com)

- Endpoint de salud obligatorio: `GET /health` (HTTP 200)
- Secretos gestionados fuera de Git (ver `.env.example`)
- Imagenes publicadas en GHCR con tags inmutables `sha-<commit>` (cuando aplica VPS)
