import './styles/main.css'
import { CraneYardWorld, type CraneHudSnapshot } from './crane/CraneYardWorld'
import { PROFILE } from './data/profile'
import { PROJECTS, type Project } from './data/projects'
import { AssetLibrary } from './highway/AssetLibrary'
import { AudioFX } from './highway/AudioFX'
import { TIME_ORDER, TIME_PRESETS, type TimeOfDay } from './highway/environment'
import { HighwayGame, type CrashSummary, type HighwayHudSnapshot } from './highway/HighwayGame'
import { HIGHWAY_STOPS, type HighwayStop } from './highway/stops'
import { fetchEcosystemTelemetry, type EcosystemTelemetry } from './services/status'
import { renderAtsPrintCv, renderClassicPortfolio } from './ui/classicPortfolio'
import {
  renderDrawer,
  type DrawerDisplayMode,
  type DrawerFooterOpts,
  type DrawerView,
} from './ui/renderers'

type ActiveWorld = 'highway' | 'crane'
type SiteViewMode = 'game' | 'classic'

const app = document.getElementById('app')!

app.innerHTML = `
  <article id="ats-cv-print" class="ats-cv-print" aria-hidden="true">${renderAtsPrintCv()}</article>
  <section id="classic-view" class="classic-view is-hidden-ui" aria-label="Professional Portfolio"></section>

  <div id="stage-wrap" class="stage-wrap">
    <div id="highway-mount" class="canvas-mount"></div>
    <div id="crane-mount" class="canvas-mount is-hidden-world"></div>

    <div id="loader" class="loader-screen">
      <div class="loader-kicker">EDMAROD FREIGHT CORRIDOR · BARRANQUILLA → CLOUD TERMINAL</div>
      <h1 class="loader-title">4-Lane Highway &amp; Giant Crane Yard</h1>
      <p class="loader-sub">
        Loading CC0 3D models: semi-truck, traffic, coastal birds, shipping containers &amp; rail gantry crane (Kenney.nl).
      </p>
      <div class="loader-bar-track">
        <div id="loader-fill" class="loader-bar-fill"></div>
      </div>
      <div id="loader-pct" class="loader-pct">0%</div>
      <button type="button" id="btn-loader-classic" class="loader-classic-btn">
        💼 Prefer Simple Professional View? Open Classic Portfolio →
      </button>
    </div>

    <div id="world-fade" class="world-fade"></div>
    <div id="toast-stack" class="toast-stack"></div>

    <!-- PAUSE MODAL -->
    <div id="pause-modal" class="crash-overlay" aria-hidden="true">
      <div class="crash-card" style="border-color: rgba(245, 158, 11, 0.72);">
        <div class="crash-kicker" style="color:#fde68a;">EDMAROD FREIGHT · GAME PAUSED</div>
        <h2 class="crash-title">Highway Paused</h2>
        <p class="crash-sub">Take a breather — traffic, speed and score are safely paused right where you left them.</p>
        <div class="crash-actions">
          <button type="button" id="btn-resume-pause" class="dock-cta">▶ Resume Highway</button>
          <button type="button" id="btn-pause-restart" class="hud-btn">↻ Restart Run</button>
          <button type="button" id="btn-pause-crane" class="hud-btn">🏗️ Giant Crane Yard</button>
        </div>
      </div>
    </div>

    <!-- CRASH / GAME OVER MODAL -->
    <div id="crash-modal" class="crash-overlay" aria-hidden="true">
      <div class="crash-card">
        <div class="crash-kicker">COLLISION DETECTED · FREIGHT RUN ENDED</div>
        <h2 class="crash-title">Truck Wrecked!</h2>
        <p class="crash-sub">Watch your articulated trailer clearance, blast your Horn (H) to clear slow cars, or enable Auto-Pilot (P).</p>
        <div class="crash-stats">
          <div>
            <span>SCORE</span>
            <strong id="crash-score">0</strong>
          </div>
          <div>
            <span>BEST COMBO</span>
            <strong id="crash-combo">×1</strong>
          </div>
          <div>
            <span>EXITS</span>
            <strong id="crash-depots">0/4</strong>
          </div>
        </div>
        <div class="crash-actions">
          <button type="button" id="btn-retry-run" class="dock-cta">↻ Retry Highway Run [R]</button>
          <button type="button" id="btn-crash-crane" class="hud-btn">Operate Giant Crane Yard 🏗️</button>
        </div>
      </div>
    </div>

    <div class="hud-layer">
      <div class="hud-top">
        <div class="hud-panel brand-card">
          <div class="brand-emblem">ER</div>
          <div class="brand-meta">
            <strong>${PROFILE.shortName}</strong>
            <span>
              <i id="status-dot" class="status-dot"></i>
              <em id="status-text" style="font-style:normal;">edmarod.com · Live</em>
            </span>
          </div>
          <div class="brand-actions">
            <button type="button" class="hud-btn" id="btn-cv">CV</button>
            <button type="button" class="hud-btn" id="btn-manifest">Projects (${PROJECTS.length})</button>
          </div>
          <button type="button" class="hud-btn is-classic-switch" id="btn-classic-mode" title="Switch to clean Classic Professional Portfolio">💼 Classic</button>
        </div>

        <!-- WORLD 1: Compact 4-Stop Highway Route Bar -->
        <nav class="hud-panel route-bar" id="highway-route-bar" aria-label="Highway Exits">
          ${HIGHWAY_STOPS.map(
            (s) => `
            <button type="button" class="route-pill ${s.opensWorld ? 'is-port-pill' : ''}" data-stop-id="${s.id}" title="${s.title}">
              <span class="idx">${s.index}</span>
              <span>${s.shortLabel}</span>
            </button>`,
          ).join('')}
        </nav>

        <!-- WORLD 2: Scalable Giant Crane Yard Navigation Bar -->
        <nav class="hud-panel route-bar has-dropdowns is-hidden-ui" id="crane-route-bar" aria-label="Container Terminal Crane Yard">
          <button type="button" class="route-pill is-port-back" id="btn-back-to-highway-world">← Drive Highway</button>

          <div class="hud-dropdown" id="dd-category">
            <button type="button" class="hud-dropdown-btn" id="btn-dd-category" aria-haspopup="listbox" aria-expanded="false">
              <span class="dd-dot" id="dd-category-dot" style="color:#f59e0b;background:#f59e0b;"></span>
              <span id="dd-category-label">All Containers (${PROJECTS.length})</span>
              <span class="dd-caret">▾</span>
            </button>
            <div class="hud-dropdown-menu" id="dd-category-menu" role="listbox">
              <div class="hud-dropdown-head">FILTER TERMINAL BAYS</div>
              <button type="button" class="hud-dropdown-item is-selected" data-cat-value="all" data-cat-color="#f59e0b" data-cat-label="All Containers (${PROJECTS.length})">
                <span class="dd-item-left"><span class="dd-dot" style="color:#f59e0b;background:#f59e0b;"></span><span><span class="dd-title">All Containers</span><span class="dd-sub">Full edmarod.com ecosystem</span></span></span>
                <span class="dd-badge">${PROJECTS.length}</span>
              </button>
              <button type="button" class="hud-dropdown-item" data-cat-value="data-ai" data-cat-color="#10b981" data-cat-label="Data &amp; AI (${PROJECTS.filter((p) => p.category === 'data-ai').length})">
                <span class="dd-item-left"><span class="dd-dot" style="color:#10b981;background:#10b981;"></span><span><span class="dd-title">Data &amp; AI</span><span class="dd-sub">Lakehouse, ML &amp; AI Agents</span></span></span>
                <span class="dd-badge">${PROJECTS.filter((p) => p.category === 'data-ai').length}</span>
              </button>
              <button type="button" class="hud-dropdown-item" data-cat-value="vps" data-cat-color="#f97316" data-cat-label="VPS Realtime (${PROJECTS.filter((p) => p.category === 'vps').length})">
                <span class="dd-item-left"><span class="dd-dot" style="color:#f97316;background:#f97316;"></span><span><span class="dd-title">VPS Realtime</span><span class="dd-sub">Dockerized backends &amp; sockets</span></span></span>
                <span class="dd-badge">${PROJECTS.filter((p) => p.category === 'vps').length}</span>
              </button>
              <button type="button" class="hud-dropdown-item" data-cat-value="edge" data-cat-color="#38bdf8" data-cat-label="Cloudflare Edge (${PROJECTS.filter((p) => p.category === 'edge').length})">
                <span class="dd-item-left"><span class="dd-dot" style="color:#38bdf8;background:#38bdf8;"></span><span><span class="dd-title">Cloudflare Edge</span><span class="dd-sub">Workers, D1 &amp; Static Assets</span></span></span>
                <span class="dd-badge">${PROJECTS.filter((p) => p.category === 'edge').length}</span>
              </button>
            </div>
          </div>

          <div class="hud-dropdown" id="dd-project">
            <button type="button" class="hud-dropdown-btn is-crane-cta" id="btn-dd-project" aria-haspopup="listbox" aria-expanded="false">
              <span>🏗️</span>
              <span id="dd-project-label">Auto-Crane Grab &amp; Scan</span>
              <span class="dd-caret">▾</span>
            </button>
            <div class="hud-dropdown-menu" id="dd-project-menu" role="listbox"></div>
          </div>

          <button type="button" class="route-pill" id="btn-crane-directory">All Projects Grid</button>
        </nav>

        <!-- Right Controls -->
        <div class="hud-panel hud-right-tools" id="shared-tools">
          <div class="score-block" id="highway-score-block">
            <span class="score-label">SCORE</span>
            <span class="score-val"><span id="hud-score">0</span><span id="hud-combo" class="combo-tag" style="display:none;">×2</span></span>
          </div>
          <div class="score-block is-hidden-ui" id="crane-score-block">
            <span class="score-label">SCANNED</span>
            <span class="score-val" id="crane-scanned-val">0/${PROJECTS.length}</span>
          </div>
          <button type="button" class="hud-btn" id="btn-pause" title="Pause Highway (Esc)">⏸</button>
          <button type="button" class="hud-btn" id="btn-horn" title="Blast Air Horn (H)">📯</button>
          <button type="button" class="hud-btn is-active" id="btn-lights" title="Toggle Truck Headlights (L)">💡</button>
          <button type="button" class="hud-btn" id="btn-time" title="Cycle Sunset / Night / Sunrise / Day (T)">🌇</button>
          <button type="button" class="hud-btn" id="btn-autopilot" title="Toggle Auto-Pilot (P) — uses Nitro &amp; Horn!">AUTO</button>
          <button type="button" class="hud-btn is-active" id="btn-music" title="Toggle Driving Music">🎵 ON</button>
          <button type="button" class="hud-btn" id="btn-next-track" title="Switch Music Track">⏭</button>
          <button type="button" class="hud-btn" id="btn-mute" title="Toggle Engine &amp; SFX">🔊</button>
        </div>
      </div>

      <!-- WORLD 1 Bottom HUD -->
      <div class="hud-bottom" id="highway-bottom">
        <div class="hud-panel dash-card">
          <div class="speed-gauge">
            <span id="hud-speed" class="speed-num">80</span>
            <span class="speed-unit">KM/H</span>
          </div>
          <div class="turbo-meter" title="Hold Space/Shift for Turbo · Grab Cyan Cells to refill">
            <div class="turbo-head">
              <span>⚡ TURBO</span>
              <span id="hud-turbo-pct">100%</span>
            </div>
            <div class="turbo-track">
              <div id="hud-turbo-fill" class="turbo-fill"></div>
            </div>
          </div>
          <div class="next-stop-box">
            <span id="hud-next-kicker" class="next-stop-kicker">NEXT EXIT · 200M</span>
            <span id="hud-next-name" class="next-stop-name">01 · HQ · Edilberto Rodríguez</span>
          </div>
        </div>

        <div id="dock-prompt" class="dock-prompt">
          <div class="dock-prompt-copy">
            <strong id="dock-title">EXIT 01 · HQ · EDILBERTO</strong>
            <span id="dock-sub">Stay in rightmost Lane 4 (Exit Lane) or press [E]</span>
          </div>
          <button type="button" id="btn-dock-now" class="dock-cta">Enter Depot [E]</button>
        </div>

        <div class="hud-panel key-hints">
          <span><span class="key-cap">DRAG</span>/<span class="key-cap">A·D</span> Steer</span>
          <span><span class="key-cap">HOLD</span> Brake</span>
          <span><span class="key-cap">2×HOLD</span>/<span class="key-cap">SPACE</span> Turbo</span>
          <span><span class="key-cap">H</span> Horn</span>
          <span><span class="key-cap">E</span> Exit</span>
        </div>

        <div class="touch-controls">
          <button type="button" class="touch-btn" id="touch-left" aria-label="Steer Left">◀</button>
          <button type="button" class="touch-btn" id="touch-right" aria-label="Steer Right">▶</button>
          <button type="button" class="touch-btn" id="touch-horn" aria-label="Horn">📯</button>
          <button type="button" class="touch-btn is-boost" id="touch-boost">TURBO</button>
        </div>
      </div>

      <!-- WORLD 2 Bottom HUD (Giant Gantry Crane Operator) -->
      <div class="hud-bottom is-hidden-ui" id="crane-bottom">
        <div class="hud-panel dash-card">
          <div class="next-stop-box">
            <span id="crane-status-kicker" class="next-stop-kicker">🏗️ GIANT GANTRY CRANE READY</span>
            <span id="crane-status-name" class="next-stop-name">Move laser over any container &amp; press [SPACE] to grab → drop on Scanner Pad</span>
          </div>
        </div>

        <div id="crane-action-bar" class="dock-prompt is-visible">
          <div class="dock-prompt-copy">
            <strong id="crane-target-title">ALIGN OVER ANY CONTAINER</strong>
            <span id="crane-target-sub">WASD / Arrows move bridge &amp; trolley · Or pick from Auto-Crane menu above</span>
          </div>
          <button type="button" id="btn-crane-grab" class="dock-cta">⬇ Grab / Drop [SPACE]</button>
        </div>

        <div class="hud-panel key-hints">
          <span><span class="key-cap">DRAG</span>/<span class="key-cap">WASD</span> Move Crane</span>
          <span><span class="key-cap">CLICK</span>/<span class="key-cap">SPACE</span> Grab &amp; Drop</span>
          <span><span class="key-cap">T</span> Sky</span>
        </div>

        <div class="touch-controls">
          <button type="button" class="touch-btn" id="ctouch-left" aria-label="Left">◀</button>
          <button type="button" class="touch-btn" id="ctouch-up" aria-label="Up">▲</button>
          <button type="button" class="touch-btn" id="ctouch-down" aria-label="Down">▼</button>
          <button type="button" class="touch-btn" id="ctouch-right" aria-label="Right">▶</button>
          <button type="button" class="touch-btn is-boost" id="ctouch-grab">GRAB</button>
        </div>
      </div>
    </div>

    <div id="drawer-backdrop" class="drawer-backdrop"></div>
    <aside id="drawer-sheet" class="drawer-sheet" aria-hidden="true"></aside>
    <button type="button" id="btn-restore-drawer" class="restore-drawer-pill" aria-hidden="true">📦 Show Package Panel</button>
  </div>
`

