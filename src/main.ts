import './styles/main.css'
import { PROFILE } from './data/profile'
import { HighwayGame, type CrashSummary, type HighwayHudSnapshot } from './highway/HighwayGame'
import { HIGHWAY_STOPS, type HighwayStop } from './highway/stops'
import { fetchEcosystemTelemetry, type EcosystemTelemetry } from './services/status'
import { renderDrawer, type DrawerView } from './ui/renderers'

const app = document.getElementById('app')!

app.innerHTML = `
  <div class="stage-wrap">
    <div id="canvas-mount" class="canvas-mount"></div>

    <div id="loader" class="loader-screen">
      <div class="loader-kicker">EDMAROD FREIGHT CORRIDOR · BARRANQUILLA → CLOUD</div>
      <h1 class="loader-title">Golden-Hour Container Highway</h1>
      <p class="loader-sub">
        Loading 32 CC0 3D models &amp; textures (Kenney.nl) — dodge sunset traffic or pull into any of the 9 CV &amp; live project depots.
      </p>
      <div class="loader-bar-track">
        <div id="loader-fill" class="loader-bar-fill"></div>
      </div>
      <div id="loader-pct" class="loader-pct">0%</div>
    </div>

    <div id="toast-stack" class="toast-stack"></div>

    <div id="crash-modal" class="crash-overlay" aria-hidden="true">
      <div class="crash-card">
        <div class="crash-kicker">COLLISION DETECTED · FREIGHT RUN ENDED</div>
        <h2 class="crash-title">Truck Wrecked!</h2>
        <p class="crash-sub">Watch your articulated trailer clearance when weaving between lanes — or enable Auto-Pilot (P).</p>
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
            <span>DEPOTS</span>
            <strong id="crash-depots">0/9</strong>
          </div>
        </div>
        <div class="crash-actions">
          <button type="button" id="btn-retry-run" class="dock-cta">↻ Retry Highway Run [R]</button>
          <button type="button" id="btn-crash-cv" class="hud-btn">Open CV &amp; Projects</button>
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
            <button type="button" class="hud-btn" id="btn-manifest">6 Apps</button>
          </div>
        </div>

        <nav class="hud-panel route-bar" id="route-bar" aria-label="Highway Depots">
          ${HIGHWAY_STOPS.map(
            (s) => `
            <button type="button" class="route-pill" data-stop-id="${s.id}" title="Fast-forward to ${s.title}">
              <span class="idx">${s.index}</span>
              <span>${s.shortLabel}</span>
            </button>`,
          ).join('')}
        </nav>

        <div class="hud-panel hud-right-tools">
          <div class="score-block">
            <span class="score-label">FREIGHT SCORE</span>
            <span class="score-val"><span id="hud-score">0</span><span id="hud-combo" class="combo-tag" style="display:none;">×2</span></span>
          </div>
          <button type="button" class="hud-btn" id="btn-autopilot" title="Toggle Auto-Pilot (P)">AUTO-PILOT</button>
          <button type="button" class="hud-btn" id="btn-mute" title="Toggle Audio">SFX ON</button>
        </div>
      </div>

      <div class="hud-bottom">
        <div class="hud-panel dash-card">
          <div class="speed-gauge">
            <span id="hud-speed" class="speed-num">80</span>
            <span class="speed-unit">KM/H</span>
          </div>
          <div class="next-stop-box">
            <span id="hud-next-kicker" class="next-stop-kicker">NEXT DEPOT · 190M</span>
            <span id="hud-next-name" class="next-stop-name">01 · HQ · Edilberto Rodríguez</span>
          </div>
        </div>

        <div id="dock-prompt" class="dock-prompt">
          <div class="dock-prompt-copy">
            <strong id="dock-title">EXIT 01 · HQ · EDILBERTO</strong>
            <span id="dock-sub">Pull into right bay or press [E] to unload · Keep straight to race</span>
          </div>
          <button type="button" id="btn-dock-now" class="dock-cta">Unload Container [E]</button>
        </div>

        <div class="hud-panel key-hints">
          <span><span class="key-cap">A</span>/<span class="key-cap">D</span> Steer</span>
          <span><span class="key-cap">W</span>/<span class="key-cap">S</span> Speed</span>
          <span><span class="key-cap">SPACE</span> Boost</span>
          <span><span class="key-cap">E</span> Unload</span>
          <span><span class="key-cap">P</span> Auto</span>
        </div>

        <div class="touch-controls">
          <button type="button" class="touch-btn" id="touch-left" aria-label="Steer Left">◀</button>
          <button type="button" class="touch-btn" id="touch-right" aria-label="Steer Right">▶</button>
          <button type="button" class="touch-btn is-boost" id="touch-boost">TURBO</button>
        </div>
      </div>
    </div>

    <div id="drawer-backdrop" class="drawer-backdrop"></div>
    <aside id="drawer-sheet" class="drawer-sheet" aria-hidden="true"></aside>
  </div>
`

