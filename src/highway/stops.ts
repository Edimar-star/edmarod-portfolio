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
  /** Opens a CV drawer OR transitions directly into World 2 (Projects Cargo Port) */
  drawerView?: DrawerView
  opensWorld?: 'port'
  buildingModel: string
  secondaryBuildingModel: string
  propModel?: string
  containerVariant: 'shipping-container-a' | 'shipping-container-b' | 'shipping-container-c'
}

export const STOP_SPACING = 260
export const FIRST_STOP_Z = -220
export const ROUTE_LOOP_LENGTH = STOP_SPACING * 4 + 180

/**
 * Clean, scalable 4-Exit Highway Corridor:
 * 01 About · 02 Experience · 03 Skills · 04 Projects Cargo Port (World 2!)
 * Keeps the top route bar crisp no matter if there are 6, 20, or 50 projects.
 */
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
    id: 'projects-port',
    index: '04',
    shortLabel: 'Crane Yard →',
    title: 'Container Terminal · Projects',
    subtitle: 'Operate the giant gantry crane to grab & scan every live project',
    code: 'YARD-04',
    accentHex: '#10b981',
    z: FIRST_STOP_Z - STOP_SPACING * 3,
    opensWorld: 'port',
    buildingModel: 'building-j',
    secondaryBuildingModel: 'building-o',
    propModel: 'water-tower',
    containerVariant: 'shipping-container-a',
  },
]
