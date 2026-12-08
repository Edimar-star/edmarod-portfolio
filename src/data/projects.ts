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
    phase: 'Live · VPS + Cloudflare Tunnel',
    liveUrl: 'https://excel.edmarod.com',
    repoUrl: 'https://github.com/Edimar-star/excel-engine',
    docsUrl: 'https://docs.edmarod.com/build-log/2026-12-01-fases-3-y-4/',
    stack: ['Python', 'FastAPI', 'YAML', 'AST Safe Eval', 'Docker', 'pytest', 'GHCR'],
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
    tagline: 'Marketplace de servicios con apps Customer/Provider, Admin Hub, tiempo real y agente IA.',
    phase: 'Live · VPS + Cloudflare Edge',
    liveUrl: 'https://wegotyou.edmarod.com',
    repoUrl: 'https://github.com/Edimar-star/wegotyou',
    docsUrl: 'https://docs.edmarod.com/build-log/2026-12-07-fase-5-wegotyou/',
    stack: ['Go', 'Kong 3.7', 'Socket.IO', 'FastAPI + LiteLLM', 'React + Vite', 'Expo Web', 'PostgreSQL', 'Redis'],
    problem: 'Conectar clientes y proveedores de servicios de forma confiable requiere verificación KYC, comunicación en tiempo real, panel administrativo y arquitectura modular escalable.',
    solution: 'Ecosistema completo con monolito modular en Go + gateway Socket.IO + agente Python LiteLLM detrás de Kong 3.7 en el VPS, y 3 frontends en Cloudflare Edge (Customer App, Provider App y Admin Hub).',
    features: [
      'Customer App (wegotyou.edmarod.com), Provider App (wegotyou-provider.edmarod.com) y Admin Hub (wegotyou-admin.edmarod.com)',
      'API Gateway Kong 3.7 con CORS estricto y rate-limiting (120/min general, 20/min auth, 10/min agente IA)',
      'Base de datos PostgreSQL aislada (58 tablas) con backup cifrado Restic a R2 y restore validado',
      'Agente conversacional multi-proveedor (LiteLLM + 19 tools) y script de reseteo diario demo',
    ],
    challenges: [
      'Empaquetar Kong 3.7 en imagen inmutable GHCR validada por kong config parse en CI para evitar bind-mounts frágiles en Coolify.',
      'Exportar el monorepo Expo SDK 54 como SPA web con stub seguro de react-native-maps y subdominios de primer nivel cubiertos por Universal SSL gratuito.',
    ],
    architecture: 'Cloudflare Edge (Customer + Provider + Admin) -> Cloudflare Tunnel -> Kong 3.7 -> Go Orchestrator + Socket.IO + LiteLLM Agent -> PostgreSQL (DB aislada) + Redis',
  },
  {
    slug: 'data-platform',
    statusId: 'data-platform',
    name: 'Data / ML Platform',
    tagline: 'Lakehouse geoespacial (DuckDB + Hive Parquet) y ML de riesgo de incendios, clima y NDVI.',
    phase: 'Live · VPS + Cloudflare Tunnel',
    liveUrl: 'https://data.edmarod.com',
    repoUrl: 'https://github.com/Edimar-star/data-platform',
    docsUrl: 'https://docs.edmarod.com/build-log/2026-12-08-fase-6-data-y-support/',
    stack: ['Python', 'DuckDB', 'Apache Parquet', 'scikit-learn', 'FastAPI', 'Leaflet', 'Chart.js', 'Docker'],
    problem: 'Analizar series temporales geoespaciales y variables climáticas suele requerir clústeres pesados y costosos.',
    solution: 'Arquitectura lakehouse Medallion con Parquet particionado (year/region) sobre SSD local, consultas OLAP en milisegundos con DuckDB, modelo HistGradientBoosting (ROC-AUC 0.9164) y sandbox SQL read-only seguro.',
    features: [
      'ETL Medallion reproducible: 106,092 observaciones en 42 particiones Hive Parquet sobre SSD',
      'Modelo WildfireRisk-HGB-v1 con split temporal (ROC-AUC 0.9164), atribución por factores y clima vivo Open-Meteo',
      'Mapa geoespacial interactivo (Leaflet) y tendencias Clima vs. NDVI (Chart.js) servidos desde DuckDB',
      'Explorador SQL público con doble defensa (whitelist SELECT + DuckDB read_only y enable_external_access=false)',
    ],
    challenges: [
      'Bloquear lectura de archivos y DDL en consultas SQL públicas mediante base DuckDB read-only con configuración bloqueada.',
      'Garantizar empaquetado de assets estáticos en ruedas Python no editables (setuptools package-data) y cold-start seguro en Coolify.',
    ],
    architecture: 'ETL Python -> Hive Parquet (SSD) + analytics.duckdb -> FastAPI + scikit-learn -> Cloudflare Tunnel -> data.edmarod.com',
  },
  {
    slug: 'support-platform',
    statusId: 'support-platform',
    name: 'WhatsApp / Support Platform',
    tagline: 'Bandeja omnicanal en tiempo real con webhooks WhatsApp Cloud API (HMAC), PostgreSQL y Socket.IO.',
    phase: 'Live · VPS + Cloudflare Tunnel',
    liveUrl: 'https://support.edmarod.com',
    repoUrl: 'https://github.com/Edimar-star/support-platform',
    docsUrl: 'https://docs.edmarod.com/build-log/2026-12-08-fase-6-data-y-support/',
    stack: ['React 18', 'TypeScript', 'Vite', 'Flask', 'SQLAlchemy 2', 'PostgreSQL', 'Socket.IO', 'Gunicorn gevent'],
    problem: 'Equipos de soporte necesitan gestionar conversaciones WhatsApp en tiempo real con trazabilidad de webhooks, idempotencia y control de SLA.',
    solution: 'Build Docker multi-stage (Node 22 → Python 3.12 no-root) sirviendo React + TS y Flask-SocketIO desde el mismo origen sobre PostgreSQL aislado, con simulador integrado de cliente WhatsApp e inspector JSON de webhooks.',
    features: [
      'Inbox omnicanal en vivo (Socket.IO WebSockets sobre Gunicorn gevent), notas internas y respuestas rápidas',
      'Pipeline real de webhooks Meta: verificación hub.challenge, validación HMAC-SHA256 e idempotencia por wamid',
      'Simulador de teléfono WhatsApp en la UI que dispara payloads firmados por el pipeline productivo',
      'Base PostgreSQL dedicada (support_platform) con auto-triage por prioridad y reseteo demo en 1 clic',
    ],
    challenges: [
      'Compatibilizar WebSockets bidireccionales en Python 3.12 detrás de Cloudflare Tunnel y Traefik mediante gevent-websocket en mismo origen.',
      'Probar idempotencia real ante reintentos de Meta deduplicando eventos por external_message_id sin duplicar mensajes.',
    ],
    architecture: 'React + TS (mismo origen) <-> Socket.IO / REST <-> Flask + Gunicorn gevent <-> PostgreSQL (DB aislada) + Redis',
  },
];