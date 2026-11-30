# Contexto del Repositorio: `portfolio` (Ecosistema `edmarod.com`)

- **Rol:** Portafolio público de edmarod.com alojado en Cloudflare Pages (fuera del VPS, sin SPOF).
- **Stack:** Frontend estático/SSG (Cloudflare Pages), consumo de JSON público de status.edmarod.com/api/status.
- **Foco clave:** Presentar los 6 proyectos con acceso a Live Demo en <=2 clics, tarjetas Live Status, arquitectura clara y excelente rendimiento/SEO.
- **Docs bajo demanda:** README.md y ../platform/docs/PLAN_INFRAESTRUCTURA_v2.2.md

## Reglas obligatorias (Gemini/Antigravity, Claude Code y OpenCode)
1. **Flujo Git estricto:** nunca trabajar directo sobre `main` ni modificar entornos `dev`/`prod` directamente. Crear rama (`feat/...`, `fix/...`, `docs/...`, `chore/...`) y abrir PR en GitHub.
2. **Commits atómicos y pequeños:** divide el trabajo en varios commits enfocados (< ~300 líneas de lógica por commit). Mensajes cortos en formato Conventional Commits (<=72 chars), ej.: `feat(portfolio): add health endpoint`.
3. **Seguridad:** jamás leer, imprimir ni commitear `.env`, secretos o datos reales de terceros.
4. **Ahorro de tokens:** lee solo los archivos necesarios para la tarea actual; ignora lockfiles, builds y datasets pesados.
5. **Trazabilidad:** al cerrar un hito o decisión importante, sugiere una breve actualización en `../docs-hub/content/build-log/`.