// DOM references
const classicView = document.getElementById('classic-view')!
const stageWrap = document.getElementById('stage-wrap')!
const highwayMount = document.getElementById('highway-mount')!
const craneMount = document.getElementById('crane-mount')!
const loader = document.getElementById('loader')!
const loaderFill = document.getElementById('loader-fill')!
const loaderPct = document.getElementById('loader-pct')!
const worldFade = document.getElementById('world-fade')!
const toastStack = document.getElementById('toast-stack')!
const pauseModal = document.getElementById('pause-modal')!
const crashModal = document.getElementById('crash-modal')!
const crashScore = document.getElementById('crash-score')!
const crashCombo = document.getElementById('crash-combo')!
const crashDepots = document.getElementById('crash-depots')!
const statusDot = document.getElementById('status-dot')!
const statusText = document.getElementById('status-text')!

const highwayRouteBar = document.getElementById('highway-route-bar')!
const highwayScoreBlock = document.getElementById('highway-score-block')!
const craneScoreBlock = document.getElementById('crane-score-block')!
const highwayBottom = document.getElementById('highway-bottom')!
const hudScore = document.getElementById('hud-score')!
const hudCombo = document.getElementById('hud-combo')!
const hudSpeed = document.getElementById('hud-speed')!
const hudTurboPct = document.getElementById('hud-turbo-pct')!
const hudTurboFill = document.getElementById('hud-turbo-fill')!
const hudNextKicker = document.getElementById('hud-next-kicker')!
const hudNextName = document.getElementById('hud-next-name')!
const dockPrompt = document.getElementById('dock-prompt')!
const dockTitle = document.getElementById('dock-title')!
const btnPause = document.getElementById('btn-pause')!
const btnHorn = document.getElementById('btn-horn')!
const btnLights = document.getElementById('btn-lights')!
const btnTime = document.getElementById('btn-time')!
const btnAutopilot = document.getElementById('btn-autopilot')!
const btnMusic = document.getElementById('btn-music')!
const btnNextTrack = document.getElementById('btn-next-track')!
const btnMute = document.getElementById('btn-mute')!

