import './styles/main.css'
import { PROFILE } from './data/profile'
import { PROJECT_BY_SLUG } from './data/projects'
import { DrivingGame, isWebGLAvailable, type GameHudSnapshot } from './game/DrivingGame'
import { WORLD_ZONES, type WorldZone } from './game/worldZones'
import { fetchEcosystemTelemetry, type EcosystemTelemetry } from './services/status'
import { renderDrawer, type DrawerView } from './ui/renderers'

class InteractiveWorldApp {
  private game: DrivingGame | null = null
  private telemetry: EcosystemTelemetry | null = null
  private activeZone: WorldZone | null = null
  private openDrawerView: DrawerView | null = null
  private welcomeVisible = true
  private touchState = { throttle: 0, steer: 0, boost: false }

  constructor() {
    this.mountUI()
    this.initGame()
    this.bindEvents()
    this.handleInitialRoute()
    this.loadTelemetry()
    window.setInterval(() => this.loadTelemetry(), 60_000)
  }

  private mountUI(): void {
    const app = document.getElementById('app')!
    app.innerHTML = `
      <div id="game-host"></div>

      <header class="hud-top">
        <button type="button" class="pill-card brand-pill" data-open-drawer="about">
          <span class="brand-badge">ER</span>
          <span class="brand-meta">
            <strong>${PROFILE.shortName}</strong>
            <span>SOFTWARE &amp; PLATFORM ENGINEER</span>
          </span>
        </button>

        <nav class="pill-card nav-bar" aria-label="Fast Travel">
          <button type="button" class="nav-btn" data-fast-travel="about">About Me</button>
          <button type="button" class="nav-btn" data-fast-travel="experience">Experience</button>
          <button type="button" class="nav-btn" data-fast-travel="skills">Skills &amp; Edu</button>
          <button type="button" class="nav-btn" data-open-drawer="projects-all">Projects (6)</button>
        </nav>

        <div class="pill-card top-right">
          <a href="${PROFILE.statusUrl}" target="_blank" rel="noopener noreferrer" class="status-live" id="status-chip">
            <span class="status-dot"></span>
            <span id="status-text">Checking status...</span>
          </a>
          <a class="top-link" href="${PROFILE.linkedin}" target="_blank" rel="noopener noreferrer">LinkedIn</a>
          <a class="top-link" href="${PROFILE.github}" target="_blank" rel="noopener noreferrer">GitHub</a>
        </div>
      </header>

      <div id="welcome-overlay" class="welcome-overlay">
        <div class="welcome-card">
          <div class="kicker">${PROFILE.location} · Interactive 3D Portfolio</div>
          <h1>Hi, I'm ${PROFILE.shortName}.</h1>
          <p>
            <strong>${PROFILE.headline}</strong>. Drive the rally buggy around the sunlit circuit to explore my career at
            <strong>Energía Solar</strong> &amp; <strong>Colurs</strong>, smash bowling pins, jump ramps, and test all <strong>6 live production systems</strong> — or use the top bar to jump anywhere in 1 click.
          </p>
          <div class="key-hints">
            <span><kbd class="keycap">W A S D</kbd> / <kbd class="keycap">Arrows</kbd> Drive</span>
            <span><kbd class="keycap">Space</kbd> / <kbd class="keycap">Shift</kbd> Turbo</span>
            <span><kbd class="keycap">Enter</kbd> Open Zone</span>
            <span><kbd class="keycap">R</kbd> Reset Car</span>
          </div>
          <div class="btn-row">
            <button type="button" class="btn btn-coral" id="btn-start-driving">Start Driving →</button>
            <button type="button" class="btn btn-ink" data-open-drawer="experience">View Experience &amp; CV</button>
            <button type="button" class="btn btn-paper" data-open-drawer="projects-all">6 Live Projects</button>
          </div>
        </div>
      </div>

      <div id="zone-prompt" class="zone-prompt" role="status">
        <div>
          <strong id="zone-prompt-title">ABOUT ME</strong>
          <span id="zone-prompt-sub" style="display:block;">Press Enter to inspect</span>
        </div>
        <button type="button" class="btn btn-coral" id="btn-open-zone" style="padding:7px 14px;border-radius:999px;">
          Open [Enter]
        </button>
      </div>

      <aside class="pill-card hud-telemetry">
        <div class="speed-row">
          <div>
            <span id="hud-speed" class="speed-num">0</span>
            <span class="speed-unit">KM/H</span>
          </div>
          <div class="game-stats">
            <span id="hud-stars" title="Collectible Stars">★ 0/8</span>
            <span id="hud-props" title="Cones, Crates &amp; Pins Smashed">🎯 0/24</span>
          </div>
        </div>
        <div class="boost-track"><div id="hud-boost" class="boost-fill"></div></div>
        <div class="hud-foot">
          <span>WASD · SHIFT Turbo · R Reset</span>
          <button type="button" class="mini-btn" id="btn-reset-world">Reset World</button>
        </div>
      </aside>

      <aside class="pill-card minimap-card" aria-label="Interactive Island Minimap">
        <div class="minimap-title">
          <span>ISLAND MAP</span>
          <span>CLICK PIN</span>
        </div>
        <div class="minimap-box" id="minimap-box">
          <div class="minimap-track"></div>
          ${WORLD_ZONES.map((z) => {
            const leftPct = 50 + (z.x / 72) * 100
            const topPct = 50 + (z.z / 68) * 100
            return `<button type="button" class="map-pin" data-fast-travel="${z.id}" title="${z.label} — ${z.subtitle}" style="left:${leftPct.toFixed(1)}%;top:${topPct.toFixed(1)}%;background:${z.accent};"></button>`
          }).join('')}
          <div id="minimap-car" class="map-car" style="left:50%;top:58%;"></div>
        </div>
      </aside>

      <div class="touch-controls">
        <div class="touch-pad">
          <div></div>
          <button type="button" class="touch-btn" data-touch="up">▲</button>
          <div></div>
          <button type="button" class="touch-btn" data-touch="left">◀</button>
          <button type="button" class="touch-btn" data-touch="down">▼</button>
          <button type="button" class="touch-btn" data-touch="right">▶</button>
        </div>
        <button type="button" class="touch-btn boost" data-touch="boost">TURBO</button>
      </div>

      <div id="drawer-backdrop" class="drawer-backdrop" aria-hidden="true">
        <div id="drawer" class="drawer" role="dialog" aria-modal="true"></div>
      </div>

      <div id="toast" class="toast" style="display:none;"></div>
    `
  }

