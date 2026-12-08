export type StationKind = 'about' | 'experience' | 'skills' | 'project'

export type MachineKind =
  | 'solar-core'
  | 'foundry-furnace'
  | 'botanical-atrium'
  | 'microservice-nexus'
  | 'satellite-observatory'
  | 'signal-relay'
  | 'yaml-press'
  | 'knowledge-pavilion'
  | 'platform-vault'

export interface FoundryStation {
  id: string
  index: string
  kind: StationKind
  machine: MachineKind
  label: string
  shortLabel: string
  subtitle: string
  accent: string
  kw: number
  x: number
  z: number
  elevation: number
  platformRadius: number
  projectSlug?: string
}

export const FOUNDRY_STATIONS: FoundryStation[] = [
  {
    id: 'about',
    index: '00',
    kind: 'about',
    machine: 'solar-core',
    label: 'Solar Core · About Me',
    shortLabel: 'Solar Core',
    subtitle: 'Edilberto Rodríguez · Barranquilla',
    accent: '#c87d4b',
    kw: 120,
    x: 0,
    z: 0,
    elevation: 0.7,
    platformRadius: 4.5,
  },
  {
    id: 'experience',
    index: '01',
    kind: 'experience',
    machine: 'foundry-furnace',
    label: 'Foundry Hall · Experience',
    shortLabel: 'Experience',
    subtitle: 'Energía Solar · Colurs · AWS · Appalanca',
    accent: '#d97706',
    kw: 140,
    x: 0,
    z: -14.2,
    elevation: 0.45,
    platformRadius: 3.9,
  },
  {
    id: 'skills',
    index: '02',
    kind: 'skills',
    machine: 'botanical-atrium',
    label: 'Conservatory · Skills & Edu',
    shortLabel: 'Skills & Edu',
    subtitle: 'Python · Django · AWS · Uninorte',
    accent: '#2563eb',
    kw: 95,
    x: 13.2,
    z: -8.2,
    elevation: 0.5,
    platformRadius: 3.5,
  },
  {
    id: 'wegotyou',
    index: '03',
    kind: 'project',
    projectSlug: 'wegotyou',
    machine: 'microservice-nexus',
    label: 'WeGotYou Marketplace',
    shortLabel: 'WeGotYou',
    subtitle: 'Go · Kong 3.7 · Socket.IO · LiteLLM',
    accent: '#059669',
    kw: 110,
    x: 15.2,
    z: 4.4,
    elevation: 0.35,
    platformRadius: 3.6,
  },
  {
    id: 'data-platform',
    index: '04',
    kind: 'project',
    projectSlug: 'data-platform',
    machine: 'satellite-observatory',
    label: 'Data / ML Observatory',
    shortLabel: 'Data / ML',
    subtitle: 'DuckDB · Hive Parquet · ROC-AUC 0.916',
    accent: '#ea580c',
    kw: 105,
    x: 8.4,
    z: 14.2,
    elevation: 0.55,
    platformRadius: 3.6,
  },
  {
    id: 'support-platform',
    index: '05',
    kind: 'project',
    projectSlug: 'support-platform',
    machine: 'signal-relay',
    label: 'WhatsApp Support Relay',
    shortLabel: 'Support',
    subtitle: 'React TS · Flask · Socket.IO · HMAC',
    accent: '#16a34a',
    kw: 90,
    x: -8.4,
    z: 14.2,
    elevation: 0.4,
    platformRadius: 3.5,
  },
  {
    id: 'excel-engine',
    index: '06',
    kind: 'project',
    projectSlug: 'excel-engine',
    machine: 'yaml-press',
    label: 'Excel Automation Press',
    shortLabel: 'Excel Engine',
    subtitle: 'YAML Rules · AST Safe Eval · FastAPI',
    accent: '#0284c7',
    kw: 80,
    x: -15.2,
    z: 4.4,
    elevation: 0.35,
    platformRadius: 3.5,
  },
  {
    id: 'docs-hub',
    index: '07',
    kind: 'project',
    projectSlug: 'docs-hub',
    machine: 'knowledge-pavilion',
    label: 'Engineering Docs Pavilion',
    shortLabel: 'Docs Hub',
    subtitle: 'Astro 5 · Starlight · Build Logs & ADRs',
    accent: '#7c3aed',
    kw: 75,
    x: -13.2,
    z: -8.2,
    elevation: 0.45,
    platformRadius: 3.4,
  },
  {
    id: 'engineering-platform',
    index: '08',
    kind: 'project',
    projectSlug: 'engineering-platform',
    machine: 'platform-vault',
    label: 'Zero-SPOF Platform Vault',
    shortLabel: 'Platform',
    subtitle: '0 Public Ports · Restic R2 · Status Edge',
    accent: '#0891b2',
    kw: 135,
    x: 0,
    z: 18.5,
    elevation: 0.3,
    platformRadius: 3.7,
  },
]

export const STATION_BY_ID: Record<string, FoundryStation> = Object.fromEntries(
  FOUNDRY_STATIONS.map((s) => [s.id, s]),
)

export const TOTAL_GRID_KW = FOUNDRY_STATIONS.reduce((sum, s) => sum + s.kw, 0)
