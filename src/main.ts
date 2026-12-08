import './styles/main.css'
import { PROJECT_BY_SLUG, PROJECTS } from './data/projects'
import { isWebGLAvailable, OrbitalScene, type ScreenAnchor } from './scene/OrbitalScene'
import {
  fetchEcosystemTelemetry,
  statusColorHex,
  type EcosystemTelemetry,
} from './services/status'
import {
  getTelemetryFor,
  renderArchitectureAndAbout,
  renderCatalogCards,
  renderInspectorContent,
} from './ui/renderers'

type ActiveView = '3d' | 'catalog' | 'architecture'
type CatalogFilter = 'all' | 'data-ai' | 'vps' | 'edge'

class PortfolioApp {
  private view: ActiveView = '3d'
  private selectedSlug: string | null = null
  private hoveredSlug: string | null = null
  private catalogFilter: CatalogFilter = 'all'
  private telemetry: EcosystemTelemetry | null = null
  private reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  private scene: OrbitalScene | null = null
  private anchorEls = new Map<string, HTMLButtonElement>()

  constructor() {
    this.mountShell()
    this.parseInitialRoute()
    this.initScene()
    this.bindEvents()
    this.syncUI()
    this.loadTelemetry()
    window.setInterval(() => this.loadTelemetry(), 60_000)
  }

