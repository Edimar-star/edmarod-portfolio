export type ZoneKind = 'about' | 'experience' | 'skills' | 'project'

export interface WorldZone {
  id: string
  kind: ZoneKind
  label: string
  subtitle: string
  accent: string
  x: number
  z: number
  radius: number
  /** World heading (radians) where the car faces nicely when fast-travelling here */
  spawnHeading: number
  projectSlug?: string
}

export const WORLD_ZONES: WorldZone[] = [
  {
    id: 'about',
    kind: 'about',
    label: 'ABOUT ME',
    subtitle: 'Edilberto Rodríguez · Barranquilla',
    accent: '#ef5b3c',
    x: 0,
    z: 2,
    radius: 4.3,
    spawnHeading: Math.PI,
  },
  {
    id: 'experience',
    kind: 'experience',
    label: 'EXPERIENCE',
    subtitle: 'Energía Solar · Colurs · AWS · Appalanca',
    accent: '#d97706',
    x: 0,
    z: -24,
    radius: 4.5,
    spawnHeading: Math.PI * 0.5,
  },
  {
    id: 'skills',
    kind: 'skills',
    label: 'SKILLS & EDU',
    subtitle: 'Python · Django · AWS · Uninorte',
    accent: '#2563eb',
    x: 24,
    z: -16,
    radius: 4.3,
    spawnHeading: Math.PI * 0.15,
  },
  {
    id: 'wegotyou',
    kind: 'project',
    projectSlug: 'wegotyou',
    label: 'WEGOTYOU',
    subtitle: 'Marketplace · Go · Kong · LiteLLM',
    accent: '#10b981',
    x: 27,
    z: 7,
    radius: 4.3,
    spawnHeading: -Math.PI * 0.15,
  },
  {
    id: 'data-platform',
    kind: 'project',
    projectSlug: 'data-platform',
    label: 'DATA / ML',
    subtitle: 'DuckDB · Parquet · ROC-AUC 0.916',
    accent: '#f97316',
    x: 15,
    z: 26,
    radius: 4.3,
    spawnHeading: -Math.PI * 0.6,
  },
  {
    id: 'support-platform',
    kind: 'project',
    projectSlug: 'support-platform',
    label: 'SUPPORT',
    subtitle: 'WhatsApp HMAC · Socket.IO · Postgres',
    accent: '#16a34a',
    x: -10,
    z: 27,
    radius: 4.3,
    spawnHeading: -Math.PI * 0.85,
  },
  {
    id: 'excel-engine',
    kind: 'project',
    projectSlug: 'excel-engine',
    label: 'EXCEL ENGINE',
    subtitle: 'YAML + AST Safe Eval · FastAPI',
    accent: '#0284c7',
    x: -27,
    z: 14,
    radius: 4.3,
    spawnHeading: Math.PI * 0.85,
  },
  {
    id: 'docs-hub',
    kind: 'project',
    projectSlug: 'docs-hub',
    label: 'DOCS HUB',
    subtitle: 'Astro 5 · Starlight · ADRs',
    accent: '#7c3aed',
    x: -27,
    z: -10,
    radius: 4.3,
    spawnHeading: Math.PI * 0.65,
  },
  {
    id: 'engineering-platform',
    kind: 'project',
    projectSlug: 'engineering-platform',
    label: 'PLATFORM',
    subtitle: '0 Public Ports · Restic R2 · Status',
    accent: '#0891b2',
    x: -17,
    z: -24,
    radius: 4.3,
    spawnHeading: Math.PI * 0.35,
  },
]

export const ZONE_BY_ID: Record<string, WorldZone> = Object.fromEntries(
  WORLD_ZONES.map((z) => [z.id, z]),
)
