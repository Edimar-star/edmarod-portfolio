# edmarod.com — Interactive 3D Engineering Portfolio (Three.js)

Portafolio interactivo en **Three.js + TypeScript + Vite** desplegado en **Cloudflare Workers Static Assets (\$0/mes)**.

- **URL en vivo:** `https://edmarod.com` / `https://www.edmarod.com`
- **Telemetría en tiempo real:** hidratada desde `https://status.edmarod.com/api/status`

## Arquitectura 3D & UI

- **Ecosistema Orbital 3D (`src/scene/`):** núcleo central con shader GLSL Fresnel personalizado, suelo radar polar, 6 esculturas 3D únicas por sistema (`WeGotYou`, `Data / ML`, `Support`, `Excel Engine`, `Docs Hub`, `Platform Core`) y paquetes de telemetría viajando sobre conductos Bézier.
- **Coreografía de cámara y HUD Dark Technical Precision (`src/ui/`):** etiquetas 3D proyectadas a coordenadas de pantalla a 60fps, inspector lateral con métricas reales y accesos directos, vista catálogo filtrable (`02 / Systems Index`) y vista de arquitectura Zero-SPOF (`03 / Architecture`).
- **Accesibilidad y rendimiento:** `devicePixelRatio <= 2`, modo `Motion: Calm` (`prefers-reduced-motion`) y fallback automático si WebGL no está disponible.

## Desarrollo local

```bash
npm install
npm run dev
npm run build
```