  private mountShell(): void {
    const app = document.getElementById('app')!
    app.innerHTML = `
      <div id="canvas-host"></div>
      <div id="anchors-layer"></div>

      <header class="hud-top">
        <a href="/" class="hud-brand" data-nav-view="3d">
          <div class="brand-mark">ER</div>
          <div class="brand-text">
            <strong>EDMAROD // SYSTEMS</strong>
            <span>3D LIVE TELEMETRY ECOSYSTEM</span>
          </div>
        </a>

        <nav class="hud-nav" role="tablist">
          <button type="button" class="nav-pill active" data-nav-view="3d">01 / 3D Ecosystem</button>
          <button type="button" class="nav-pill" data-nav-view="catalog">02 / Systems Index</button>
          <button type="button" class="nav-pill" data-nav-view="architecture">03 / Architecture</button>
        </nav>

        <div class="hud-links">
          <a href="https://status.edmarod.com" target="_blank" rel="noopener noreferrer" class="status-chip" id="overall-status-chip">
            <span class="status-dot" id="overall-status-dot"></span>
            <span id="overall-status-text">Connecting telemetry...</span>
          </a>
          <a href="https://docs.edmarod.com" target="_blank" rel="noopener noreferrer">Docs</a>
          <a href="https://github.com/Edimar-star" target="_blank" rel="noopener noreferrer">GitHub</a>
        </div>
      </header>

      <section id="hero-overlay" class="hero-overlay">
        <div class="eyebrow">SYSTEMS, DATA/ML &amp; PLATFORM ENGINEER</div>
        <h1>Edilberto Rodriguez</h1>
        <p>
          6 sistemas reales en producción sobre <strong>Cloudflare Edge</strong> y un VPS endurecido con <strong>0 puertos públicos</strong>.
          Arrastra la órbita o haz clic en cualquier nodo 3D para inspeccionar su arquitectura y telemetría en vivo.
        </p>
        <div class="hero-actions">
          <button type="button" class="btn btn-primary" data-focus-slug="wegotyou">Explorar WeGotYou →</button>
          <button type="button" class="btn btn-ghost" data-nav-view="catalog">Ver Catálogo (6)</button>
          <button type="button" class="btn btn-ghost" data-nav-view="architecture">Arquitectura</button>
        </div>
      </section>

      <aside id="inspector" class="inspector" aria-live="polite"></aside>

      <section id="view-catalog" class="overlay-view">
        <div class="overlay-inner">
          <div class="view-header">
            <div>
              <div class="eyebrow">PRODUCTION SYSTEMS INDEX · LIVE TELEMETRY</div>
              <h2>Ecosistema edmarod.com</h2>
            </div>
            <div class="filter-row" id="catalog-filters">
              <button type="button" class="nav-pill active" data-cat="all">All (6)</button>
              <button type="button" class="nav-pill" data-cat="data-ai">Data &amp; AI</button>
              <button type="button" class="nav-pill" data-cat="vps">VPS Realtime</button>
              <button type="button" class="nav-pill" data-cat="edge">Cloudflare Edge</button>
            </div>
          </div>
          <div id="catalog-grid" class="catalog-grid"></div>
        </div>
      </section>

      <section id="view-architecture" class="overlay-view">
        <div class="overlay-inner" id="architecture-inner"></div>
      </section>

      <footer class="hud-dock">
        <div class="dock-systems" id="dock-systems">
          ${PROJECTS.map(
            (p) => `
            <button type="button" class="dock-btn" data-focus-slug="${p.slug}" style="--btn-accent:${p.accentHex};">
              <span class="dock-dot" style="background:${p.accentHex};"></span>
              <span>${p.index}</span>
              <span>${p.shortName}</span>
            </button>`,
          ).join('')}
        </div>
        <div class="dock-controls">
          <span class="hint-text">Drag to orbit · Scroll to zoom · Keys 1-6 / Esc</span>
          <button type="button" id="btn-reset-orbit">Reset Orbit</button>
          <button type="button" id="btn-motion">${this.reducedMotion ? 'Motion: Calm' : 'Motion: Live'}</button>
        </div>
      </footer>
    `

    // Create 3D projected anchor tags once and update via transforms at 60fps
    const anchorsLayer = document.getElementById('anchors-layer')!
    for (const project of PROJECTS) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'node-tag'
      btn.style.setProperty('--node-accent', project.accentHex)
      btn.dataset.slug = project.slug
      btn.innerHTML = `
        <span class="node-tag-dot"></span>
        <span class="node-tag-idx">${project.index}</span>
        <span>${project.shortName.toUpperCase()}</span>
        <span class="node-tag-ms" data-ms-for="${project.slug}">LIVE</span>
      `
      btn.addEventListener('mouseenter', () => {
        this.hoveredSlug = project.slug
        this.scene?.setHoveredFromUI(project.slug)
        this.syncAnchorHighlight()
      })
      btn.addEventListener('mouseleave', () => {
        this.hoveredSlug = null
        this.scene?.setHoveredFromUI(null)
        this.syncAnchorHighlight()
      })
      btn.addEventListener('click', () => this.selectProject(project.slug))
      anchorsLayer.appendChild(btn)
      this.anchorEls.set(project.slug, btn)
    }

