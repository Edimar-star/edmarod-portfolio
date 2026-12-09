import './styles/main.css'
import { PROFILE } from './data/profile'
import { PROJECTS, type Project } from './data/projects'
import { AssetLibrary } from './highway/AssetLibrary'
import { AudioFX } from './highway/AudioFX'
import { TIME_ORDER, TIME_PRESETS, type TimeOfDay } from './highway/environment'
import { HighwayGame, type CrashSummary, type HighwayHudSnapshot } from './highway/HighwayGame'
import { HIGHWAY_STOPS, type HighwayStop } from './highway/stops'
import { ProjectsPortWorld, type PortHudSnapshot } from './port/ProjectsPortWorld'
import { fetchEcosystemTelemetry, type EcosystemTelemetry } from './services/status'
import { renderDrawer, type DrawerFooterOpts, type DrawerView } from './ui/renderers'

type ActiveWorld = 'highway' | 'port'

const app = document.getElementById('app')!

app.innerHTML = `
  <div class="stage-wrap">
    <div id="highway-mount" class="canvas-mount"></div>
    <div id="port-mount" class="canvas-mount is-hidden-world"></div>

    <div id="loader" class="loader-screen">
      <div class="loader-kicker">EDMAROD FREIGHT CORRIDOR · BARRANQUILLA → CLOUD</div>
      <h1 class="loader-title">Golden-Hour Highway &amp; Cargo Port</h1>
      <p class="loader-sub">
        Loading CC0 3D models, painted semi-truck, dynamic sky, Web Audio engine &amp; animated cargo courier.
      </p>
      <div class="loader-bar-track">
        <div id="loader-fill" class="loader-bar-fill"></div>
      </div>
      <div id="loader-pct" class="loader-pct">0%</div>
    </div>

    <div id="world-fade" class="world-fade"></div>
    <div id="toast-stack" class="toast-stack"></div>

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
          <button type="button" id="btn-crash-port" class="hud-btn">Enter Projects Port 📦</button>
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

        <!-- WORLD 2: Scalable Cargo Port Projects Bar -->
        <nav class="hud-panel route-bar is-hidden-ui" id="port-route-bar" aria-label="Projects Cargo Port">
          <button type="button" class="route-pill is-port-back" id="btn-back-to-highway-world">← Drive Highway</button>
          <select id="port-project-select" class="port-select" aria-label="Jump to project pier">
            <option value="">Deliver to Project Pier (${PROJECTS.length})…</option>
            ${PROJECTS.map((p) => `<option value="${p.slug}">${p.index} · ${p.name} (${p.phase})</option>`).join('')}
          </select>
          <button type="button" class="route-pill" id="btn-port-directory">All Projects Grid</button>
        </nav>

        <!-- Right Controls: Score + Horn + Lights + Sky + Auto-Pilot + Music/Track + SFX -->
        <div class="hud-panel hud-right-tools" id="shared-tools">
          <div class="score-block" id="highway-score-block">
            <span class="score-label">SCORE</span>
            <span class="score-val"><span id="hud-score">0</span><span id="hud-combo" class="combo-tag" style="display:none;">×2</span></span>
          </div>
          <div class="score-block is-hidden-ui" id="port-score-block">
            <span class="score-label">DELIVERED</span>
            <span class="score-val" id="port-delivered-val">0/${PROJECTS.length}</span>
          </div>
          <button type="button" class="hud-btn" id="btn-horn" title="Blast Air Horn (H) — cars ahead yield lane!">📯</button>
          <button type="button" class="hud-btn is-active" id="btn-lights" title="Toggle Truck Headlights (L)">💡</button>
          <button type="button" class="hud-btn" id="btn-time" title="Cycle Sunset / Night / Sunrise / Day (T)">🌇</button>
          <button type="button" class="hud-btn" id="btn-autopilot" title="Toggle Auto-Pilot (P)">AUTO</button>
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

      <!-- WORLD 2 Bottom HUD -->
      <div class="hud-bottom is-hidden-ui" id="port-bottom">
        <div class="hud-panel dash-card">
          <div class="next-stop-box">
            <span id="port-carry-kicker" class="next-stop-kicker">📦 CARRYING PROJECT PACKAGE</span>
            <span id="port-carry-name" class="next-stop-name">Walk onto any glowing Pier Pad to deliver &amp; inspect</span>
          </div>
        </div>

        <div id="port-prompt" class="dock-prompt">
          <div class="dock-prompt-copy">
            <strong id="port-prompt-title">PIER 01 · WEGOTYOU</strong>
            <span>Press [E] or click to deliver package &amp; inspect system</span>
          </div>
          <button type="button" id="btn-port-deliver" class="dock-cta">Deliver Package [E]</button>
        </div>

        <div class="hud-panel key-hints">
          <span><span class="key-cap">W</span><span class="key-cap">A</span><span class="key-cap">S</span><span class="key-cap">D</span> Walk</span>
          <span><span class="key-cap">SHIFT</span> Sprint</span>
          <span><span class="key-cap">T</span> Sky</span>
          <span><span class="key-cap">E</span> Deliver</span>
        </div>

        <div class="touch-controls">
          <button type="button" class="touch-btn" id="ptouch-left" aria-label="Left">◀</button>
          <button type="button" class="touch-btn" id="ptouch-up" aria-label="Forward">▲</button>
          <button type="button" class="touch-btn" id="ptouch-down" aria-label="Back">▼</button>
          <button type="button" class="touch-btn" id="ptouch-right" aria-label="Right">▶</button>
        </div>
      </div>
    </div>

    <div id="drawer-backdrop" class="drawer-backdrop"></div>
    <aside id="drawer-sheet" class="drawer-sheet" aria-hidden="true"></aside>
  </div>
`

