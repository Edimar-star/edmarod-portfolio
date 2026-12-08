export type GeometryKind =
  | 'marketplace-nexus'
  | 'geospatial-globe'
  | 'signal-prism'
  | 'matrix-cube'
  | 'knowledge-strata'
  | 'platform-torus'

export interface ProjectLink {
  label: string
  url: string
}

export interface ProjectMetric {
  label: string
  value: string
}

export interface Project {
  index: string
  slug: string
  statusId: string
  name: string
  shortName: string
  category: 'edge' | 'vps' | 'data-ai'
  tagline: string
  phase: string
  accentHex: string
  geometryKind: GeometryKind
  orbitRadius: number
  orbitAngle: number
  orbitHeight: number
  liveUrl: string
  secondaryLinks?: ProjectLink[]
  repoUrl: string
  docsUrl: string
  metrics: ProjectMetric[]
  stack: string[]
  problem: string
  solution: string
  features: string[]
  challenges: string[]
  architecture: string[]
}

export const PROJECTS: Project[] = [
  {
    index: '01',
    slug: 'wegotyou',
    statusId: 'wegotyou',
    name: 'WeGotYou',
    shortName: 'WeGotYou',
    category: 'data-ai',
    tagline: 'Marketplace full-stack con apps Customer/Provider, Admin Hub, Socket.IO y agente IA LiteLLM.',
    phase: 'Live · Edge + VPS',
    accentHex: '#10b981',
    geometryKind: 'marketplace-nexus',
    orbitRadius: 6.8,
    orbitAngle: 0.25,
    orbitHeight: 1.15,
    liveUrl: 'https://wegotyou.edmarod.com',
    secondaryLinks: [
      { label: 'Customer App', url: 'https://wegotyou.edmarod.com' },
      { label: 'Provider App', url: 'https://wegotyou-provider.edmarod.com' },
      { label: 'Admin Hub', url: 'https://wegotyou-admin.edmarod.com' },
      { label: 'API Gateway', url: 'https://wegotyou-api.edmarod.com' },
    ],
    repoUrl: 'https://github.com/Edimar-star/wegotyou',
    docsUrl: 'https://docs.edmarod.com/build-log/2026-12-07-fase-5-wegotyou/',
    metrics: [
      { label: 'Superficies Live', value: '4 subdominios' },
      { label: 'PostgreSQL', value: '58 tablas (R2 OK)' },
      { label: 'AI Agent Tools', value: '19 tools · 10/min' },
    ],
    stack: ['Go', 'Kong 3.7', 'Socket.IO', 'FastAPI + LiteLLM', 'React + Vite', 'Expo Web', 'PostgreSQL', 'Redis'],
    problem: 'Conectar clientes y proveedores requiere verificación KYC, mensajería en tiempo real, panel administrativo y asistencia IA sin exponer secretos ni abrir puertos.',
    solution: 'Monolito modular Go + Socket.IO + agente Python LiteLLM tras Kong 3.7 inmutable en el VPS, sirviendo 3 frontends en Cloudflare Workers Static Assets ($0/mes).',
    features: [
      'Customer App, Provider App (Expo Web SPA) y Admin Hub desplegados en Cloudflare Edge',
      'Kong 3.7 horneado en GHCR con CORS estricto y rate-limiting por ruta (120/min, 20/min auth, 10/min agente)',
      'Base PostgreSQL aislada con 58 tablas y prueba real de restore desde Cloudflare R2',
      'Agente conversacional multi-proveedor (LiteLLM) y reseteo diario idempotente',
    ],
    challenges: [
      'Hornear kong.prod.yml en imagen inmutable GHCR validada por kong config parse en CI.',
      'Transformar import.meta de zustand en Expo Web y crear stub seguro para react-native-maps.',
    ],
    architecture: ['Cloudflare Edge (3 SPAs)', 'Cloudflare Tunnel', 'Kong 3.7', 'Go + Socket.IO + LiteLLM', 'PostgreSQL + Redis'],
  },
  {
    index: '02',
    slug: 'data-platform',
    statusId: 'data-platform',
    name: 'Data / ML Platform',
    shortName: 'Data / ML',
    category: 'data-ai',
    tagline: 'Lakehouse geoespacial (DuckDB + Hive Parquet) y ML de riesgo de incendios, clima y NDVI.',
    phase: 'Live · VPS Lakehouse',
    accentHex: '#f97316',
    geometryKind: 'geospatial-globe',
    orbitRadius: 7.4,
    orbitAngle: 1.32,
    orbitHeight: -0.95,
    liveUrl: 'https://data.edmarod.com',
    secondaryLinks: [
      { label: 'Dashboard Mapa & ML', url: 'https://data.edmarod.com' },
      { label: 'Swagger API', url: 'https://data.edmarod.com/docs' },
    ],
    repoUrl: 'https://github.com/Edimar-star/data-platform',
    docsUrl: 'https://docs.edmarod.com/build-log/2026-12-08-fase-6-data-y-support/',
    metrics: [
      { label: 'Parquet Lake', value: '106,092 filas' },
      { label: 'Particiones Hive', value: '42 (SSD)' },
      { label: 'ML ROC-AUC', value: '0.9164' },
    ],
    stack: ['Python 3.12', 'DuckDB', 'Apache Parquet', 'scikit-learn', 'FastAPI', 'Leaflet', 'Chart.js'],
    problem: 'Analizar series climáticas, anomalías NDVI y focos de incendio suele exigir clústeres distribuidos costosos.',
    solution: 'ETL Medallion con Parquet particionado (year/region) sobre SSD local, consultas OLAP sub-50ms en DuckDB, modelo HistGradientBoosting y sandbox SQL read-only.',
    features: [
      'Mapa geoespacial Leaflet + tendencias mensuales Clima vs. NDVI desde Parquet en vivo',
      'Modelo WildfireRisk-HGB-v1 con split temporal (2020-2024 vs 2025-2026), atribución por factor y clima Open-Meteo',
      'Explorador SQL público con doble defensa: whitelist SELECT + DuckDB read_only sin acceso externo',
      'Suite pytest verificando ETL, ROC-AUC mínimo y 12 vectores de inyección SQL bloqueados',
    ],
    challenges: [
      'Bloquear lectura de archivos y DDL en DuckDB mediante enable_external_access=false y lock_configuration.',
      'Garantizar empaquetado de assets estáticos dentro de la rueda Python en Docker con aserción de build.',
    ],
    architecture: ['Medallion ETL', 'Hive Parquet (SSD)', 'DuckDB + scikit-learn', 'FastAPI + Leaflet', 'Cloudflare Tunnel'],
  },
  {
    index: '03',
    slug: 'support-platform',
    statusId: 'support-platform',
    name: 'WhatsApp / Support Platform',
    shortName: 'Support',
    category: 'vps',
    tagline: 'Inbox omnicanal en vivo con webhooks WhatsApp Cloud API (HMAC), PostgreSQL y Socket.IO.',
    phase: 'Live · VPS Realtime',
    accentHex: '#22c55e',
    geometryKind: 'signal-prism',
    orbitRadius: 6.9,
    orbitAngle: 2.38,
    orbitHeight: 1.35,
    liveUrl: 'https://support.edmarod.com',
    repoUrl: 'https://github.com/Edimar-star/support-platform',
    docsUrl: 'https://docs.edmarod.com/build-log/2026-12-08-fase-6-data-y-support/',
    metrics: [
      { label: 'Realtime', value: 'Socket.IO gevent' },
      { label: 'Seguridad Webhook', value: 'HMAC-SHA256' },
      { label: 'Idempotencia', value: 'Unique wamid' },
    ],
    stack: ['React 18', 'TypeScript', 'Vite', 'Flask', 'SQLAlchemy 2', 'PostgreSQL', 'Socket.IO', 'Gunicorn gevent'],
    problem: 'Gestionar soporte en tiempo real sobre WhatsApp exige idempotencia ante reintentos de webhooks, verificación criptográfica y WebSockets estables.',
    solution: 'Build multi-stage (Node 22 → Python 3.12 no-root) en mismo origen sirviendo React + TS y Flask-SocketIO sobre PostgreSQL aislado, con simulador WhatsApp integrado.',
    features: [
      'Inbox de 3 columnas en tiempo real con notas internas, respuestas rápidas y auto-triage',
      'Verificación Meta hub.challenge, firma X-Hub-Signature-256 y deduplicación por wamid',
      'Mini-teléfono cliente integrado e Inspector JSON en vivo para probar idempotencia 2x',
      'Base PostgreSQL dedicada (support_platform) y reseteo demo en 1 clic',
    ],
    challenges: [
      'Estabilizar WebSockets en Python 3.12 tras Cloudflare Tunnel y Traefik usando gevent-websocket.',
      'Aislar el registro de handlers Socket.IO por instancia de app factory para pruebas deterministas.',
    ],
    architecture: ['React + TS (SPA)', 'Socket.IO / REST', 'Flask + Gunicorn gevent', 'PostgreSQL Aislado', 'HMAC Webhooks'],
  },
  {
    index: '04',
    slug: 'excel-engine',
    statusId: 'excel-engine',
    name: 'Excel Automation Engine',
    shortName: 'Excel Engine',
    category: 'vps',
    tagline: 'Motor declarativo Python + YAML con evaluador AST seguro para transformar hojas de cálculo.',
    phase: 'Live · VPS Pilot',
    accentHex: '#38bdf8',
    geometryKind: 'matrix-cube',
    orbitRadius: 7.2,
    orbitAngle: 3.42,
    orbitHeight: -0.7,
    liveUrl: 'https://excel.edmarod.com',
    secondaryLinks: [
      { label: 'Web Demo', url: 'https://excel.edmarod.com' },
      { label: 'Swagger /docs', url: 'https://excel.edmarod.com/docs' },
    ],
    repoUrl: 'https://github.com/Edimar-star/excel-engine',
    docsUrl: 'https://docs.edmarod.com/build-log/2026-12-01-fases-3-y-4/',
    metrics: [
      { label: 'Seguridad', value: 'AST Safe Eval' },
      { label: 'Upload Sandbox', value: '5 MB TempDir' },
      { label: 'CI/CD', value: 'GHCR + Rollback' },
    ],
    stack: ['Python 3.12', 'FastAPI', 'YAML', 'AST Safe Eval', 'pandas', 'pytest', 'Docker', 'GHCR'],
    problem: 'Los procesos manuales sobre hojas de cálculo son frágiles, lentos y ejecutar expresiones arbitrarias con eval() expone a RCE.',
    solution: 'Motor basado en reglas YAML con evaluador AST restringido, presets ficticios en 1 clic, vista previa en navegador y pipeline GHCR con rolling updates.',
    features: [
      'Evaluador AST restringido bloqueando llamadas a funciones e introspección interna',
      'Edición YAML en vivo, vista previa de tabla resultante y descarga inmediata en .xlsx',
      'Subidas sandboxed de hasta 5 MB con limpieza automática en TemporaryDirectory',
      'Proyecto piloto que validó healthcheck, rollback automático y flujo ADR-002',
    ],
    challenges: [
      'Reemplazar pd.eval(engine="python") por un evaluador AST probado contra inyecciones en pytest.',
      'Estandarizar contenedores slim no-root con curl para compatibilidad con Coolify.',
    ],
    architecture: ['YAML Rules + XLSX', 'AST Safe Evaluator', 'FastAPI Sandbox', 'GHCR Immutable Image', 'Cloudflare Tunnel'],
  },
  {
    index: '05',
    slug: 'docs-hub',
    statusId: 'docs-hub',
    name: 'Engineering Docs Hub',
    shortName: 'Docs Hub',
    category: 'edge',
    tagline: 'Documentación viva, Build Log cronológico por fase y ADRs públicos del ecosistema.',
    phase: 'Live · Cloudflare Edge',
    accentHex: '#a78bfa',
    geometryKind: 'knowledge-strata',
    orbitRadius: 6.5,
    orbitAngle: 4.5,
    orbitHeight: 1.0,
    liveUrl: 'https://docs.edmarod.com',
    repoUrl: 'https://github.com/Edimar-star/edmarod-docs-hub',
    docsUrl: 'https://docs.edmarod.com/architecture/platform-overview/',
    metrics: [
      { label: 'Costo Hosting', value: '$0 / mes' },
      { label: 'PR Previews', value: 'Automáticas' },
      { label: 'Dependencia VPS', value: 'Cero (Edge)' },
    ],
    stack: ['Astro 5', 'Starlight', 'Cloudflare Workers Assets', 'GitHub Actions', 'Markdown'],
    problem: 'Las decisiones técnicas y lecciones operativas se pierden si no se documentan en paralelo al código.',
    solution: 'Hub estático en Cloudflare Edge que versiona Build Logs por fase, guías Git atómicas y Architecture Decision Records con Preview URLs en cada PR.',
    features: [
      'Build Log técnico documentando Fases 0 a 6 con errores reales y sus soluciones',
      'ADRs navegables (arquitectura Zero-SPOF y estándar de seguridad para demos)',
      'Búsqueda instantánea sin backend y disponibilidad independiente del VPS',
      'Despliegue continuo automático en merge a main',
    ],
    challenges: [
      'Configurar Wrangler Static Assets sin adaptadores SSR innecesarios ni errores BOM en Windows.',
      'Mantener sincronía continua entre cambios de infraestructura y documentación pública.',
    ],
    architecture: ['Git PR', 'GitHub Actions + CF Preview', 'Merge main', 'Cloudflare Edge CDN', 'docs.edmarod.com'],
  },
  {
    index: '06',
    slug: 'engineering-platform',
    statusId: 'platform',
    name: 'Engineering Platform',
    shortName: 'Platform Core',
    category: 'edge',
    tagline: 'Infraestructura endurecida: 0 puertos públicos, Cloudflare Tunnel, Tailscale, Restic R2 y Status Page.',
    phase: 'Operativa · Core Infra',
    accentHex: '#06b6d4',
    geometryKind: 'platform-torus',
    orbitRadius: 7.0,
    orbitAngle: 5.5,
    orbitHeight: -1.1,
    liveUrl: 'https://status.edmarod.com',
    secondaryLinks: [
      { label: 'System Status', url: 'https://status.edmarod.com' },
      { label: 'Status JSON API', url: 'https://status.edmarod.com/api/status' },
    ],
    repoUrl: 'https://github.com/Edimar-star/edmarod-platform',
    docsUrl: 'https://docs.edmarod.com/build-log/2026-11-29-fases-0-a-2/',
    metrics: [
      { label: 'Puertos Públicos', value: '0 abiertos' },
      { label: 'VPS Hardware', value: '32 GB / 500 GB' },
      { label: 'Backups R2', value: 'Restic Cifrado' },
    ],
    stack: ['Ubuntu 26.04', 'Docker', 'Coolify', 'Traefik', 'Cloudflare Tunnel', 'Tailscale', 'Restic + R2', 'Workers KV'],
    problem: 'Operar múltiples apps en un solo servidor sin aislamiento ni monitoreo externo crea riesgos de seguridad y puntos únicos de fallo.',
    solution: 'Plataforma reproducible con UFW + reglas persistentes DOCKER-USER (IPv4/IPv6), tráfico público solo por Cloudflare Tunnel, panel privado en Tailscale y monitor externo en Workers + Telegram.',
    features: [
      'Status Page y alertas Telegram corriendo en Cloudflare Edge (independiente del VPS)',
      'Aislamiento por contenedor, red Docker y rol/DB dedicada en PostgreSQL',
      'Observabilidad interna (Beszel, Dozzle, Uptime Kuma) accesible únicamente vía Tailscale',
      'Backups diarios cifrados con Restic hacia Cloudflare R2 validados con restore real',
    ],
    challenges: [
      'Bloquear el bypass de Docker sobre UFW mediante reglas persistentes DOCKER-USER.',
      'Compatibilizar SSH endurecido (Match Address) con la gestión interna local de Coolify.',
    ],
    architecture: ['Cloudflare Edge + Workers', 'Cloudflare Tunnel', 'Coolify + Traefik', 'Isolated Containers', 'Restic -> R2'],
  },
]

export const PROJECT_BY_SLUG: Record<string, Project> = Object.fromEntries(
  PROJECTS.map((p) => [p.slug, p]),
)