    document.getElementById('architecture-inner')!.innerHTML = renderArchitectureAndAbout()
  }

  private initScene(): void {
    const host = document.getElementById('canvas-host')!
    if (!isWebGLAvailable()) {
      host.className = 'webgl-fallback'
      this.view = 'catalog'
      return
    }
    this.scene = new OrbitalScene(
      host,
      PROJECTS,
      {
        onHoverChange: (slug) => {
          this.hoveredSlug = slug
          this.syncAnchorHighlight()
        },
        onSelectProject: (slug) => {
          if (slug) this.selectProject(slug)
        },
        onAnchorsUpdate: (anchors) => this.positionAnchors(anchors),
      },
      this.reducedMotion,
    )
  }

  private parseInitialRoute(): void {
    const path = window.location.pathname.replace(/\/+$/, '') || '/'
    if (path === '/systems') {
      this.view = 'catalog'
    } else if (path === '/architecture' || path === '/about') {
      this.view = 'architecture'
    } else if (path.startsWith('/projects/')) {
      const slug = path.replace('/projects/', '')
      if (PROJECT_BY_SLUG[slug]) {
        this.view = '3d'
        this.selectedSlug = slug
      }
    }
  }

  private pushPath(path: string): void {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path)
    }
  }

  private setView(next: ActiveView, updateHistory = true): void {
    this.view = next
    if (next !== '3d') {
      this.selectedSlug = null
      this.scene?.focusProject(null)
    }
    if (updateHistory) {
      this.pushPath(next === '3d' ? '/' : next === 'catalog' ? '/systems' : '/architecture')
    }
    this.syncUI()
  }

  private selectProject(slug: string | null, updateHistory = true): void {
    this.view = '3d'
    this.selectedSlug = slug && PROJECT_BY_SLUG[slug] ? slug : null
    this.scene?.focusProject(this.selectedSlug)
    if (updateHistory) {
      this.pushPath(this.selectedSlug ? `/projects/${this.selectedSlug}` : '/')
    }
    this.syncUI()
  }

  private stepProject(delta: number): void {
    const idx = this.selectedSlug
      ? PROJECTS.findIndex((p) => p.slug === this.selectedSlug)
      : -1
    const nextIdx = idx < 0 ? 0 : (idx + delta + PROJECTS.length) % PROJECTS.length
    this.selectProject(PROJECTS[nextIdx].slug)
  }

  private positionAnchors(anchors: ScreenAnchor[]): void {
    const showAnchors = this.view === '3d'
    for (const a of anchors) {
      const el = this.anchorEls.get(a.slug)
      if (!el) continue
      if (!showAnchors || !a.visible) {
        el.style.display = 'none'
        continue
      }
      el.style.display = 'inline-flex'
      el.style.left = `${a.x.toFixed(1)}px`
      el.style.top = `${a.y.toFixed(1)}px`
      el.style.zIndex = String(Math.max(1, Math.round(100 - a.distance)))
    }
  }

  private syncAnchorHighlight(): void {
    for (const [slug, el] of this.anchorEls.entries()) {
      const active = slug === this.selectedSlug || slug === this.hoveredSlug
      const dimmed = Boolean(this.selectedSlug && slug !== this.selectedSlug)
      el.classList.toggle('active', active)
      el.classList.toggle('dimmed', dimmed)
    }
  }

  private syncUI(): void {
    document.querySelectorAll<HTMLElement>('[data-nav-view]').forEach((el) => {
      if (el.classList.contains('nav-pill')) {
        el.classList.toggle('active', el.dataset.navView === this.view)
      }
    })

    const hero = document.getElementById('hero-overlay')!
    hero.classList.toggle('hidden-soft', this.view !== '3d' || Boolean(this.selectedSlug))

    const catalogOverlay = document.getElementById('view-catalog')!
    catalogOverlay.classList.toggle('visible', this.view === 'catalog')

    const archOverlay = document.getElementById('view-architecture')!
    archOverlay.classList.toggle('visible', this.view === 'architecture')

    // Dock active state
    document.querySelectorAll<HTMLButtonElement>('.dock-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.focusSlug === this.selectedSlug)
    })

    // Inspector drawer
    const inspector = document.getElementById('inspector')!
    if (this.view === '3d' && this.selectedSlug && PROJECT_BY_SLUG[this.selectedSlug]) {
      inspector.innerHTML = renderInspectorContent(
        PROJECT_BY_SLUG[this.selectedSlug],
        this.telemetry,
      )
      inspector.classList.add('open')
    } else {
      inspector.classList.remove('open')
    }

    // Catalog cards
    const grid = document.getElementById('catalog-grid')!
    grid.innerHTML = renderCatalogCards(PROJECTS, this.catalogFilter, this.telemetry)

    this.syncAnchorHighlight()
  }

  private async loadTelemetry(): Promise<void> {
    const data = await fetchEcosystemTelemetry()
    if (!data) {
      document.getElementById('overall-status-text')!.textContent = 'Edge Systems Live'
      return
    }
    this.telemetry = data
    this.scene?.applyTelemetry(data)

    const isOp = data.overall === 'operational'
    const overallColor = isOp ? '#22c55e' : '#f59e0b'
    const dot = document.getElementById('overall-status-dot')!
    dot.style.background = overallColor
    dot.style.boxShadow = `0 0 8px ${overallColor}`
    const chip = document.getElementById('overall-status-chip')!
    chip.style.color = overallColor
    document.getElementById('overall-status-text')!.textContent = isOp
      ? 'All Active Systems Operational'
      : 'Partial Degradation'

    for (const p of PROJECTS) {
      const svc = getTelemetryFor(p, data)
      const el = this.anchorEls.get(p.slug)
      if (!el) continue
      const status = svc?.status ?? 'operational'
      const c = statusColorHex(status)
      const dotEl = el.querySelector<HTMLElement>('.node-tag-dot')
      if (dotEl) {
        dotEl.style.background = c
        dotEl.style.boxShadow = `0 0 8px ${c}`
      }
      const msEl = el.querySelector<HTMLElement>(`[data-ms-for="${p.slug}"]`)
      if (msEl) {
        msEl.textContent = svc?.latencyMs != null ? `${svc.latencyMs}ms` : 'LIVE'
      }
    }

    this.syncUI()
  }

  private bindEvents(): void {
    document.addEventListener('click', (e) => {
      const target = e.target as HTMLElement | null
      if (!target) return

      const navBtn = target.closest<HTMLElement>('[data-nav-view]')
      if (navBtn) {
        e.preventDefault()
        this.setView(navBtn.dataset.navView as ActiveView)
        return
      }

      const focusBtn = target.closest<HTMLElement>('[data-focus-slug]')
      if (focusBtn?.dataset.focusSlug) {
        const slug = focusBtn.dataset.focusSlug
        this.selectProject(this.selectedSlug === slug ? null : slug)
        return
      }

      const inspect3d = target.closest<HTMLElement>('[data-inspect-3d]')
      if (inspect3d?.dataset.inspect3d) {
        this.selectProject(inspect3d.dataset.inspect3d)
        return
      }

      const catBtn = target.closest<HTMLElement>('[data-cat]')
      if (catBtn?.dataset.cat) {
        this.catalogFilter = catBtn.dataset.cat as CatalogFilter
        document.querySelectorAll('#catalog-filters .nav-pill').forEach((b) => {
          b.classList.toggle('active', (b as HTMLElement).dataset.cat === this.catalogFilter)
        })
        this.syncUI()
        return
      }

      const actionEl = target.closest<HTMLElement>('[data-action]')
      if (actionEl?.dataset.action === 'close-inspector') {
        this.selectProject(null)
      } else if (actionEl?.dataset.action === 'prev-project') {
        this.stepProject(-1)
      } else if (actionEl?.dataset.action === 'next-project') {
        this.stepProject(1)
      }
    })

    document.getElementById('btn-reset-orbit')!.addEventListener('click', () => {
      this.selectProject(null)
    })

    document.getElementById('btn-motion')!.addEventListener('click', (e) => {
      this.reducedMotion = !this.reducedMotion
      this.scene?.setReducedMotion(this.reducedMotion)
      ;(e.currentTarget as HTMLButtonElement).textContent = this.reducedMotion
        ? 'Motion: Calm'
        : 'Motion: Live'
    })

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (this.selectedSlug) this.selectProject(null)
        else if (this.view !== '3d') this.setView('3d')
      } else if (e.key === 'ArrowRight' && this.view === '3d') {
        this.stepProject(1)
      } else if (e.key === 'ArrowLeft' && this.view === '3d') {
        this.stepProject(-1)
      } else if (/^[1-6]$/.test(e.key) && this.view === '3d') {
        const p = PROJECTS[Number(e.key) - 1]
        if (p) this.selectProject(p.slug)
      }
    })

    window.addEventListener('popstate', () => {
      this.selectedSlug = null
      this.view = '3d'
      this.parseInitialRoute()
      this.scene?.focusProject(this.selectedSlug)
      this.syncUI()
    })
  }
}

new PortfolioApp()