const craneRouteBar = document.getElementById('crane-route-bar')!
const craneBottom = document.getElementById('crane-bottom')!
const ddCategory = document.getElementById('dd-category')!
const btnDdCategory = document.getElementById('btn-dd-category')!
const ddCategoryDot = document.getElementById('dd-category-dot')!
const ddCategoryLabel = document.getElementById('dd-category-label')!
const ddCategoryMenu = document.getElementById('dd-category-menu')!
const ddProject = document.getElementById('dd-project')!
const btnDdProject = document.getElementById('btn-dd-project')!
const ddProjectMenu = document.getElementById('dd-project-menu')!
const craneScannedVal = document.getElementById('crane-scanned-val')!
const craneStatusKicker = document.getElementById('crane-status-kicker')!
const craneStatusName = document.getElementById('crane-status-name')!
const craneTargetTitle = document.getElementById('crane-target-title')!
const craneTargetSub = document.getElementById('crane-target-sub')!
const btnCraneGrab = document.getElementById('btn-crane-grab')!

const drawerBackdrop = document.getElementById('drawer-backdrop')!
const drawerSheet = document.getElementById('drawer-sheet')!
const btnRestoreDrawer = document.getElementById('btn-restore-drawer')!

const sharedAudio = new AudioFX()
let telemetry: EcosystemTelemetry | null = null
let siteMode: SiteViewMode = 'game'
let classicCategory = 'all'
let worldsReady = false
let bootPromise: Promise<void> | null = null
let activeWorld: ActiveWorld = 'highway'
let timeIndex = 0
let highwayGame!: HighwayGame
let craneYard!: CraneYardWorld
let isCrashed = false

