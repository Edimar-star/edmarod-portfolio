import './styles/main.css'
import { ArchipelagoWorld, type ArchipelagoHudSnapshot } from './archipelago/ArchipelagoWorld'
import { PROFILE } from './data/profile'
import { PROJECTS, type Project } from './data/projects'
import { AssetLibrary } from './highway/AssetLibrary'
import { AudioFX } from './highway/AudioFX'
import { TIME_ORDER, TIME_PRESETS, type TimeOfDay } from './highway/environment'
import { HighwayGame, type CrashSummary, type HighwayHudSnapshot } from './highway/HighwayGame'
import { HIGHWAY_STOPS, type HighwayStop } from './highway/stops'
import { fetchEcosystemTelemetry, type EcosystemTelemetry } from './services/status'
import { renderDrawer, type DrawerFooterOpts, type DrawerView } from './ui/renderers'

type ActiveWorld = 'highway' | 'archipelago'

const app = document.getElementById('app')!

app.innerHTML = `
  <div class="stage-wrap">
    <div id="highway-mount" class="canvas-mount"></div>
    <div id="archipelago-mount" class="canvas-mount is-hidden-world"></div>

    <div id="loader" class="loader-screen">
      <div class="loader-kicker">EDMAROD FREIGHT CORRIDOR · BARRANQUILLA → CARIBBEAN SEA</div>
      <h1 class="loader-title">Golden-Hour Highway &amp; Archipelago</h1>
      <p class="loader-sub">
        Loading CC0 3D models: semi-truck, traffic, coastal birds, cargo ship, lighthouses &amp; islands (Kenney.nl).
      </p>
      <div class="loader-bar-track">
        <div id="loader-fill" class="loader-bar-fill"></div>
      </div>
      <div id="loader-pct" class="loader-pct">0%</div>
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
          <button type="button" id="btn-pause-arch" class="hud-btn">⛵ Sail Archipelago</button>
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
          <button type="button" id="btn-crash-arch" class="hud-btn">Sail Projects Archipelago ⛵</button>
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

        <!-- WORLD 2: Scalable Caribbean Archipelago Navigation Bar -->
        <nav class="hud-panel route-bar is-hidden-ui" id="arch-route-bar" aria-label="Caribbean Archipelago Islands">
          <button type="button" class="route-pill is-port-back" id="btn-back-to-highway-world">← Drive Highway</button>
          <select id="arch-category-filter" class="port-select" aria-label="Filter islands by category">
            <option value="all">All Islands (${PROJECTS.length})</option>
            <option value="data-ai">Data &amp; AI</option>
            <option value="vps">VPS Realtime</option>
            <option value="edge">Cloudflare Edge</option>
          </select>
          <select id="arch-island-select" class="port-select" aria-label="Auto-sail to project island">
            <option value="">Sail to Island…</option>
            ${PROJECTS.map((p) => `<option value="${p.slug}">${p.index} · ${p.name}</option>`).join('')}
          </select>
          <button type="button" class="route-pill" id="btn-arch-directory">Islands Grid</button>
        </nav>

        <!-- Right Controls -->
        <div class="hud-panel hud-right-tools" id="shared-tools">
          <div class="score-block" id="highway-score-block">
            <span class="score-label">SCORE</span>
            <span class="score-val"><span id="hud-score">0</span><span id="hud-combo" class="combo-tag" style="display:none;">×2</span></span>
          </div>
          <div class="score-block is-hidden-ui" id="arch-score-block">
            <span class="score-label">ISLANDS</span>
            <span class="score-val" id="arch-visited-val">0/${PROJECTS.length}</span>
          </div>
          <button type="button" class="hud-btn" id="btn-pause" title="Pause Highway (Esc)">⏸</button>
          <button type="button" class="hud-btn" id="btn-horn" title="Blast Air Horn / Ship Foghorn (H)">📯</button>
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
            <span id="dock-sub">Take right off-ramp or press [E] to exit · Keep straight to race</span>
          </div>
          <button type="button" id="btn-dock-now" class="dock-cta">Take Exit [E]</button>
        </div>

        <div class="hud-panel key-hints">
          <span><span class="key-cap">A</span>/<span class="key-cap">D</span> Steer</span>
          <span><span class="key-cap">SPACE</span> Turbo</span>
          <span><span class="key-cap">H</span> Horn</span>
          <span><span class="key-cap">L</span> Lights</span>
          <span><span class="key-cap">T</span> Sky</span>
          <span><span class="key-cap">E</span> Exit</span>
        </div>

        <div class="touch-controls">
          <button type="button" class="touch-btn" id="touch-left" aria-label="Steer Left">◀</button>
          <button type="button" class="touch-btn" id="touch-right" aria-label="Steer Right">▶</button>
          <button type="button" class="touch-btn" id="touch-horn" aria-label="Horn">📯</button>
          <button type="button" class="touch-btn is-boost" id="touch-boost">TURBO</button>
        </div>
      </div>

      <!-- WORLD 2 Bottom HUD (Caribbean Archipelago) -->
      <div class="hud-bottom is-hidden-ui" id="arch-bottom">
        <div class="hud-panel dash-card">
          <div class="speed-gauge">
            <span id="arch-speed" class="speed-num">0</span>
            <span class="speed-unit">KTS</span>
          </div>
          <div class="next-stop-box">
            <span id="arch-next-kicker" class="next-stop-kicker">🧭 NEXT ISLAND · 56M</span>
            <span id="arch-next-name" class="next-stop-name">01 · WeGotYou</span>
          </div>
        </div>

        <div id="arch-prompt" class="dock-prompt">
          <div class="dock-prompt-copy">
            <strong id="arch-prompt-title">ISLAND 01 · WEGOTYOU</strong>
            <span>Sail into mooring ring or press [E] to dock &amp; inspect project</span>
          </div>
          <button type="button" id="btn-arch-dock" class="dock-cta">Dock at Island [E]</button>
        </div>

        <div class="hud-panel key-hints">
          <span><span class="key-cap">W</span>/<span class="key-cap">S</span> Throttle</span>
          <span><span class="key-cap">A</span>/<span class="key-cap">D</span> Rudder</span>
          <span><span class="key-cap">SPACE</span> Wave Boost</span>
          <span><span class="key-cap">H</span> Foghorn</span>
          <span><span class="key-cap">E</span> Dock</span>
        </div>

        <div class="touch-controls">
          <button type="button" class="touch-btn" id="atouch-left" aria-label="Left">◀</button>
          <button type="button" class="touch-btn" id="atouch-fwd" aria-label="Forward">▲</button>
          <button type="button" class="touch-btn" id="atouch-right" aria-label="Right">▶</button>
          <button type="button" class="touch-btn is-boost" id="atouch-boost">FULL</button>
        </div>
      </div>
    </div>

    <div id="drawer-backdrop" class="drawer-backdrop"></div>
    <aside id="drawer-sheet" class="drawer-sheet" aria-hidden="true"></aside>
  </div>
`