// DOM references
const highwayMount = document.getElementById('highway-mount')!
const portMount = document.getElementById('port-mount')!
const loader = document.getElementById('loader')!
const loaderFill = document.getElementById('loader-fill')!
const loaderPct = document.getElementById('loader-pct')!
const worldFade = document.getElementById('world-fade')!
const toastStack = document.getElementById('toast-stack')!
const crashModal = document.getElementById('crash-modal')!
const crashScore = document.getElementById('crash-score')!
const crashCombo = document.getElementById('crash-combo')!
const crashDepots = document.getElementById('crash-depots')!
const statusDot = document.getElementById('status-dot')!
const statusText = document.getElementById('status-text')!

const highwayRouteBar = document.getElementById('highway-route-bar')!
const highwayScoreBlock = document.getElementById('highway-score-block')!
const portScoreBlock = document.getElementById('port-score-block')!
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
const btnHorn = document.getElementById('btn-horn')!
const btnLights = document.getElementById('btn-lights')!
const btnTime = document.getElementById('btn-time')!
const btnAutopilot = document.getElementById('btn-autopilot')!
const btnMusic = document.getElementById('btn-music')!
const btnNextTrack = document.getElementById('btn-next-track')!
const btnMute = document.getElementById('btn-mute')!

const portRouteBar = document.getElementById('port-route-bar')!
const portBottom = document.getElementById('port-bottom')!
const portSelect = document.getElementById('port-project-select') as HTMLSelectElement
const portDeliveredVal = document.getElementById('port-delivered-val')!
const portCarryKicker = document.getElementById('port-carry-kicker')!
const portCarryName = document.getElementById('port-carry-name')!
const portPrompt = document.getElementById('port-prompt')!
const portPromptTitle = document.getElementById('port-prompt-title')!

const drawerBackdrop = document.getElementById('drawer-backdrop')!
const drawerSheet = document.getElementById('drawer-sheet')!

const sharedAudio = new AudioFX()
let telemetry: EcosystemTelemetry | null = null
let activeWorld: ActiveWorld = 'highway'
let timeIndex = 0
let highwayGame!: HighwayGame
let portWorld!: ProjectsPortWorld
let isCrashed = false

// Drawer navigation history stack so internal section buttons always have a working Back button!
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
  portWorld?.setTimeOfDay(tod)
  btnTime.textContent = preset.icon
  showToast(`${preset.icon} SKY MODE: ${preset.label.toUpperCase()}`, 'gold')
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
  crashDepots.textContent = `${summary.deliveredCount}/${HIGHWAY_STOPS.length}`
  crashModal.classList.add('is-open')
  crashModal.setAttribute('aria-hidden', 'false')
}