// DOM references
const canvasMount = document.getElementById('canvas-mount')!
const loader = document.getElementById('loader')!
const loaderFill = document.getElementById('loader-fill')!
const loaderPct = document.getElementById('loader-pct')!
const toastStack = document.getElementById('toast-stack')!
const crashModal = document.getElementById('crash-modal')!
const crashScore = document.getElementById('crash-score')!
const crashCombo = document.getElementById('crash-combo')!
const crashDepots = document.getElementById('crash-depots')!
const statusDot = document.getElementById('status-dot')!
const statusText = document.getElementById('status-text')!
const routeBar = document.getElementById('route-bar')!
const hudScore = document.getElementById('hud-score')!
const hudCombo = document.getElementById('hud-combo')!
const hudSpeed = document.getElementById('hud-speed')!
const hudNextKicker = document.getElementById('hud-next-kicker')!
const hudNextName = document.getElementById('hud-next-name')!
const dockPrompt = document.getElementById('dock-prompt')!
const dockTitle = document.getElementById('dock-title')!
const btnAutopilot = document.getElementById('btn-autopilot')!
const btnMute = document.getElementById('btn-mute')!
const btnDockNow = document.getElementById('btn-dock-now')!
const drawerBackdrop = document.getElementById('drawer-backdrop')!
const drawerSheet = document.getElementById('drawer-sheet')!

let telemetry: EcosystemTelemetry | null = null
let activeStop: HighwayStop | null = null
let isCrashed = false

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
  }, 2100)
}

function hideCrashModal(): void {
  isCrashed = false
  crashModal.classList.remove('is-open')
  crashModal.setAttribute('aria-hidden', 'true')
}

function showCrashModal(summary: CrashSummary): void {
  isCrashed = true
  crashScore.textContent = summary.score.toLocaleString('en-US')
  crashCombo.textContent = `×${summary.bestCombo}`
  crashDepots.textContent = `${summary.deliveredCount}/9`
  crashModal.classList.add('is-open')
  crashModal.setAttribute('aria-hidden', 'false')
}

function openDrawer(view: DrawerView, stop?: HighwayStop): void {
  hideCrashModal()
  activeStop = stop ?? null
  let nextStop: HighwayStop | undefined
  if (stop) {
    const idx = HIGHWAY_STOPS.findIndex((s) => s.id === stop.id)
    nextStop = HIGHWAY_STOPS[(idx + 1) % HIGHWAY_STOPS.length]
  }
  drawerSheet.innerHTML = renderDrawer(view, telemetry, nextStop?.id, nextStop?.shortLabel)
  drawerSheet.classList.add('is-open')
  drawerSheet.setAttribute('aria-hidden', 'false')
  drawerBackdrop.classList.add('is-open')
}

function closeDrawer(): void {
  drawerSheet.classList.remove('is-open')
  drawerSheet.setAttribute('aria-hidden', 'true')
  drawerBackdrop.classList.remove('is-open')
  activeStop = null
  game.resumeHighway()
}