// DOM references
const highwayMount = document.getElementById('highway-mount')!
const archMount = document.getElementById('archipelago-mount')!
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
const archScoreBlock = document.getElementById('arch-score-block')!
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

const archRouteBar = document.getElementById('arch-route-bar')!
const archBottom = document.getElementById('arch-bottom')!
const archCategoryFilter = document.getElementById('arch-category-filter') as HTMLSelectElement
const archIslandSelect = document.getElementById('arch-island-select') as HTMLSelectElement
const archVisitedVal = document.getElementById('arch-visited-val')!
const archSpeed = document.getElementById('arch-speed')!
const archNextKicker = document.getElementById('arch-next-kicker')!
const archNextName = document.getElementById('arch-next-name')!
const archPrompt = document.getElementById('arch-prompt')!
const archPromptTitle = document.getElementById('arch-prompt-title')!

const drawerBackdrop = document.getElementById('drawer-backdrop')!
const drawerSheet = document.getElementById('drawer-sheet')!

const sharedAudio = new AudioFX()
let telemetry: EcosystemTelemetry | null = null
let activeWorld: ActiveWorld = 'highway'
let timeIndex = 0
let highwayGame!: HighwayGame
let archipelago!: ArchipelagoWorld
let isCrashed = false

let currentDrawerView: DrawerView | null = null
let currentDrawerStop: HighwayStop | undefined
let currentDrawerProject: Project | undefined
const drawerHistory: DrawerView[] = []