let currentDrawerView: DrawerView | null = null
let currentDrawerStop: HighwayStop | undefined
let currentDrawerProject: Project | undefined
let drawerMode: DrawerDisplayMode = 'conveyor'
let drawerPackageIndex = 0
let drawerPackageCount = 0
let drawerPeekHidden = false
let selectedCategory = 'all'
let craneInspectedSlugs: string[] = []
const drawerHistory: DrawerView[] = []

window.addEventListener('pointerdown', () => {
  if (siteMode === 'game') sharedAudio.unlock()
})
document.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest('button')
  if (btn) btn.blur()
})

function detectInitialSiteMode(): SiteViewMode {
  try {
    const param = new URLSearchParams(window.location.search).get('mode')
    if (param === 'classic' || param === 'game') return param
    const stored = window.localStorage.getItem('edmarod_view_mode')
    if (stored === 'classic' || stored === 'game') return stored
  } catch {
    // ignore storage/URL errors
  }
  return 'game'
}

function setSiteMode(mode: SiteViewMode): void {
  siteMode = mode
  try {
    window.localStorage.setItem('edmarod_view_mode', mode)
  } catch {
    // ignore storage errors
  }

  const isClassic = mode === 'classic'
  if (isClassic) {
    closeAllDropdowns()
    classicView.innerHTML = renderClassicPortfolio(telemetry, classicCategory)
    classicView.classList.remove('is-hidden-ui')
    stageWrap.classList.add('is-hidden-ui')
    sharedAudio.suspendAll()
    if (worldsReady) {
      highwayGame.setPaused(true)
      craneYard.setPaused(true)
    }
  } else {
    classicView.classList.add('is-hidden-ui')
    stageWrap.classList.remove('is-hidden-ui')
    if (worldsReady) {
      highwayGame.setPaused(activeWorld !== 'highway')
      craneYard.setPaused(activeWorld !== 'crane')
      sharedAudio.resumeIfEnabled()
    } else {
      void ensure3DInitialized()
    }
  }
}

document.getElementById('btn-classic-mode')!.addEventListener('click', () => setSiteMode('classic'))
document.getElementById('btn-loader-classic')!.addEventListener('click', () => setSiteMode('classic'))

classicView.addEventListener('click', (e) => {
  const target = e.target as HTMLElement
  if (target.closest('[data-switch-mode="game"]')) {
    setSiteMode('game')
    return
  }
  if (target.closest('[data-print-cv]')) {
    window.print()
    return
  }
  const catAttr = target.closest<HTMLElement>('[data-classic-cat]')?.dataset.classicCat
  if (catAttr) {
    classicCategory = catAttr
    classicView.innerHTML = renderClassicPortfolio(telemetry, classicCategory)
  }
})

function showToast(text: string, tone: 'gold' | 'emerald' | 'coral' = 'gold'): void {
  const el = document.createElement('div')
  el.className = `toast-pill tone-${tone}`
  el.textContent = text
  toastStack.appendChild(el)
  while (toastStack.children.length > 3) {
    toastStack.firstChild?.remove()
  }
  window.setTimeout(() => {
    el.style.transition = 'opacity 0.25s ease'
    el.style.opacity = '0'
    window.setTimeout(() => el.remove(), 260)
  }, 2200)
}

function cycleTimeOfDay(): void {
  timeIndex = (timeIndex + 1) % TIME_ORDER.length
  const tod: TimeOfDay = TIME_ORDER[timeIndex]
  const preset = TIME_PRESETS[tod]
  highwayGame?.setTimeOfDay(tod)
  craneYard?.setTimeOfDay(tod)
  btnTime.textContent = preset.icon
  showToast(`${preset.icon} SKY MODE: ${preset.label.toUpperCase()}`, 'gold')
}

function setPauseModalOpen(open: boolean): void {
  pauseModal.classList.toggle('is-open', open)
  pauseModal.setAttribute('aria-hidden', open ? 'false' : 'true')
  btnPause.classList.toggle('is-active', open)
  btnPause.textContent = open ? '▶' : '⏸'
}

function toggleHighwayPause(): void {
  if (activeWorld !== 'highway' || isCrashed || drawerSheet.classList.contains('is-open')) return
  const paused = highwayGame.toggleUserPause()
  setPauseModalOpen(paused)
}

function hideCrashModal(): void {
  isCrashed = false
  crashModal.classList.remove('is-open')
  crashModal.setAttribute('aria-hidden', 'true')
}

function showCrashModal(summary: CrashSummary): void {
  isCrashed = true
  setPauseModalOpen(false)
  crashScore.textContent = summary.score.toLocaleString('en-US')
  crashCombo.textContent = `×${summary.bestCombo}`
  crashDepots.textContent = `${summary.deliveredCount}/${HIGHWAY_STOPS.length}`
  crashModal.classList.add('is-open')
  crashModal.setAttribute('aria-hidden', 'false')
}

function closeAllDropdowns(): void {
  ddCategory.classList.remove('is-open')
  btnDdCategory.setAttribute('aria-expanded', 'false')
  ddProject.classList.remove('is-open')
  btnDdProject.setAttribute('aria-expanded', 'false')
}

function renderProjectDropdownItems(): void {
  const list =
    selectedCategory === 'all'
      ? PROJECTS
      : PROJECTS.filter((p) => p.category === selectedCategory)

  ddProjectMenu.innerHTML =
    `<div class="hud-dropdown-head">AUTO-CRANE GRAB &amp; SCAN (${list.length})</div>` +
    list
      .map((p) => {
        const scanned = craneInspectedSlugs.includes(p.slug)
        return `
        <button type="button" class="hud-dropdown-item" data-auto-scan-slug="${p.slug}">
          <span class="dd-item-left">
            <span class="dd-dot" style="color:${p.accentHex};background:${p.accentHex};"></span>
            <span>
              <span class="dd-title">${p.index} · ${p.name}</span>
              <span class="dd-sub">${p.phase}</span>
            </span>
          </span>
          ${scanned ? '<span class="dd-check">✓ SCANNED</span>' : '<span class="dd-badge">GRAB</span>'}
        </button>`
      })
      .join('')
}

renderProjectDropdownItems()

function dispense3DPackage(accentHex: string): void {
  if (activeWorld === 'highway') {
    highwayGame?.dispenseActiveDepotPackage(accentHex)
  } else if (activeWorld === 'crane') {
    craneYard?.dispensePackage(accentHex)
  }
}