function switchWorld(target: ActiveWorld, deliverSlugAfter?: string): void {
  if (activeWorld === target && !deliverSlugAfter) return
  hideCrashModal()
  drawerHistory.length = 0
  currentDrawerView = null
  drawerSheet.classList.remove('is-open')
  drawerBackdrop.classList.remove('is-open')

  worldFade.classList.add('is-active')
  window.setTimeout(() => {
    activeWorld = target
    const isPort = target === 'port'

    highwayMount.classList.toggle('is-hidden-world', isPort)
    portMount.classList.toggle('is-hidden-world', !isPort)

    highwayRouteBar.classList.toggle('is-hidden-ui', isPort)
    highwayScoreBlock.classList.toggle('is-hidden-ui', isPort)
    highwayBottom.classList.toggle('is-hidden-ui', isPort)
    btnHorn.classList.toggle('is-hidden-ui', isPort)
    btnLights.classList.toggle('is-hidden-ui', isPort)
    btnAutopilot.classList.toggle('is-hidden-ui', isPort)

    portRouteBar.classList.toggle('is-hidden-ui', !isPort)
    portScoreBlock.classList.toggle('is-hidden-ui', !isPort)
    portBottom.classList.toggle('is-hidden-ui', !isPort)

    highwayGame.setPaused(isPort)
    portWorld.setPaused(!isPort)
    portWorld.setDrawerOpen(false)

    if (!isPort) {
      highwayGame.resumeHighway()
      showToast('BACK ON HIGHWAY · DRIVE SAFE!', 'gold')
    } else if (deliverSlugAfter) {
      portWorld.walkToAndDeliverProject(deliverSlugAfter)
    } else {
      showToast('WELCOME TO EDMAROD CARGO PORT · DELIVER PACKAGES TO EVERY PROJECT!', 'emerald')
    }

    worldFade.classList.remove('is-active')
  }, 240)
}

function renderCurrentDrawer(): void {
  if (!currentDrawerView) return
  let footer: DrawerFooterOpts

  if (activeWorld === 'port') {
    portWorld.setDrawerOpen(true)
    const idx = currentDrawerProject ? PROJECTS.findIndex((p) => p.slug === currentDrawerProject!.slug) : -1
    const nextProj = idx >= 0 ? PROJECTS[(idx + 1) % PROJECTS.length] : PROJECTS[0]
    footer = {
      backLabel: '← Back to Cargo Port',
      canGoBackSection: drawerHistory.length > 0,
      nextProjectSlug: nextProj.slug,
      nextActionLabel: `Deliver Next: ${nextProj.shortName} 📦`,
    }
  } else {
    const idx = currentDrawerStop ? HIGHWAY_STOPS.findIndex((s) => s.id === currentDrawerStop!.id) : -1
    const nextStop = idx >= 0 ? HIGHWAY_STOPS[(idx + 1) % HIGHWAY_STOPS.length] : HIGHWAY_STOPS[0]
    footer = {
      backLabel: '← Reload & Highway',
      canGoBackSection: drawerHistory.length > 0,
      nextStopId: nextStop.id,
      nextActionLabel: nextStop.opensWorld ? 'Projects Port 📦 →' : `Next: ${nextStop.shortLabel} →`,
    }
  }

  drawerSheet.innerHTML = renderDrawer(currentDrawerView, telemetry, footer)
  drawerSheet.classList.add('is-open')
  drawerSheet.setAttribute('aria-hidden', 'false')
  drawerBackdrop.classList.add('is-open')
}