window.addEventListener('pointerdown', () => sharedAudio.unlock(), { once: true })
document.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest('button')
  if (btn) btn.blur()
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
  archipelago?.setTimeOfDay(tod)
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

function populateIslandSelect(cat: string): void {
  const list = cat === 'all' ? PROJECTS : PROJECTS.filter((p) => p.category === cat)
  archIslandSelect.innerHTML =
    `<option value="">Sail to Island (${list.length})…</option>` +
    list.map((p) => `<option value="${p.slug}">${p.index} · ${p.name}</option>`).join('')
}

function switchWorld(target: ActiveWorld, sailSlugAfter?: string): void {
  if (activeWorld === target && !sailSlugAfter) return
  hideCrashModal()
  setPauseModalOpen(false)
  highwayGame?.setUserPaused(false)
  drawerHistory.length = 0
  currentDrawerView = null
  drawerSheet.classList.remove('is-open')
  drawerBackdrop.classList.remove('is-open')

  worldFade.classList.add('is-active')
  window.setTimeout(() => {
    activeWorld = target
    const isArch = target === 'archipelago'

    highwayMount.classList.toggle('is-hidden-world', isArch)
    archMount.classList.toggle('is-hidden-world', !isArch)

    highwayRouteBar.classList.toggle('is-hidden-ui', isArch)
    highwayScoreBlock.classList.toggle('is-hidden-ui', isArch)
    highwayBottom.classList.toggle('is-hidden-ui', isArch)
    btnPause.classList.toggle('is-hidden-ui', isArch)
    btnLights.classList.toggle('is-hidden-ui', isArch)
    btnAutopilot.classList.toggle('is-hidden-ui', isArch)

    archRouteBar.classList.toggle('is-hidden-ui', !isArch)
    archScoreBlock.classList.toggle('is-hidden-ui', !isArch)
    archBottom.classList.toggle('is-hidden-ui', !isArch)

    highwayGame.setPaused(isArch)
    archipelago.setPaused(!isArch)
    archipelago.setDrawerOpen(false)

    if (!isArch) {
      highwayGame.resumeHighway()
      showToast('BACK ON HIGHWAY · DRIVE SAFE!', 'gold')
    } else if (sailSlugAfter) {
      archipelago.sailToProjectIsland(sailSlugAfter)
    } else {
      showToast('⛵ WELCOME TO EDMAROD ARCHIPELAGO · SAIL TO ANY PROJECT ISLAND!', 'emerald')
    }

    worldFade.classList.remove('is-active')
  }, 240)
}