function switchWorld(target: ActiveWorld, scanSlugAfter?: string): void {
  if (activeWorld === target && !scanSlugAfter) return
  closeAllDropdowns()
  hideCrashModal()
  setPauseModalOpen(false)
  highwayGame?.setUserPaused(false)
  drawerHistory.length = 0
  currentDrawerView = null
  drawerPeekHidden = false
  drawerSheet.classList.remove('is-open', 'is-machine-mode', 'is-peek-hidden')
  drawerBackdrop.classList.remove('is-open', 'is-machine-mode')
  btnRestoreDrawer.classList.remove('is-visible')
  btnRestoreDrawer.setAttribute('aria-hidden', 'true')

  worldFade.classList.add('is-active')
  window.setTimeout(() => {
    activeWorld = target
    const isCrane = target === 'crane'

    highwayMount.classList.toggle('is-hidden-world', isCrane)
    craneMount.classList.toggle('is-hidden-world', !isCrane)

    highwayRouteBar.classList.toggle('is-hidden-ui', isCrane)
    highwayScoreBlock.classList.toggle('is-hidden-ui', isCrane)
    highwayBottom.classList.toggle('is-hidden-ui', isCrane)
    btnPause.classList.toggle('is-hidden-ui', isCrane)
    btnHorn.classList.toggle('is-hidden-ui', isCrane)
    btnLights.classList.toggle('is-hidden-ui', isCrane)
    btnAutopilot.classList.toggle('is-hidden-ui', isCrane)

    craneRouteBar.classList.toggle('is-hidden-ui', !isCrane)
    craneScoreBlock.classList.toggle('is-hidden-ui', !isCrane)
    craneBottom.classList.toggle('is-hidden-ui', !isCrane)

    highwayGame.setPaused(isCrane)
    craneYard.setPaused(!isCrane)
    craneYard.setDrawerOpen(false)

    if (!isCrane) {
      highwayGame.resumeHighway()
      showToast('BACK ON 4-LANE HIGHWAY · DRIVE SAFE!', 'gold')
    } else if (scanSlugAfter) {
      craneYard.autoGrabAndScan(scanSlugAfter)
    } else {
      showToast('🏗️ GIANT CRANE OPERATOR · GRAB ANY CONTAINER & DROP ON SCANNER PAD!', 'emerald')
    }

    worldFade.classList.remove('is-active')
  }, 240)
}

function renderCurrentDrawer(trigger3DDispense = false): void {
  if (!currentDrawerView) return
  let footer: DrawerFooterOpts

  if (activeWorld === 'crane') {
    craneYard.setDrawerOpen(true)
    const idx = currentDrawerProject ? PROJECTS.findIndex((p) => p.slug === currentDrawerProject!.slug) : -1
    const nextProj = idx >= 0 ? PROJECTS[(idx + 1) % PROJECTS.length] : PROJECTS[0]
    footer = {
      backLabel: '← Return Container to Bay',
      canGoBackSection: drawerHistory.length > 0,
      nextProjectSlug: nextProj.slug,
      nextActionLabel: `Auto-Scan Next: ${nextProj.shortName} 🏗️`,
    }
  } else {
    const idx = currentDrawerStop ? HIGHWAY_STOPS.findIndex((s) => s.id === currentDrawerStop!.id) : -1
    const nextStop = idx >= 0 ? HIGHWAY_STOPS[(idx + 1) % HIGHWAY_STOPS.length] : HIGHWAY_STOPS[0]
    footer = {
      backLabel: '← Reload & Highway',
      canGoBackSection: drawerHistory.length > 0,
      nextStopId: nextStop.id,
      nextActionLabel: nextStop.opensWorld ? 'Giant Crane Yard 🏗️ →' : `Next: ${nextStop.shortLabel} →`,
    }
  }

  const rendered = renderDrawer(currentDrawerView, telemetry, footer, {
    mode: drawerMode,
    packageIndex: drawerPackageIndex,
  })
  drawerPackageCount = rendered.packageCount
  drawerPackageIndex = rendered.activeIndex

  const isMachineView = drawerMode === 'conveyor' && currentDrawerView.kind !== 'projects-all'
  drawerSheet.innerHTML = rendered.html
  drawerSheet.classList.toggle('is-machine-mode', isMachineView)
  drawerSheet.classList.toggle('is-peek-hidden', drawerPeekHidden)
  drawerSheet.classList.add('is-open')
  drawerSheet.setAttribute('aria-hidden', drawerPeekHidden ? 'true' : 'false')
  drawerBackdrop.classList.toggle('is-machine-mode', isMachineView)
  drawerBackdrop.classList.toggle('is-open', !drawerPeekHidden)
  btnRestoreDrawer.classList.toggle('is-visible', drawerPeekHidden)
  btnRestoreDrawer.setAttribute('aria-hidden', drawerPeekHidden ? 'false' : 'true')

  if (trigger3DDispense && drawerMode === 'conveyor' && rendered.packageCount > 0) {
    dispense3DPackage(rendered.activeAccent)
  }
}

function openDrawer(view: DrawerView, stop?: HighwayStop, project?: Project, pushHistory = false): void {
  closeAllDropdowns()
  hideCrashModal()
  setPauseModalOpen(false)
  highwayGame?.setUserPaused(false)
  if (pushHistory && currentDrawerView) {
    drawerHistory.push(currentDrawerView)
  } else if (!pushHistory) {
    drawerHistory.length = 0
  }
  currentDrawerView = view
  drawerPackageIndex = 0
  drawerPeekHidden = false
  if (stop !== undefined) currentDrawerStop = stop
  if (project !== undefined) currentDrawerProject = project
  // In World 2, CraneYardWorld already dispenses Package 01 right when scanning finishes;
  // in World 1, dispense Package 01 immediately down the depot's 3D conveyor belt!
  const autoDispense = activeWorld === 'highway' && view.kind !== 'projects-all'
  renderCurrentDrawer(autoDispense)
}

function goBackDrawerSection(): void {
  const prev = drawerHistory.pop()
  if (!prev) {
    closeDrawer()
    return
  }
  currentDrawerView = prev
  drawerPackageIndex = 0
  renderCurrentDrawer(activeWorld === 'highway' && prev.kind !== 'projects-all')
}

function closeDrawer(): void {
  drawerHistory.length = 0
  currentDrawerView = null
  currentDrawerStop = undefined
  currentDrawerProject = undefined
  drawerPeekHidden = false
  drawerSheet.classList.remove('is-open', 'is-machine-mode', 'is-peek-hidden')
  drawerSheet.setAttribute('aria-hidden', 'true')
  drawerBackdrop.classList.remove('is-open', 'is-machine-mode')
  btnRestoreDrawer.classList.remove('is-visible')
  btnRestoreDrawer.setAttribute('aria-hidden', 'true')

  if (activeWorld === 'crane') {
    craneYard.setDrawerOpen(false)
  } else {
    highwayGame.resumeHighway()
  }
}

