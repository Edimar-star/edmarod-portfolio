import './styles/main.css'
import { PROFILE } from './data/profile'
import { PROJECT_BY_SLUG } from './data/projects'
import {
  isWebGLAvailable,
  SolarFoundryScene,
  type GridProgress,
  type StationAnchor,
} from './foundry/SolarFoundryScene'
import { FOUNDRY_STATIONS, STATION_BY_ID, type FoundryStation } from './foundry/stations'
import { fetchEcosystemTelemetry, type EcosystemTelemetry } from './services/status'
import { renderDrawer, type DrawerView } from './ui/renderers'

class SolarFoundryApp {
  private scene: SolarFoundryScene | null = null
  private telemetry: EcosystemTelemetry | null = null
  private pinEls = new Map<string, HTMLButtonElement>()
  private openDrawerView: DrawerView | null = null
  private proximityStation: FoundryStation | null = null
  private hoveredId: string | null = null
  private welcomeVisible = true
  private overdriveCelebrated = false

  constructor() {
    this.mountUI()
    this.initScene()
    this.bindEvents()
    this.handleInitialRoute()
    this.loadTelemetry()
    window.setInterval(() => this.loadTelemetry(), 60_000)
  }

  private mountUI(): void {
    const app = document.getElementById('app')!
    app.innerHTML = `
      <div id="foundry-host"></div>
      <div id="pins-layer"></div>

      <header class="hud-top">
        <button type="button" class="pill-card brand-pill" data-select-station="about">
          <span class="brand-badge">ER</span>
          <span class="brand-meta">
            <strong>${PROFILE.shortName}</strong>
            <span>THE SOLAR FOUNDRY · SYSTEMS PORTFOLIO</span>
          </span>
        </button>

        <nav class="pill-card nav-bar" aria-label="Stations">
          <button type="button" class="nav-btn" data-select-station="about">About Me</button>
          <button type="button" class="nav-btn" data-select-station="experience">Experience</button>
          <button type="button" class="nav-btn" data-select-station="skills">Skills &amp; Edu</button>
          <button type="button" class="nav-btn" data-open-drawer="projects-all">Live Systems (6)</button>
        </nav>

        <div class="pill-card top-right">
          <a href="${PROFILE.statusUrl}" target="_blank" rel="noopener noreferrer" class="status-live">
            <span class="status-dot"></span>
            <span id="status-text">Checking telemetry...</span>
          </a>
          <a class="top-link" href="${PROFILE.linkedin}" target="_blank" rel="noopener noreferrer">LinkedIn</a>
          <a class="top-link" href="${PROFILE.github}" target="_blank" rel="noopener noreferrer">GitHub</a>
        </div>
      </header>

      <div id="welcome-overlay" class="welcome-overlay">
        <div class="welcome-card">
          <div class="kicker">THE SOLAR FOUNDRY · ${PROFILE.location}</div>
          <h1>${PROFILE.shortName}</h1>
          <p>
            <strong>${PROFILE.headline}</strong>. Inspired by my industrial ERP work at
            <strong>Energía Solar</strong>, fintech integrations at <strong>Colurs</strong>, and cloud data platforms:
            click any architectural station (or pilot the solar drone with <strong>WASD</strong>) to dispatch golden solar billets, energize the foundry grid, and explore my real experience &amp; 6 live production systems.
          </p>
          <div class="btn-row">
            <button type="button" class="btn btn-coral" id="btn-enter-foundry">Enter the Foundry ⚡</button>
            <button type="button" class="btn btn-ink" data-select-station="experience">Career &amp; CV</button>
            <button type="button" class="btn btn-paper" data-open-drawer="projects-all">6 Live Projects</button>
          </div>
        </div>
      </div>

      <div id="zone-prompt" class="zone-prompt" role="status">
        <div>
          <strong id="zone-prompt-title">SOLAR CORE</strong>
          <span id="zone-prompt-sub">Press Enter to inspect station</span>
        </div>
        <button type="button" class="btn btn-coral" id="btn-open-proximity" style="padding:6px 13px;border-radius:999px;">
          Inspect [Enter]
        </button>
      </div>

      <aside class="pill-card grid-hud" aria-label="Solar Foundry Grid Output">
        <div class="grid-top">
          <span class="grid-kw"><span id="hud-kw">120</span> <small>/ 950 kW</small></span>
          <span id="hud-stations" class="grid-stations">1 / 9 ONLINE</span>
        </div>
        <div class="grid-bar-track"><div id="hud-grid-fill" class="grid-bar-fill"></div></div>
        <div class="grid-actions">
          <button type="button" class="mini-btn accent" id="btn-energize-all">Energize Full Grid ⚡</button>
          <button type="button" class="mini-btn" id="btn-overview">Reset View</button>
        </div>
      </aside>

      <aside class="pill-card controls-hud">
        <span>Click station to energize</span>
        <span>·</span>
        <span>Drag to orbit</span>
        <span>·</span>
        <span>WASD pilot drone</span>
      </aside>

      <div id="drawer-backdrop" class="drawer-backdrop" aria-hidden="true">
        <div id="drawer" class="drawer" role="dialog" aria-modal="true"></div>
      </div>

      <div id="toast" class="toast" style="display:none;"></div>
    `

    const pinsLayer = document.getElementById('pins-layer')!
    for (const st of FOUNDRY_STATIONS) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = `station-pin${st.id === 'about' ? ' energized' : ''}`
      btn.style.setProperty('--pin-accent', st.accent)
      btn.innerHTML = `
        <span class="pin-led"></span>
        <span>${st.shortLabel.toUpperCase()}</span>
        <span class="pin-meta" data-pin-meta="${st.id}">${st.kw} kW</span>
      `
      btn.addEventListener('click', () => this.selectStation(st))
      pinsLayer.appendChild(btn)
      this.pinEls.set(st.id, btn)
    }
  }

  private initScene(): void {
    const host = document.getElementById('foundry-host')!
    if (!isWebGLAvailable()) {
      this.dismissWelcome()
      this.openDrawer({ kind: 'about' })
      return
    }

    this.scene = new SolarFoundryScene(host, {
      onHoverChange: (id) => {
        this.hoveredId = id
        this.syncPinHighlights()
      },
      onSelectStation: (st) => this.selectStation(st),
      onProximityChange: (st) => this.handleProximity(st),
      onGridProgress: (prog) => this.updateGridHud(prog),
      onAnchorsUpdate: (anchors) => this.positionPins(anchors),
    })
  }

  private handleInitialRoute(): void {
    const path = window.location.pathname.replace(/\/+$/, '') || '/'
    if (path === '/experience') {
      this.selectStation(STATION_BY_ID.experience)
    } else if (path === '/skills') {
      this.selectStation(STATION_BY_ID.skills)
    } else if (path === '/projects' || path === '/systems') {
      this.openDrawer({ kind: 'projects-all' })
    } else if (path.startsWith('/projects/')) {
      const slug = path.replace('/projects/', '')
      if (PROJECT_BY_SLUG[slug] && STATION_BY_ID[slug]) {
        this.selectStation(STATION_BY_ID[slug])
      }
    }
  }

  private dismissWelcome(): void {
    if (!this.welcomeVisible) return
    this.welcomeVisible = false
    document.getElementById('welcome-overlay')!.classList.add('hidden')
  }

  private showToast(msg: string): void {
    const el = document.getElementById('toast')!
    el.textContent = msg
    el.style.display = 'block'
    window.clearTimeout(Number(el.dataset.tid || 0))
    const tid = window.setTimeout(() => {
      el.style.display = 'none'
    }, 3000)
    el.dataset.tid = String(tid)
  }

  private positionPins(anchors: StationAnchor[]): void {
    const hideAll = Boolean(this.openDrawerView)
    for (const a of anchors) {
      const el = this.pinEls.get(a.id)
      if (!el) continue
      if (hideAll || !a.visible) {
        el.style.display = 'none'
        continue
      }
      el.style.display = 'inline-flex'
      el.style.left = `${a.x.toFixed(1)}px`
      el.style.top = `${a.y.toFixed(1)}px`
      el.classList.toggle('energized', a.energized)
    }
  }

  private syncPinHighlights(): void {
    for (const [id, el] of this.pinEls.entries()) {
      el.classList.toggle('active', id === this.hoveredId)
    }
  }

  private updateGridHud(prog: GridProgress): void {
    document.getElementById('hud-kw')!.textContent = String(prog.activeKw)
    document.getElementById('hud-stations')!.textContent = `${prog.energizedCount} / ${prog.totalCount} ONLINE`
    const pct = Math.round((prog.activeKw / prog.totalKw) * 100)
    document.getElementById('hud-grid-fill')!.style.width = `${pct}%`

    if (prog.overdrive && !this.overdriveCelebrated) {
      this.overdriveCelebrated = true
      this.showToast(`⚡ Full Solar Grid Online — ${prog.totalKw} kW across all 9 stations!`)
    }
  }

  private handleProximity(st: FoundryStation | null): void {
    this.proximityStation = st
    const prompt = document.getElementById('zone-prompt')!
    if (st && !this.openDrawerView && !this.welcomeVisible) {
      document.getElementById('zone-prompt-title')!.textContent = st.label
      document.getElementById('zone-prompt-sub')!.textContent = st.subtitle
      prompt.classList.add('visible')
    } else {
      prompt.classList.remove('visible')
    }
  }

  private stationToDrawer(st: FoundryStation): DrawerView {
    if (st.kind === 'project' && st.projectSlug) {
      return { kind: 'project', slug: st.projectSlug }
    }
    if (st.kind === 'experience') return { kind: 'experience' }
    if (st.kind === 'skills') return { kind: 'skills' }
    return { kind: 'about' }
  }

  private selectStation(st: FoundryStation): void {
    this.dismissWelcome()
    this.scene?.focusStation(st.id)
    this.openDrawer(this.stationToDrawer(st))
  }

  private openDrawer(view: DrawerView): void {
    this.dismissWelcome()
    this.openDrawerView = view
    this.scene?.setPaused(true)
    document.getElementById('zone-prompt')!.classList.remove('visible')

    const drawer = document.getElementById('drawer')!
    drawer.innerHTML = renderDrawer(view, this.telemetry)
    const backdrop = document.getElementById('drawer-backdrop')!
    backdrop.classList.add('open')
    backdrop.setAttribute('aria-hidden', 'false')
  }

  private closeDrawer(): void {
    this.openDrawerView = null
    this.scene?.setPaused(false)
    this.scene?.focusStation(null)
    const backdrop = document.getElementById('drawer-backdrop')!
    backdrop.classList.remove('open')
    backdrop.setAttribute('aria-hidden', 'true')
  }

  private async loadTelemetry(): Promise<void> {
    const data = await fetchEcosystemTelemetry()
    const statusText = document.getElementById('status-text')!
    if (!data) {
      statusText.textContent = 'Edge Systems Live'
      return
    }
    this.telemetry = data
    this.scene?.applyTelemetry(data)

    const active = Object.values(data.services).filter((s) => s.status === 'operational').length
    statusText.textContent = `${active} Systems Operational`

    for (const st of FOUNDRY_STATIONS) {
      if (!st.projectSlug) continue
      const key = st.projectSlug === 'engineering-platform' ? 'platform' : st.projectSlug
      const svc = data.services[key]
      const metaEl = document.querySelector<HTMLElement>(`[data-pin-meta="${st.id}"]`)
      if (metaEl && svc?.latencyMs != null) {
        metaEl.textContent = `${svc.latencyMs}ms · ${st.kw}kW`
      }
    }

    if (this.openDrawerView) {
      document.getElementById('drawer')!.innerHTML = renderDrawer(this.openDrawerView, this.telemetry)
    }
  }

  private bindEvents(): void {
    document.getElementById('btn-enter-foundry')!.addEventListener('click', () => {
      this.dismissWelcome()
    })

    document.getElementById('btn-energize-all')!.addEventListener('click', () => {
      this.dismissWelcome()
      this.scene?.energizeAll()
      this.showToast('Dispatching solar billets to all foundry stations...')
    })

    document.getElementById('btn-overview')!.addEventListener('click', () => {
      this.closeDrawer()
    })

    document.getElementById('btn-open-proximity')!.addEventListener('click', () => {
      if (this.proximityStation) this.selectStation(this.proximityStation)
    })

    document.addEventListener('click', (e) => {
      const el = e.target as HTMLElement | null
      if (!el) return

      if (el.id === 'drawer-backdrop' || el.closest('[data-close-drawer]')) {
        this.closeDrawer()
        return
      }

      const stBtn = el.closest<HTMLElement>('[data-select-station]')
      if (stBtn?.dataset.selectStation && STATION_BY_ID[stBtn.dataset.selectStation]) {
        this.selectStation(STATION_BY_ID[stBtn.dataset.selectStation])
        return
      }

      const tpProj = el.closest<HTMLElement>('[data-teleport-project]')
      if (tpProj?.dataset.teleportProject && STATION_BY_ID[tpProj.dataset.teleportProject]) {
        this.selectStation(STATION_BY_ID[tpProj.dataset.teleportProject])
        return
      }

      const openDr = el.closest<HTMLElement>('[data-open-drawer]')
      if (openDr?.dataset.openDrawer) {
        const key = openDr.dataset.openDrawer
        if (key === 'about' || key === 'experience' || key === 'skills' || key === 'projects-all') {
          this.openDrawer({ kind: key })
        }
      }
    })

    window.addEventListener('keydown', (e) => {
      if (
        this.welcomeVisible &&
        ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)
      ) {
        this.dismissWelcome()
      }
      if (e.code === 'Escape' && this.openDrawerView) {
        this.closeDrawer()
      } else if (e.code === 'Enter' && !this.openDrawerView && this.proximityStation && !this.welcomeVisible) {
        this.selectStation(this.proximityStation)
      }
    })
  }
}

new SolarFoundryApp()