const game = new HighwayGame(canvasMount, {
  onLoadProgress: (ratio) => {
    const pct = Math.round(ratio * 100)
    loaderFill.style.width = `${pct}%`
    loaderPct.textContent = `${pct}%`
  },
  onReady: () => {
    loader.classList.add('is-hidden')
    showToast('GOLDEN-HOUR HIGHWAY READY · AVOID CRASHES OR PULL INTO ANY DEPOT', 'gold')
  },
  onEventToast: (text, tone) => {
    showToast(text, tone)
  },
  onStopUnloaded: (stop) => {
    openDrawer(stop.drawerView, stop)
  },
  onGameOver: (summary) => {
    showCrashModal(summary)
  },
  onHudUpdate: (hud: HighwayHudSnapshot) => {
    hudSpeed.textContent = String(hud.speedKmh)
    hudSpeed.classList.toggle('is-boost', hud.boosting)
    hudScore.textContent = hud.score.toLocaleString('en-US')

    if (hud.combo > 1) {
      hudCombo.style.display = 'inline-block'
      hudCombo.textContent = `×${hud.combo}`
    } else {
      hudCombo.style.display = 'none'
    }

    hudNextKicker.textContent = `NEXT DEPOT · ${hud.nextStopDistance}M · ${hud.deliveredCount}/9 DELIVERED`
    hudNextName.textContent = `${hud.nextStop.index} · ${hud.nextStop.title}`

    btnAutopilot.classList.toggle('is-active', hud.autopilot)
    btnAutopilot.textContent = hud.autopilot ? 'AUTO: ON' : 'AUTO-PILOT'
    btnMute.textContent = hud.muted ? 'SFX OFF' : 'SFX ON'

    const pills = routeBar.querySelectorAll<HTMLButtonElement>('[data-stop-id]')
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

routeBar.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-stop-id]')
  if (!btn?.dataset.stopId) return
  hideCrashModal()
  if (drawerSheet.classList.contains('is-open')) {
    drawerSheet.classList.remove('is-open')
    drawerBackdrop.classList.remove('is-open')
  }
  game.fastForwardToStop(btn.dataset.stopId)
})

document.getElementById('btn-cv')!.addEventListener('click', () => {
  openDrawer({ kind: 'about' }, HIGHWAY_STOPS[0])
})

document.getElementById('btn-manifest')!.addEventListener('click', () => {
  openDrawer({ kind: 'projects-all' })
})

document.getElementById('btn-retry-run')!.addEventListener('click', () => {
  hideCrashModal()
  game.retryRun()
})

document.getElementById('btn-crash-cv')!.addEventListener('click', () => {
  openDrawer({ kind: 'about' }, HIGHWAY_STOPS[0])
})

btnAutopilot.addEventListener('click', () => {
  game.toggleAutopilot()
})

btnMute.addEventListener('click', () => {
  game.toggleMute()
})

btnDockNow.addEventListener('click', () => {
  game.dockNearestStop()
})

drawerBackdrop.addEventListener('click', closeDrawer)

drawerSheet.addEventListener('click', (e) => {
  const target = e.target as HTMLElement
  if (target.closest('[data-close-drawer]')) {
    closeDrawer()
    return
  }
  const openAttr = target.closest<HTMLElement>('[data-open-drawer]')?.dataset.openDrawer
  if (openAttr === 'about' || openAttr === 'experience' || openAttr === 'skills' || openAttr === 'projects-all') {
    openDrawer({ kind: openAttr }, activeStop ?? undefined)
    return
  }
  const jumpStop = target.closest<HTMLElement>('[data-jump-stop]')?.dataset.jumpStop
  if (jumpStop) {
    drawerSheet.classList.remove('is-open')
    drawerBackdrop.classList.remove('is-open')
    game.fastForwardToStop(jumpStop)
  }
})

window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && drawerSheet.classList.contains('is-open')) {
    closeDrawer()
  } else if (isCrashed && (e.code === 'KeyR' || e.code === 'Space' || e.code === 'Enter')) {
    e.preventDefault()
    hideCrashModal()
    game.retryRun()
  }
})

// Mobile touch controls
let touchSteer = 0
let touchBoost = false
const syncTouch = () => game.setTouchInput(touchSteer, touchBoost, false)

const bindHold = (id: string, onDown: () => void, onUp: () => void) => {
  const el = document.getElementById(id)!
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault()
    onDown()
    syncTouch()
  })
  const release = () => {
    onUp()
    syncTouch()
  }
  el.addEventListener('pointerup', release)
  el.addEventListener('pointerleave', release)
  el.addEventListener('pointercancel', release)
}

bindHold('touch-left', () => (touchSteer = -1), () => (touchSteer = 0))
bindHold('touch-right', () => (touchSteer = 1), () => (touchSteer = 0))
bindHold('touch-boost', () => (touchBoost = true), () => (touchBoost = false))

void fetchEcosystemTelemetry().then((data) => {
  if (!data) return
  telemetry = data
  game.applyTelemetry(data)
  const count = Object.keys(data.services).length
  const ok = Object.values(data.services).filter((s) => s.status === 'operational').length
  statusText.textContent = `${ok}/${count} systems operational`
  statusDot.style.background = ok === count ? '#22c55e' : '#f59e0b'
})