function ensure3DInitialized(): Promise<void> {
  if (!bootPromise) {
    bootPromise = bootstrap3DWorlds()
  }
  return bootPromise
}

async function bootstrap3DWorlds(): Promise<void> {
  const assets = new AssetLibrary()
  await assets.loadAll((ratio) => {
    const pct = Math.round(ratio * 100)
    loaderFill.style.width = `${pct}%`
    loaderPct.textContent = `${pct}%`
  })

  highwayGame = new HighwayGame(highwayMount, assets, sharedAudio, {
    onEventToast: (text, tone) => showToast(text, tone),
    onStopUnloaded: (stop) => {
      if (stop.opensWorld === 'port') {
        switchWorld('crane')
      } else if (stop.drawerView) {
        openDrawer(stop.drawerView, stop)
      }
    },
    onGameOver: (summary) => showCrashModal(summary),
    onHudUpdate: (hud: HighwayHudSnapshot) => {
      hudSpeed.textContent = String(hud.speedKmh)
      hudSpeed.classList.toggle('is-boost', hud.boosting)
      hudScore.textContent = hud.score.toLocaleString('en-US')

      hudTurboPct.textContent = hud.turboCooling ? 'COOL' : `${hud.turboFuel}%`
      hudTurboFill.style.width = `${hud.turboFuel}%`
      hudTurboFill.classList.toggle('is-cooling', hud.turboCooling)

      if (hud.combo > 1) {
        hudCombo.style.display = 'inline-block'
        hudCombo.textContent = `×${hud.combo}`
      } else {
        hudCombo.style.display = 'none'
      }

      hudNextKicker.textContent = `NEXT EXIT · ${hud.nextStopDistance}M · ${hud.deliveredCount}/${HIGHWAY_STOPS.length} VISITED`
      hudNextName.textContent = `${hud.nextStop.index} · ${hud.nextStop.title}`

      btnLights.classList.toggle('is-active', hud.headlightsOn)
      btnAutopilot.classList.toggle('is-active', hud.autopilot)
      btnAutopilot.textContent = hud.autopilot ? 'AUTO:ON' : 'AUTO'
      btnMute.textContent = hud.sfxMuted ? '🔇' : '🔊'
      btnMusic.classList.toggle('is-active', hud.musicEnabled)
      btnMusic.textContent = hud.musicEnabled ? '🎵 ON' : '🎵 OFF'
      btnNextTrack.title = `Next Track (Now: ${hud.trackName})`

      const pills = highwayRouteBar.querySelectorAll<HTMLButtonElement>('[data-stop-id]')
      for (const pill of pills) {
        const id = pill.dataset.stopId ?? ''
        pill.classList.toggle('is-delivered', hud.deliveredIds.includes(id))
        pill.classList.toggle('is-next', id === hud.nextStop.id)
      }

      if (hud.mode === 'driving' && hud.nearestStop) {
        dockPrompt.classList.add('is-visible')
        dockTitle.textContent = `EXIT ${hud.nearestStop.index} · ${hud.nearestStop.title.toUpperCase()}`
      } else {
        dockPrompt.classList.remove('is-visible')
      }
    },
  })

  craneYard = new CraneYardWorld(craneMount, assets, sharedAudio, {
    onEventToast: (text, tone) => showToast(text, tone),
    onProjectScanned: (project) => {
      openDrawer({ kind: 'project', slug: project.slug }, undefined, project)
    },
    onHudUpdate: (hud: CraneHudSnapshot) => {
      craneScannedVal.textContent = `${hud.inspectedCount}/${hud.totalProjects}`
      if (hud.inspectedSlugs.length !== craneInspectedSlugs.length) {
        craneInspectedSlugs = hud.inspectedSlugs
        renderProjectDropdownItems()
      }
      if (hud.carryingProject) {
        craneStatusKicker.textContent = `📦 CARRYING: ${hud.carryingProject.name.toUpperCase()}`
        craneStatusName.textContent = hud.overScanner
          ? 'Aligned over Holographic Scanner Pad — press [SPACE] to scan!'
          : 'Roll bridge SOUTH (S / ↓) over the glowing blue Scanner Pad'
        craneTargetTitle.textContent = hud.overScanner ? 'HOLOGRAPHIC SCANNER PAD LOCKED' : 'CARRY TO SCANNER PAD (SOUTH)'
        craneTargetSub.textContent = hud.overScanner
          ? 'Release spreader to scan container & inspect project'
          : 'Or press [SPACE] elsewhere to return container to its bay'
        btnCraneGrab.textContent = hud.overScanner ? '⚡ Scan Container [SPACE]' : '⬇ Release [SPACE]'
      } else if (hud.hoveredProject) {
        craneStatusKicker.textContent = `🎯 TARGET LOCKED · BAY ${hud.hoveredProject.index}`
        craneStatusName.textContent = `${hud.hoveredProject.name} — ${hud.hoveredProject.phase}`
        craneTargetTitle.textContent = `BAY ${hud.hoveredProject.index} · ${hud.hoveredProject.name.toUpperCase()}`
        craneTargetSub.textContent = 'Press [SPACE] or click to lower magnetic spreader & grab!'
        btnCraneGrab.textContent = '⬇ Grab Container [SPACE]'
      } else {
        craneStatusKicker.textContent = '🏗️ GIANT GANTRY CRANE READY'
        craneStatusName.textContent = 'Move laser reticle over any container bay or choose from Auto-Crane above'
        craneTargetTitle.textContent = 'ALIGN OVER ANY CONTAINER'
        craneTargetSub.textContent = 'WASD / Arrows move bridge & trolley across the terminal rails'
        btnCraneGrab.textContent = '⬇ Grab / Drop [SPACE]'
      }
    },
  })

  worldsReady = true
  loader.classList.add('is-hidden')
  if (telemetry) {
    highwayGame.applyTelemetry(telemetry)
    craneYard.applyTelemetry(telemetry)
  }
  if (siteMode === 'classic') {
    highwayGame.setPaused(true)
    craneYard.setPaused(true)
  } else {
    highwayGame.setPaused(activeWorld !== 'highway')
    craneYard.setPaused(activeWorld !== 'crane')
    showToast('4-LANE HIGHWAY READY! STAY IN LANE 4 TO ENTER ANY EXIT', 'gold')
  }
}