  private initGame(): void {
    const host = document.getElementById('game-host')!
    if (!isWebGLAvailable()) {
      this.welcomeVisible = false
      document.getElementById('welcome-overlay')!.classList.add('hidden')
      this.openDrawer({ kind: 'about' })
      return
    }

    this.game = new DrivingGame(host, {
      onHudUpdate: (snap) => this.updateHud(snap),
      onZoneEnter: (zone) => this.handleZoneChange(zone),
      onStarCollect: (count, total) => {
        this.showToast(
          count === total
            ? `🏆 All ${total} Golden Stars collected!`
            : `★ Star ${count}/${total} collected!`,
        )
      },
    })
  }

  private handleInitialRoute(): void {
    const path = window.location.pathname.replace(/\/+$/, '') || '/'
    if (path === '/experience') {
      this.dismissWelcome()
      this.fastTravel('experience')
    } else if (path === '/skills') {
      this.dismissWelcome()
      this.fastTravel('skills')
    } else if (path === '/systems' || path === '/projects') {
      this.dismissWelcome()
      this.openDrawer({ kind: 'projects-all' })
    } else if (path.startsWith('/projects/')) {
      const slug = path.replace('/projects/', '')
      if (PROJECT_BY_SLUG[slug]) {
        this.dismissWelcome()
        this.fastTravel(slug)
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
    }, 2800)
    el.dataset.tid = String(tid)
  }

  private updateHud(snap: GameHudSnapshot): void {
    document.getElementById('hud-speed')!.textContent = String(snap.speedKmh)
    document.getElementById('hud-boost')!.style.width = `${snap.boostPct}%`
    document.getElementById('hud-stars')!.textContent = `★ ${snap.starsCollected}/${snap.starsTotal}`
    document.getElementById('hud-props')!.textContent = `🎯 ${snap.propsKnocked}/${snap.propsTotal}`

    const carPin = document.getElementById('minimap-car')!
    const leftPct = Math.max(4, Math.min(96, 50 + (snap.x / 72) * 100))
    const topPct = Math.max(4, Math.min(96, 50 + (snap.z / 68) * 100))
    const deg = 180 - (snap.heading * 180) / Math.PI
    carPin.style.left = `${leftPct.toFixed(1)}%`
    carPin.style.top = `${topPct.toFixed(1)}%`
    carPin.style.transform = `translate(-50%, -50%) rotate(${deg.toFixed(0)}deg)`
  }

  private handleZoneChange(zone: WorldZone | null): void {
    this.activeZone = zone
    const prompt = document.getElementById('zone-prompt')!
    if (zone && !this.openDrawerView) {
      document.getElementById('zone-prompt-title')!.textContent = zone.label
      document.getElementById('zone-prompt-sub')!.textContent = zone.subtitle
      prompt.classList.add('visible')
    } else {
      prompt.classList.remove('visible')
    }
  }