function openDrawer(view: DrawerView, stop?: HighwayStop, project?: Project, pushHistory = false): void {
  hideCrashModal()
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

  if (activeWorld === 'port') {
    portWorld.setDrawerOpen(false)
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
        switchWorld('port')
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

  portWorld = new ProjectsPortWorld(portMount, assets, sharedAudio, {
    onEventToast: (text, tone) => showToast(text, tone),
    onProjectDelivered: (project) => {
      openDrawer({ kind: 'project', slug: project.slug }, undefined, project)
    },
    onHudUpdate: (hud: PortHudSnapshot) => {
      portDeliveredVal.textContent = `${hud.deliveredCount}/${hud.totalProjects}`
      if (hud.carryingPackage) {
        portCarryKicker.textContent = '📦 CARRYING PROJECT PACKAGE'
        portCarryName.textContent = 'Walk onto any glowing Pier Pad (or select a pier above) to deliver'
      } else {
        portCarryKicker.textContent = '🚛 RETURN TO DISPATCH TRUCK'
        portCarryName.textContent = 'Walk to your parked semi-truck to pick up another cargo crate'
      }

      if (hud.nearestProject) {
        portPrompt.classList.add('is-visible')
        portPromptTitle.textContent = `PIER ${hud.nearestProject.index} · ${hud.nearestProject.name.toUpperCase()}`
      } else {
        portPrompt.classList.remove('is-visible')
      }
    },
  })

  loader.classList.add('is-hidden')
  showToast('READY! [H] HORN · [L] LIGHTS · [T] SKY · [⏭] CHANGE MUSIC', 'gold')

  void fetchEcosystemTelemetry().then((data) => {
    if (!data) return
    telemetry = data
    highwayGame.applyTelemetry(data)
    portWorld.applyTelemetry(data)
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
  if (drawerSheet.classList.contains('is-open')) {
    drawerSheet.classList.remove('is-open')
    drawerBackdrop.classList.remove('is-open')
  }
  if (stop.opensWorld === 'port') {
    switchWorld('port')
    return
  }
  highwayGame.fastForwardToStop(stop.id)
})

document.getElementById('btn-back-to-highway-world')!.addEventListener('click', () => switchWorld('highway'))

portSelect.addEventListener('change', () => {
  if (!portSelect.value) return
  portWorld.walkToAndDeliverProject(portSelect.value)
  portSelect.value = ''
  portSelect.blur()
})

document.getElementById('btn-port-directory')!.addEventListener('click', () => openDrawer({ kind: 'projects-all' }))
document.getElementById('btn-port-deliver')!.addEventListener('click', () => portWorld.interactNearest())
document.getElementById('btn-cv')!.addEventListener('click', () => openDrawer({ kind: 'about' }, HIGHWAY_STOPS[0]))
document.getElementById('btn-manifest')!.addEventListener('click', () => {
  if (activeWorld === 'highway') switchWorld('port')
  else openDrawer({ kind: 'projects-all' })
})
document.getElementById('btn-retry-run')!.addEventListener('click', () => {
  hideCrashModal()
  highwayGame.retryRun()
})
document.getElementById('btn-crash-port')!.addEventListener('click', () => switchWorld('port'))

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
    switchWorld('port')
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
    if (stop?.opensWorld === 'port') switchWorld('port')
    else if (stop) highwayGame.fastForwardToStop(stop.id)
    return
  }
  const deliverSlug = target.closest<HTMLElement>('[data-deliver-project]')?.dataset.deliverProject
  if (deliverSlug) {
    drawerHistory.length = 0
    currentDrawerView = null
    drawerSheet.classList.remove('is-open')
    drawerBackdrop.classList.remove('is-open')
    if (activeWorld !== 'port') switchWorld('port', deliverSlug)
    else portWorld.walkToAndDeliverProject(deliverSlug)
  }
})

window.addEventListener('keydown', (e) => {
  sharedAudio.unlock()
  if (e.code === 'Escape' && drawerSheet.classList.contains('is-open')) {
    closeDrawer()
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

// Mobile touch controls (World 2)
let pmx = 0
let pmz = 0
const syncPortTouch = () => portWorld?.setTouchMove(pmx, pmz)
bindHold('ptouch-left', () => { pmx = -1; syncPortTouch() }, () => { pmx = 0; syncPortTouch() })
bindHold('ptouch-right', () => { pmx = 1; syncPortTouch() }, () => { pmx = 0; syncPortTouch() })
bindHold('ptouch-up', () => { pmz = -1; syncPortTouch() }, () => { pmz = 0; syncPortTouch() })
bindHold('ptouch-down', () => { pmz = 1; syncPortTouch() }, () => { pmz = 0; syncPortTouch() })

void bootstrapApp()
