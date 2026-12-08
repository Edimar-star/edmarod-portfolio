import type { DrawerView } from '../ui/renderers'

export interface HighwayStop {
  id: string
  index: string
  shortLabel: string
  title: string
  subtitle: string
  code: string
  accentHex: string
  z: number
  drawerView: DrawerView
  statusId?: string
  buildingModel: string
  secondaryBuildingModel: string
  propModel?: string
  containerVariant: 'shipping-container-a' | 'shipping-container-b' | 'shipping-container-c'
}

export const STOP_SPACING = 230
export const FIRST_STOP_Z = -210
export const ROUTE_LOOP_LENGTH = STOP_SPACING * 9 + 140

export const HIGHWAY_STOPS: HighwayStop[] = [
  {
    id: 'about',
    index: '01',
    shortLabel: 'About',
    title: 'HQ · Edilberto Rodríguez',
    subtitle: 'Barranquilla · B.Sc. Uninorte · Bio & Contact',
    code: 'EDMR-01',
    accentHex: '#f59e0b',
    z: FIRST_STOP_Z - STOP_SPACING * 0,
    drawerView: { kind: 'about' },
    buildingModel: 'building-d',
    secondaryBuildingModel: 'building-h',
    propModel: 'solar-panel-landscape-group',
    containerVariant: 'shipping-container-a',
  },
  {
    id: 'experience',
    index: '02',
    shortLabel: 'Experience',
    title: 'Career Depot · Experience',
    subtitle: 'Energía Solar ERP · Colurs Fintech · AWS · Appalanca',
    code: 'EDMR-02',
    accentHex: '#fb923c',
    z: FIRST_STOP_Z - STOP_SPACING * 1,
    drawerView: { kind: 'experience' },
    buildingModel: 'building-o',
    secondaryBuildingModel: 'building-d',
    propModel: 'solar-panel-landscape-group',
    containerVariant: 'shipping-container-b',
  },
  {
    id: 'skills',
    index: '03',
    shortLabel: 'Skills',
    title: 'Tech Stack & Credentials',
    subtitle: 'Python · Django · AWS · Terraform · DuckDB · Security',
    code: 'EDMR-03',
    accentHex: '#38bdf8',
    z: FIRST_STOP_Z - STOP_SPACING * 2,
    drawerView: { kind: 'skills' },
    buildingModel: 'building-h',
    secondaryBuildingModel: 'building-s',
    propModel: 'detail-tank-large',
    containerVariant: 'shipping-container-c',
  },
  {
    id: 'wegotyou',
    index: '04',
    shortLabel: 'WeGotYou',
    title: 'Depot 01 · WeGotYou',
    subtitle: 'Marketplace · Go · Kong 3.7 · Socket.IO · LiteLLM',
    code: 'WGY-04',
    accentHex: '#10b981',
    z: FIRST_STOP_Z - STOP_SPACING * 3,
    drawerView: { kind: 'project', slug: 'wegotyou' },
    statusId: 'wegotyou',
    buildingModel: 'building-j',
    secondaryBuildingModel: 'building-h',
    propModel: 'water-tower',
    containerVariant: 'shipping-container-a',
  },
  {
    id: 'data-platform',
    index: '05',
    shortLabel: 'Data / ML',
    title: 'Depot 02 · Data / ML Lakehouse',
    subtitle: 'DuckDB · 106k Parquet Rows · Wildfire ML (0.9164 AUC)',
    code: 'DATA-05',
    accentHex: '#f97316',
    z: FIRST_STOP_Z - STOP_SPACING * 4,
    drawerView: { kind: 'project', slug: 'data-platform' },
    statusId: 'data-platform',
    buildingModel: 'building-s',
    secondaryBuildingModel: 'building-d',
    propModel: 'detail-tank-large',
    containerVariant: 'shipping-container-b',
  },
  {
    id: 'support-platform',
    index: '06',
    shortLabel: 'Support',
    title: 'Depot 03 · WhatsApp Support',
    subtitle: 'React + Flask · Socket.IO · HMAC-SHA256 Webhooks',
    code: 'SUPP-06',
    accentHex: '#22c55e',
    z: FIRST_STOP_Z - STOP_SPACING * 5,
    drawerView: { kind: 'project', slug: 'support-platform' },
    statusId: 'support-platform',
    buildingModel: 'building-h',
    secondaryBuildingModel: 'building-j',
    propModel: 'solar-panel-landscape-group',
    containerVariant: 'shipping-container-c',
  },
  {
    id: 'excel-engine',
    index: '07',
    shortLabel: 'Excel',
    title: 'Depot 04 · Excel Engine',
    subtitle: 'FastAPI · Declarative YAML · AST Safe Evaluator',
    code: 'XLSX-07',
    accentHex: '#0ea5e9',
    z: FIRST_STOP_Z - STOP_SPACING * 6,
    drawerView: { kind: 'project', slug: 'excel-engine' },
    statusId: 'excel-engine',
    buildingModel: 'building-d',
    secondaryBuildingModel: 'building-o',
    propModel: 'detail-tank-large',
    containerVariant: 'shipping-container-a',
  },
  {
    id: 'docs-hub',
    index: '08',
    shortLabel: 'Docs Hub',
    title: 'Depot 05 · Docs Hub',
    subtitle: 'Astro 5 · Starlight · Build Logs & Public ADRs',
    code: 'DOCS-08',
    accentHex: '#a78bfa',
    z: FIRST_STOP_Z - STOP_SPACING * 7,
    drawerView: { kind: 'project', slug: 'docs-hub' },
    statusId: 'docs-hub',
    buildingModel: 'building-j',
    secondaryBuildingModel: 'building-s',
    propModel: 'solar-panel-landscape-group',
    containerVariant: 'shipping-container-b',
  },
  {
    id: 'engineering-platform',
    index: '09',
    shortLabel: 'Platform',
    title: 'Depot 06 · Platform Core',
    subtitle: 'Zero Public Ports · Tunnel · Tailscale · Restic R2',
    code: 'CORE-09',
    accentHex: '#06b6d4',
    z: FIRST_STOP_Z - STOP_SPACING * 8,
    drawerView: { kind: 'project', slug: 'engineering-platform' },
    statusId: 'platform',
    buildingModel: 'building-o',
    secondaryBuildingModel: 'building-j',
    propModel: 'water-tower',
    containerVariant: 'shipping-container-c',
  },
]

export const STOP_BY_ID: Record<string, HighwayStop> = Object.fromEntries(
  HIGHWAY_STOPS.map((s) => [s.id, s]),
)