  private zoneToDrawer(zone: WorldZone): DrawerView {
    if (zone.kind === 'project' && zone.projectSlug) {
      return { kind: 'project', slug: zone.projectSlug }
    }
    if (zone.kind === 'experience') return { kind: 'experience' }
    if (zone.kind === 'skills') return { kind: 'skills' }
    return { kind: 'about' }
  }

  private openDrawer(view: DrawerView): void {
    this.dismissWelcome()
    this.openDrawerView = view
    this.game?.setPaused(true)
    document.getElementById('zone-prompt')!.classList.remove('visible')

    const drawer = document.getElementById('drawer')!
    drawer.innerHTML = renderDrawer(view, this.telemetry)
    const backdrop = document.getElementById('drawer-backdrop')!
    backdrop.classList.add('open')
    backdrop.setAttribute('aria-hidden', 'false')
  }

  private closeDrawer(): void {
    this.openDrawerView = null
    this.game?.setPaused(false)
    const backdrop = document.getElementById('drawer-backdrop')!
    backdrop.classList.remove('open')
    backdrop.setAttribute('aria-hidden', 'true')
    if (this.activeZone) {
      this.handleZoneChange(this.activeZone)
    }
  }

  private fastTravel(zoneId: string): void {
    this.dismissWelcome()
    this.game?.teleportToZone(zoneId)
    const zone = WORLD_ZONES.find((z) => z.id === zoneId)
    if (zone) {
      this.openDrawer(this.zoneToDrawer(zone))
    }
  }

  private async loadTelemetry(): Promise<void> {
    const data = await fetchEcosystemTelemetry()
    const statusText = document.getElementById('status-text')!
    if (!data) {
      statusText.textContent = 'Systems Live'
      return
    }
    this.telemetry = data
    this.game?.applyTelemetry(data)
    const active = Object.values(data.services).filter((s) => s.status === 'operational').length
    statusText.textContent = `${active} Systems Operational`

    if (this.openDrawerView) {
      document.getElementById('drawer')!.innerHTML = renderDrawer(this.openDrawerView, this.telemetry)
    }
  }

  private bindEvents(): void {
    document.getElementById('btn-start-driving')!.addEventListener('click', () => {
      this.dismissWelcome()
    })

    document.getElementById('btn-open-zone')!.addEventListener('click', () => {
      if (this.activeZone) this.openDrawer(this.zoneToDrawer(this.activeZone))
    })

    document.getElementById('btn-reset-world')!.addEventListener('click', () => {
      this.game?.resetWorld()
      this.showToast('Circuit, bowling pins & stars reset!')
    })

    document.addEventListener('click', (e) => {
      const el = e.target as HTMLElement | null
      if (!el) return

      if (el.id === 'drawer-backdrop' || el.closest('[data-close-drawer]')) {
        this.closeDrawer()
        return
      }

      const ft = el.closest<HTMLElement>('[data-fast-travel]')
      if (ft?.dataset.fastTravel) {
        this.fastTravel(ft.dataset.fastTravel)
        return
      }

      const tpProj = el.closest<HTMLElement>('[data-teleport-project]')
      if (tpProj?.dataset.teleportProject) {
        this.fastTravel(tpProj.dataset.teleportProject)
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
      } else if (e.code === 'Enter' && !this.openDrawerView && this.activeZone && !this.welcomeVisible) {
        this.openDrawer(this.zoneToDrawer(this.activeZone))
      }
    })

    // Mobile touch steering + throttle + boost
    const syncTouch = () => {
      this.game?.setVirtualInput(
        this.touchState.throttle,
        this.touchState.steer,
        this.touchState.boost,
      )
    }
    document.querySelectorAll<HTMLButtonElement>('[data-touch]').forEach((btn) => {
      const kind = btn.dataset.touch
      const down = (ev: Event) => {
        ev.preventDefault()
        this.dismissWelcome()
        if (kind === 'up') this.touchState.throttle = 1
        if (kind === 'down') this.touchState.throttle = -1
        if (kind === 'left') this.touchState.steer = 1
        if (kind === 'right') this.touchState.steer = -1
        if (kind === 'boost') this.touchState.boost = true
        syncTouch()
      }
      const up = () => {
        if (kind === 'up' || kind === 'down') this.touchState.throttle = 0
        if (kind === 'left' || kind === 'right') this.touchState.steer = 0
        if (kind === 'boost') this.touchState.boost = false
        syncTouch()
      }
      btn.addEventListener('pointerdown', down)
      btn.addEventListener('pointerup', up)
      btn.addEventListener('pointerleave', up)
      btn.addEventListener('pointercancel', up)
    })
  }
}

new InteractiveWorldApp()