function renderCurrentDrawer(): void {
  if (!currentDrawerView) return
  let footer: DrawerFooterOpts

  if (activeWorld === 'archipelago') {
    archipelago.setDrawerOpen(true)
    const idx = currentDrawerProject ? PROJECTS.findIndex((p) => p.slug === currentDrawerProject!.slug) : -1
    const nextProj = idx >= 0 ? PROJECTS[(idx + 1) % PROJECTS.length] : PROJECTS[0]
    footer = {
      backLabel: '← Back to Sea',
      canGoBackSection: drawerHistory.length > 0,
      nextProjectSlug: nextProj.slug,
      nextActionLabel: `Sail Next: ${nextProj.shortName} ⛵`,
    }
  } else {
    const idx = currentDrawerStop ? HIGHWAY_STOPS.findIndex((s) => s.id === currentDrawerStop!.id) : -1
    const nextStop = idx >= 0 ? HIGHWAY_STOPS[(idx + 1) % HIGHWAY_STOPS.length] : HIGHWAY_STOPS[0]
    footer = {
      backLabel: '← Reload & Highway',
      canGoBackSection: drawerHistory.length > 0,
      nextStopId: nextStop.id,
      nextActionLabel: nextStop.opensWorld ? 'Sail Archipelago ⛵ →' : `Next: ${nextStop.shortLabel} →`,
    }
  }

  drawerSheet.innerHTML = renderDrawer(currentDrawerView, telemetry, footer)
  drawerSheet.classList.add('is-open')
  drawerSheet.setAttribute('aria-hidden', 'false')
  drawerBackdrop.classList.add('is-open')
}

function openDrawer(view: DrawerView, stop?: HighwayStop, project?: Project, pushHistory = false): void {
  hideCrashModal()
  setPauseModalOpen(false)
  highwayGame?.setUserPaused(false)
  if (pushHistory && currentDrawerView) {
    drawerHistory.push(currentDrawerView)
  } else if (!pushHistory) {
    drawerHistory.length = 0
  }
  currentDrawerView = view
  if (stop !== undefined) currentDrawerStop = stop
  if (project !== undefined) currentDrawerProject = project
  renderCurrentDrawer()
}

function goBackDrawerSection(): void {
  const prev = drawerHistory.pop()
  if (!prev) {
    closeDrawer()
    return
  }
  currentDrawerView = prev
  renderCurrentDrawer()
}

function closeDrawer(): void {
  drawerHistory.length = 0
  currentDrawerView = null
  currentDrawerStop = undefined
  currentDrawerProject = undefined
  drawerSheet.classList.remove('is-open')
  drawerSheet.setAttribute('aria-hidden', 'true')
  drawerBackdrop.classList.remove('is-open')

  if (activeWorld === 'archipelago') {
    archipelago.setDrawerOpen(false)
  } else {
    highwayGame.resumeHighway()
  }
}

async function bootstrapApp(): Promise<void> {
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
        switchWorld('archipelago')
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

  archipelago = new ArchipelagoWorld(archMount, assets, sharedAudio, {
    onEventToast: (text, tone) => showToast(text, tone),
    onIslandDocked: (project) => {
      openDrawer({ kind: 'project', slug: project.slug }, undefined, project)
    },
    onHudUpdate: (hud: ArchipelagoHudSnapshot) => {
      archVisitedVal.textContent = `${hud.visitedCount}/${hud.totalProjects}`
      archSpeed.textContent = String(hud.speedKnots)
      archNextKicker.textContent = hud.autoSailing
        ? `🧭 AUTO-SAILING · ${hud.nextDistance}M`
        : `🧭 NEXT ISLAND · ${hud.nextDistance}M`
      archNextName.textContent = `${hud.nextUnvisited.index} · ${hud.nextUnvisited.name}`

      if (hud.nearestProject) {
        archPrompt.classList.add('is-visible')
        archPromptTitle.textContent = `ISLAND ${hud.nearestProject.index} · ${hud.nearestProject.name.toUpperCase()}`
      } else {
        archPrompt.classList.remove('is-visible')
      }
    },
  })

  loader.classList.add('is-hidden')
  showToast('READY! [H] HORN · [L] LIGHTS · [T] SKY · [⏸] PAUSE', 'gold')

  void fetchEcosystemTelemetry().then((data) => {
    if (!data) return
    telemetry = data
    highwayGame.applyTelemetry(data)
    archipelago.applyTelemetry(data)
    const count = Object.keys(data.services).length
    const ok = Object.values(data.services).filter((s) => s.status === 'operational').length
    statusText.textContent = `${ok}/${count} systems operational`
    statusDot.style.background = ok === count ? '#22c55e' : '#f59e0b'
  })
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
    switchWorld('archipelago')
    return
  }
  highwayGame.fastForwardToStop(stop.id)
})

