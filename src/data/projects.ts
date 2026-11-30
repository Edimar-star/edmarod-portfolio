export interface Project {
  slug: string;
  statusId: string;
  name: string;
  tagline: string;
  phase: string;
  liveUrl: string;
  repoUrl: string;
  docsUrl: string;
  stack: string[];
  problem: string;
  solution: string;
  features: string[];
  challenges: string[];
  architecture: string;
}

export const PROJECTS: Project[] = [
  {
    slug: 'docs-hub',
    statusId: 'docs-hub',
    name: 'Engineering Docs Hub',
    tagline: 'Documentación viva, Build Log, ADRs y arquitectura pública del ecosistema.',
    phase: 'Live · Cloudflare Edge',
    liveUrl: 'https://docs.edmarod.com',
    repoUrl: 'https://github.com/Edimar-star/edmarod-docs-hub',
    docsUrl: 'https://docs.edmarod.com',
    stack: ['Astro 5', 'Starlight', 'Cloudflare Workers Assets', 'GitHub Actions'],
    problem: 'Los proyectos personales suelen perder contexto técnico con el tiempo y carecen de evidencia clara de las decisiones tomadas.',
    solution: 'Un hub centralizado y público que versiona en Git el Build Log cronológico, la arquitectura y los ADRs con Preview URLs automáticas por PR.',
    features: [
      'Build Log técnico cronológico por fase',
      'Architecture Decision Records (ADRs) navegables',
      'Búsqueda estática instantánea y cero dependencia del VPS',
      'CI/CD con Preview URL automática en cada Pull Request',
    ],
    challenges: [
      'Alinear despliegues estáticos con Wrangler Static Assets y previews de Cloudflare sin adaptadores SSR innecesarios.',
      'Mantener la documentación sincronizada con la operación real mediante PRs atómicos.',
    ],
    architecture: 'GitHub PR -> GitHub Actions (build) + Cloudflare Preview -> Merge main -> Cloudflare Edge (docs.edmarod.com)',
  },
  {
    slug: 'engineering-platform',
    statusId: 'platform',
    name: 'Engineering Platform',
    tagline: 'Plataforma personal para desplegar, aislar, respaldar y monitorizar aplicaciones.',
    phase: 'Operativa · VPS 32 GB / 500 GB',
    liveUrl: 'https://status.edmarod.com',
    repoUrl: 'https://github.com/Edimar-star/edmarod-platform',
    docsUrl: 'https://docs.edmarod.com/architecture/platform-overview/',
    stack: ['Ubuntu 26.04', 'Docker', 'Coolify', 'Traefik', 'Cloudflare Tunnel', 'Tailscale', 'PostgreSQL', 'Redis', 'Restic + R2'],
    problem: 'Desplegar múltiples proyectos manualmente genera fragilidad, puertos expuestos, falta de backups probados y cero visibilidad ante caídas.',
    solution: 'Plataforma reproducible con 0 puertos públicos abiertos (Cloudflare Tunnel + UFW/DOCKER-USER), administración privada por Tailscale, backups cifrados a R2 y monitor externo en Cloudflare Workers.',
    features: [
      'Capa pública sin SPOF en Cloudflare Pages/Workers + Telegram',
      'Aislamiento por contenedor, red Docker y DB/usuario en PostgreSQL',
      'Observabilidad interna ligera (Beszel, Dozzle, Uptime Kuma) solo vía Tailscale',
      'Backups diarios cifrados con Restic hacia Cloudflare R2 y pruebas de restore',
    ],
    challenges: [
      'Evitar que Docker salte UFW en un VPS sin firewall de red externo mediante reglas persistentes DOCKER-USER (IPv4 e IPv6).',
      'Compatibilizar SSH endurecido (00-edmarod-hardening.conf sobre cloud-init) con el acceso interno local de Coolify mediante Match Address.',
    ],
    architecture: 'Cloudflare Edge -> Tunnel -> Traefik/Coolify -> Contenedores aislados + PostgreSQL/Redis + Restic R2',
  },
  {
    slug: 'excel-engine',
    statusId: 'excel-engine',
    name: 'Excel Automation Engine',
    tagline: 'Motor modular en Python + YAML para validación y transformación de archivos Excel.',
    phase: 'Siguiente · Proyecto Piloto (Fase 4)',
    liveUrl: 'https://excel.edmarod.com',
    repoUrl: 'https://github.com/Edimar-star/excel-engine',
    docsUrl: 'https://docs.edmarod.com',
    stack: ['Python', 'YAML', 'Docker', 'pytest', 'GitHub Actions', 'GHCR'],
    problem: 'Los flujos manuales de limpieza y validación de hojas de cálculo son lentos, propensos a errores humanos y difíciles de auditar.',
    solution: 'Motor declarativo basado en reglas YAML con validación estricta de esquemas, demo pública con archivos ficticios y pipeline CI/CD con imágenes inmutables en GHCR.',
    features: [
      'Reglas declarativas en YAML desacopladas del código',
      'Validación de esquemas, tipos y reportes claros de errores',
      'Suite automatizada de tests y empaquetado Docker reproducible',
      'Despliegue piloto en VPS con tags inmutables sha-<commit>',
    ],
    challenges: [
      'Asegurar límites estrictos de subida y limpieza automática de archivos temporales en demo pública.',
      'Validar el ciclo completo de CI/CD, healthcheck y rollback determinista.',
    ],
    architecture: 'GitHub PR -> Tests -> GHCR (sha-tag) -> Coolify Deploy -> Healthcheck (/health) -> excel.edmarod.com',
  },
  {
    slug: 'wegotyou',
    statusId: 'wegotyou',
    name: 'WeGotYou',
    tagline: 'Marketplace de servicios con app móvil/web, KYC, pagos, tiempo real e IA.',
    phase: 'Planeado · Fase 5',
    liveUrl: 'https://wegotyou.edmarod.com',
    repoUrl: 'https://github.com/Edimar-star/wegotyou',
    docsUrl: 'https://docs.edmarod.com',
    stack: ['React Native', 'Expo', 'PostgreSQL', 'Redis', 'Realtime', 'AI', 'Docker'],
    problem: 'Conectar clientes y proveedores de servicios de forma confiable requiere verificación, comunicación inmediata y arquitectura escalable.',
    solution: 'Plataforma end-to-end con autenticación, perfiles, KYC, mensajería en tiempo real y asistencia con IA protegida por rate limiting y tope de gasto.',
    features: [
      'Experiencia móvil y web con Expo + API documentada en Swagger (/docs)',
      'Autenticación, perfiles, verificación KYC y flujos de pago',
      'Eventos en tiempo real respaldados por Redis y PostgreSQL aislado',
      'Demo pública con datos ficticios y reseteo automático diario',
    ],
    challenges: [
      'Proteger integraciones de IA en una demo abierta con rate limiting por IP y límites estrictos de consumo.',
      'Aislar base de datos y backups independientes dentro de la plataforma compartida.',
    ],
    architecture: 'Expo Web / Mobile -> API Backend -> PostgreSQL (DB dedicada) + Redis + AI Gateway',
  },
  {
    slug: 'data-platform',
    statusId: 'data-platform',
    name: 'Data / ML Platform',
    tagline: 'Pipelines ETL geoespaciales y ML sobre incendios, clima e índices NDVI.',
    phase: 'Planeado · Fase 6',
    liveUrl: 'https://data.edmarod.com',
    repoUrl: 'https://github.com/Edimar-star/data-platform',
    docsUrl: 'https://docs.edmarod.com',
    stack: ['Python', 'DuckDB', 'Parquet', 'Geospatial', 'Machine Learning', 'AWS / R2'],
    problem: 'Analizar series temporales geoespaciales y variables climáticas suele requerir infraestructura pesada y costosa.',
    solution: 'Arquitectura analítica moderna con formatos columnares Parquet y DuckDB sobre almacenamiento SSD local rápido, manteniendo históricos fríos en almacenamiento objeto.',
    features: [
      'Pipelines ETL reproducibles para datos de incendios, clima y NDVI',
      'Consultas analíticas de baja latencia con DuckDB sobre Parquet',
      'Modelos de Machine Learning expuestos vía API y visualización web',
      'Separación entre datos activos locales (SSD 500 GB) y archivo frío en nube',
    ],
    challenges: [
      'Optimizar particionado Parquet y uso de memoria en consultas geoespaciales.',
      'Mantener reproducibilidad entre notebooks de experimentación y API productiva.',
    ],
    architecture: 'Fuentes Climáticas/NDVI -> ETL Python -> Parquet (SSD / R2) -> DuckDB + ML API -> data.edmarod.com',
  },
  {
    slug: 'support-platform',
    statusId: 'support-platform',
    name: 'WhatsApp / Support Platform',
    tagline: 'Plataforma de soporte y mensajería en tiempo real integrada con webhooks.',
    phase: 'Planeado · Fase 6',
    liveUrl: 'https://support.edmarod.com',
    repoUrl: 'https://github.com/Edimar-star/support-platform',
    docsUrl: 'https://docs.edmarod.com',
    stack: ['React', 'TypeScript', 'Flask', 'SQLAlchemy', 'PostgreSQL', 'Socket.IO'],
    problem: 'Equipos de soporte necesitan gestionar conversaciones multi-canal en tiempo real con trazabilidad y paneles claros.',
    solution: 'Interfaz administrativa en React/TypeScript conectada vía Socket.IO a un backend Flask + SQLAlchemy sobre PostgreSQL, con simulador seguro para demo pública.',
    features: [
      'Mensajería bidireccional en tiempo real con Socket.IO',
      'Integración desacoplada con API/webhooks de WhatsApp/Meta',
      'Motor SQL unificado en PostgreSQL mediante SQLAlchemy',
      'Modo simulado seguro para demo pública sin exponer cuentas reales',
    ],
    challenges: [
      'Desacoplar la capa de webhooks externos para ofrecer una demo interactiva realista sin credenciales privadas.',
      'Garantizar estabilidad de WebSockets a través de Cloudflare Tunnel y Traefik.',
    ],
    architecture: 'React + TS <-> Socket.IO / REST <-> Flask + SQLAlchemy <-> PostgreSQL (DB dedicada)',
  },
];