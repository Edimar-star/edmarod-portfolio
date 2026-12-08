# edmarod.com — Playable 3D Diorama Portfolio (Three.js)

Portafolio interactivo jugable en **Three.js + TypeScript + Vite** con estética de diorama soleado, desplegado en **Cloudflare Workers Static Assets (\$0/mes)**.

- **URL en vivo:** `https://edmarod.com` / `https://www.edmarod.com`
- **Telemetría en tiempo real:** conectada a `https://status.edmarod.com/api/status`

## Experiencia jugable & contenido real

- **Buggy Rally 3D con física arcade (`src/game/`):** conducción `WASD` / Flechas + `Space/Shift` Turbo Boost + controles táctiles móviles, rampas de salto, bolos/conos/cajas tumbables con física, 8 estrellas coleccionables y sombras suaves en tiempo real (`PCFSoftShadowMap`).
- **Historia y CV real (`src/data/profile.ts`):** perfil de **Edilberto Mario Rodríguez Fontalvo** (Barranquilla, Colombia), experiencia en **Energía Solar** (ERP Alutions), **Colurs** (Bre-B Fintech, Didit KYC, Bitso), proyectos independientes en AWS/ML/ETL, **Appalanca**, formación en **Universidad del Norte** (Beca Progreso Combarranquilla — Estudiante Distinguido) y certificaciones.
- **Fast-Travel para reclutadores (`src/ui/`):** barra superior y minimapa interactivo en 1 clic para teletransportarse y abrir cualquier sección o cualquiera de los 6 proyectos en producción sin obligación de manejar.

## Desarrollo local

```bash
npm install
npm run dev
npm run build
```