document.getElementById('btn-back-to-highway-world')!.addEventListener('click', () => switchWorld('highway'))

archCategoryFilter.addEventListener('change', () => {
  populateIslandSelect(archCategoryFilter.value)
  archCategoryFilter.blur()
})

archIslandSelect.addEventListener('change', () => {
  if (!archIslandSelect.value) return
  archipelago.sailToProjectIsland(archIslandSelect.value)
  archIslandSelect.value = ''
  archIslandSelect.blur()
})

document.getElementById('btn-arch-directory')!.addEventListener('click', () => openDrawer({ kind: 'projects-all' }))
document.getElementById('btn-arch-dock')!.addEventListener('click', () => archipelago.dockNearestIsland())
document.getElementById('btn-cv')!.addEventListener('click', () => openDrawer({ kind: 'about' }, HIGHWAY_STOPS[0]))
document.getElementById('btn-manifest')!.addEventListener('click', () => {
  if (activeWorld === 'highway') switchWorld('archipelago')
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
document.getElementById('btn-pause-arch')!.addEventListener('click', () => switchWorld('archipelago'))

// Crash modal buttons
document.getElementById('btn-retry-run')!.addEventListener('click', () => {
  hideCrashModal()
  highwayGame.retryRun()
})
document.getElementById('btn-crash-arch')!.addEventListener('click', () => switchWorld('archipelago'))

btnHorn.addEventListener('click', () => {
  if (activeWorld === 'highway') highwayGame.honkHorn()
  else archipelago.honkFoghorn()
})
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

drawerSheet.addEventListener('click', (e) => {
  const target = e.target as HTMLElement
  if (target.closest('[data-drawer-back]')) {
    goBackDrawerSection()
    return
  }
  if (target.closest('[data-close-drawer]')) {
    closeDrawer()
    return
  }
  if (target.closest('[data-enter-port]')) {
    switchWorld('archipelago')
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
    drawerSheet.classList.remove('is-open')
    drawerBackdrop.classList.remove('is-open')
    if (stop?.opensWorld === 'port') switchWorld('archipelago')
    else if (stop) highwayGame.fastForwardToStop(stop.id)
    return
  }
  const deliverSlug = target.closest<HTMLElement>('[data-deliver-project]')?.dataset.deliverProject
  if (deliverSlug) {
    drawerHistory.length = 0
    currentDrawerView = null
    drawerSheet.classList.remove('is-open')
    drawerBackdrop.classList.remove('is-open')
    if (activeWorld !== 'archipelago') switchWorld('archipelago', deliverSlug)
    else archipelago.sailToProjectIsland(deliverSlug)
  }
})

window.addEventListener('keydown', (e) => {
  sharedAudio.unlock()
  if (e.code === 'Escape') {
    if (drawerSheet.classList.contains('is-open')) {
      closeDrawer()
    } else if (activeWorld === 'highway' && !isCrashed) {
      toggleHighwayPause()
    }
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

// Mobile touch controls (World 2 Archipelago)
let aSteer = 0
let aThrottle = 0
let aBoost = false
const syncArchTouch = () => archipelago?.setTouchInput(aSteer, aThrottle, aBoost)
bindHold('atouch-left', () => { aSteer = -1; syncArchTouch() }, () => { aSteer = 0; syncArchTouch() })
bindHold('atouch-right', () => { aSteer = 1; syncArchTouch() }, () => { aSteer = 0; syncArchTouch() })
bindHold('atouch-fwd', () => { aThrottle = 1; syncArchTouch() }, () => { aThrottle = 0; syncArchTouch() })
bindHold('atouch-boost', () => { aThrottle = 1; aBoost = true; syncArchTouch() }, () => { aThrottle = 0; aBoost = false; syncArchTouch() })

void bootstrapApp()