highwayRouteBar.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-stop-id]')
  if (!btn?.dataset.stopId) return
  const stop = HIGHWAY_STOPS.find((s) => s.id === btn.dataset.stopId)
  if (!stop) return
  hideCrashModal()
  setPauseModalOpen(false)
  highwayGame.setUserPaused(false)
  if (drawerSheet.classList.contains('is-open')) {
    drawerSheet.classList.remove('is-open')
    drawerBackdrop.classList.remove('is-open')
  }
  if (stop.opensWorld === 'port') {
    switchWorld('crane')
    return
  }
  highwayGame.fastForwardToStop(stop.id)
})

document.getElementById('btn-back-to-highway-world')!.addEventListener('click', () => switchWorld('highway'))

// Custom Golden-Hour Dropdowns (World 2 Crane Yard)
btnDdCategory.addEventListener('click', (e) => {
  e.stopPropagation()
  const willOpen = !ddCategory.classList.contains('is-open')
  closeAllDropdowns()
  if (willOpen) {
    ddCategory.classList.add('is-open')
    btnDdCategory.setAttribute('aria-expanded', 'true')
  }
})

btnDdProject.addEventListener('click', (e) => {
  e.stopPropagation()
  const willOpen = !ddProject.classList.contains('is-open')
  closeAllDropdowns()
  if (willOpen) {
    ddProject.classList.add('is-open')
    btnDdProject.setAttribute('aria-expanded', 'true')
  }
})

ddCategoryMenu.addEventListener('click', (e) => {
  const item = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-cat-value]')
  if (!item?.dataset.catValue) return
  selectedCategory = item.dataset.catValue
  ddCategoryLabel.textContent = item.dataset.catLabel ?? 'All Containers'
  const col = item.dataset.catColor ?? '#f59e0b'
  ddCategoryDot.style.color = col
  ddCategoryDot.style.background = col
  ddCategoryMenu.querySelectorAll('.hud-dropdown-item').forEach((el) => el.classList.remove('is-selected'))
  item.classList.add('is-selected')
  renderProjectDropdownItems()
  closeAllDropdowns()
})

ddProjectMenu.addEventListener('click', (e) => {
  const item = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-auto-scan-slug]')
  if (!item?.dataset.autoScanSlug) return
  const slug = item.dataset.autoScanSlug
  closeAllDropdowns()
  craneYard.autoGrabAndScan(slug)
})

document.addEventListener('click', (e) => {
  if (!(e.target as HTMLElement).closest('.hud-dropdown')) {
    closeAllDropdowns()
  }
})

document.getElementById('btn-crane-directory')!.addEventListener('click', () => openDrawer({ kind: 'projects-all' }))
btnCraneGrab.addEventListener('click', () => craneYard.triggerGrabOrDrop())
document.getElementById('btn-cv')!.addEventListener('click', () => openDrawer({ kind: 'about' }, HIGHWAY_STOPS[0]))
document.getElementById('btn-manifest')!.addEventListener('click', () => {
  if (activeWorld === 'highway') switchWorld('crane')
  else openDrawer({ kind: 'projects-all' })
})

// Pause modal buttons
btnPause.addEventListener('click', toggleHighwayPause)
document.getElementById('btn-resume-pause')!.addEventListener('click', () => {
  highwayGame.setUserPaused(false)
  setPauseModalOpen(false)
})
document.getElementById('btn-pause-restart')!.addEventListener('click', () => {
  highwayGame.setUserPaused(false)
  setPauseModalOpen(false)
  highwayGame.retryRun()
})
document.getElementById('btn-pause-crane')!.addEventListener('click', () => switchWorld('crane'))

// Crash modal buttons
document.getElementById('btn-retry-run')!.addEventListener('click', () => {
  hideCrashModal()
  highwayGame.retryRun()
})
document.getElementById('btn-crash-crane')!.addEventListener('click', () => switchWorld('crane'))

btnHorn.addEventListener('click', () => highwayGame.honkHorn())
btnLights.addEventListener('click', () => highwayGame.toggleHeadlights())
btnTime.addEventListener('click', () => cycleTimeOfDay())
btnAutopilot.addEventListener('click', () => highwayGame.toggleAutopilot())

btnMusic.addEventListener('click', () => {
  const on = sharedAudio.toggleMusic()
  btnMusic.classList.toggle('is-active', on)
  btnMusic.textContent = on ? '🎵 ON' : '🎵 OFF'
  showToast(on ? `🎵 PLAYING: ${sharedAudio.getCurrentTrack().name.toUpperCase()}` : '🎵 MUSIC PAUSED', 'gold')
})

btnNextTrack.addEventListener('click', () => {
  const track = sharedAudio.nextTrack()
  btnMusic.classList.add('is-active')
  btnMusic.textContent = '🎵 ON'
  showToast(`🎵 TRACK: ${track.name.toUpperCase()}`, 'emerald')
})

btnMute.addEventListener('click', () => {
  const muted = sharedAudio.toggleSfxMute()
  btnMute.textContent = muted ? '🔇' : '🔊'
})

document.getElementById('btn-dock-now')!.addEventListener('click', () => highwayGame.dockNearestStop())
drawerBackdrop.addEventListener('click', closeDrawer)
btnRestoreDrawer.addEventListener('click', () => {
  drawerPeekHidden = false
  renderCurrentDrawer(false)
})

drawerSheet.addEventListener('click', (e) => {
  const target = e.target as HTMLElement
  if (target.closest('[data-print-cv]')) {
    window.print()
    return
  }
  if (target.closest('[data-toggle-peek]')) {
    drawerPeekHidden = !drawerPeekHidden
    renderCurrentDrawer(false)
    return
  }
  const modeAttr = target.closest<HTMLElement>('[data-set-drawer-mode]')?.dataset.setDrawerMode
  if (modeAttr === 'conveyor' || modeAttr === 'full') {
    if (drawerMode !== modeAttr) {
      drawerMode = modeAttr
      renderCurrentDrawer(modeAttr === 'conveyor')
    }
    return
  }
  const pkgStepAttr = target.closest<HTMLElement>('[data-pkg-step]')?.dataset.pkgStep
  if (pkgStepAttr && drawerPackageCount > 0) {
    const delta = Number(pkgStepAttr)
    drawerPackageIndex = (drawerPackageIndex + delta + drawerPackageCount) % drawerPackageCount
    renderCurrentDrawer(true)
    return
  }
  const pkgIdxAttr = target.closest<HTMLElement>('[data-pkg-idx]')?.dataset.pkgIdx
  if (pkgIdxAttr !== undefined && drawerPackageCount > 0) {
    const nextIdx = Number(pkgIdxAttr)
    if (!Number.isNaN(nextIdx)) {
      drawerPackageIndex = nextIdx
      renderCurrentDrawer(true)
    }
    return
  }
  if (target.closest('[data-drawer-back]')) {
    goBackDrawerSection()
    return
  }
  if (target.closest('[data-close-drawer]')) {
    closeDrawer()
    return
  }
  if (target.closest('[data-enter-port]')) {
    switchWorld('crane')
    return
  }
  const openAttr = target.closest<HTMLElement>('[data-open-drawer]')?.dataset.openDrawer
  if (openAttr === 'about' || openAttr === 'experience' || openAttr === 'skills' || openAttr === 'projects-all') {
    openDrawer({ kind: openAttr }, undefined, undefined, true)
    return
  }
  const jumpStop = target.closest<HTMLElement>('[data-jump-stop]')?.dataset.jumpStop
  if (jumpStop) {
    const stop = HIGHWAY_STOPS.find((s) => s.id === jumpStop)
    drawerHistory.length = 0
    currentDrawerView = null
    drawerPeekHidden = false
    drawerSheet.classList.remove('is-open', 'is-machine-mode', 'is-peek-hidden')
    drawerBackdrop.classList.remove('is-open', 'is-machine-mode')
    btnRestoreDrawer.classList.remove('is-visible')
    if (stop?.opensWorld === 'port') switchWorld('crane')
    else if (stop) highwayGame.fastForwardToStop(stop.id)
    return
  }
  const deliverSlug = target.closest<HTMLElement>('[data-deliver-project]')?.dataset.deliverProject
  if (deliverSlug) {
    drawerHistory.length = 0
    currentDrawerView = null
    drawerPeekHidden = false
    drawerSheet.classList.remove('is-open', 'is-machine-mode', 'is-peek-hidden')
    drawerBackdrop.classList.remove('is-open', 'is-machine-mode')
    btnRestoreDrawer.classList.remove('is-visible')
    if (activeWorld !== 'crane') switchWorld('crane', deliverSlug)
    else craneYard.autoGrabAndScan(deliverSlug)
  }
})

window.addEventListener('keydown', (e) => {
  if (siteMode === 'classic') return
  sharedAudio.unlock()
  if (e.code === 'Escape') {
    if (ddCategory.classList.contains('is-open') || ddProject.classList.contains('is-open')) {
      closeAllDropdowns()
      return
    }
    if (drawerSheet.classList.contains('is-open')) {
      closeDrawer()
    } else if (activeWorld === 'highway' && !isCrashed) {
      toggleHighwayPause()
    }
  } else if (
    drawerSheet.classList.contains('is-open') &&
    drawerMode === 'conveyor' &&
    drawerPackageCount > 1 &&
    (e.code === 'ArrowLeft' || e.code === 'ArrowRight')
  ) {
    e.preventDefault()
    const delta = e.code === 'ArrowRight' ? 1 : -1
    drawerPackageIndex = (drawerPackageIndex + delta + drawerPackageCount) % drawerPackageCount
    renderCurrentDrawer(true)
  } else if (e.code === 'KeyT' && !drawerSheet.classList.contains('is-open')) {
    cycleTimeOfDay()
  } else if (isCrashed && activeWorld === 'highway' && (e.code === 'KeyR' || e.code === 'Space' || e.code === 'Enter')) {
    e.preventDefault()
    hideCrashModal()
    highwayGame.retryRun()
  }
})

// Mobile touch controls (World 1)
let touchSteer = 0
let touchBoost = false
const syncTouch = () => highwayGame?.setTouchInput(touchSteer, touchBoost, false)

const bindHold = (id: string, onDown: () => void, onUp: () => void) => {
  const el = document.getElementById(id)!
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault()
    sharedAudio.unlock()
    onDown()
  })
  el.addEventListener('pointerup', onUp)
  el.addEventListener('pointerleave', onUp)
  el.addEventListener('pointercancel', onUp)
}

bindHold('touch-left', () => { touchSteer = -1; syncTouch() }, () => { touchSteer = 0; syncTouch() })
bindHold('touch-right', () => { touchSteer = 1; syncTouch() }, () => { touchSteer = 0; syncTouch() })
bindHold('touch-boost', () => { touchBoost = true; syncTouch() }, () => { touchBoost = false; syncTouch() })
document.getElementById('touch-horn')!.addEventListener('pointerdown', (e) => {
  e.preventDefault()
  highwayGame?.honkHorn()
})

// Mobile touch controls (World 2 Giant Crane)
let cmx = 0
let cmz = 0
const syncCraneTouch = () => craneYard?.setTouchMove(cmx, cmz)
bindHold('ctouch-left', () => { cmx = -1; syncCraneTouch() }, () => { cmx = 0; syncCraneTouch() })
bindHold('ctouch-right', () => { cmx = 1; syncCraneTouch() }, () => { cmx = 0; syncCraneTouch() })
bindHold('ctouch-up', () => { cmz = -1; syncCraneTouch() }, () => { cmz = 0; syncCraneTouch() })
bindHold('ctouch-down', () => { cmz = 1; syncCraneTouch() }, () => { cmz = 0; syncCraneTouch() })
document.getElementById('ctouch-grab')!.addEventListener('pointerdown', (e) => {
  e.preventDefault()
  craneYard?.triggerGrabOrDrop()
})

// Fetch lightweight live telemetry immediately for both Classic and 3D modes
void fetchEcosystemTelemetry().then((data) => {
  if (!data) return
  telemetry = data
  const count = Object.keys(data.services).length
  const ok = Object.values(data.services).filter((s) => s.status === 'operational').length
  statusText.textContent = `${ok}/${count} systems operational`
  statusDot.style.background = ok === count ? '#22c55e' : '#f59e0b'
  if (worldsReady) {
    highwayGame.applyTelemetry(data)
    craneYard.applyTelemetry(data)
  }
  if (siteMode === 'classic') {
    classicView.innerHTML = renderClassicPortfolio(telemetry, classicCategory)
  }
})

// Boot directly into saved/requested mode:
// If Classic Mode is active, ZERO 3D models are downloaded and ZERO WebGL renderers are created!
setSiteMode(detectInitialSiteMode())
