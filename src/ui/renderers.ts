import { PROFILE } from '../data/profile'
import { PROJECT_BY_SLUG, PROJECTS, type Project } from '../data/projects'
import {
  statusColorHex,
  statusLabel,
  type EcosystemTelemetry,
} from '../services/status'

function esc(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export type DrawerDisplayMode = 'conveyor' | 'full'

export type DrawerView =
  | { kind: 'about' }
  | { kind: 'experience' }
  | { kind: 'skills' }
  | { kind: 'projects-all' }
  | { kind: 'project'; slug: string }

export interface DrawerFooterOpts {
  backLabel: string
  canGoBackSection?: boolean
  nextActionLabel?: string
  nextStopId?: string
  nextProjectSlug?: string
}

export interface DrawerRenderOptions {
  mode: DrawerDisplayMode
  packageIndex: number
}

export interface DrawerRenderResult {
  html: string
  packageCount: number
  activeIndex: number
  activeAccent: string
}

interface CargoPackage {
  code: string
  shortLabel: string
  accent: string
  bodyHtml: string
}

function renderModeSwitch(mode: DrawerDisplayMode): string {
  return `
    <div class="mode-switch" role="group" aria-label="View mode">
      <button type="button" class="mode-btn ${mode === 'conveyor' ? 'is-active' : ''}" data-set-drawer-mode="conveyor">📦 Machine</button>
      <button type="button" class="mode-btn ${mode === 'full' ? 'is-active' : ''}" data-set-drawer-mode="full">📄 Full Sheet</button>
    </div>
  `
}

function renderHeaderActions(showPeek = true): string {
  return `
    <div class="drawer-head-btns">
      ${
        showPeek
          ? `<button type="button" class="drawer-peek" data-toggle-peek title="Hide panel to watch full-screen 3D unloading" aria-label="Peek 3D scene">👁️</button>`
          : ''
      }
      <button type="button" class="drawer-close" data-close-drawer aria-label="Close">✕</button>
    </div>
  `
}

function renderConveyorStage(packages: CargoPackage[], rawIndex: number): { html: string; activeIndex: number; activeAccent: string } {
  const count = packages.length
  const activeIndex = ((rawIndex % count) + count) % count
  const active = packages[activeIndex]

  const cratesHtml = packages
    .map((pkg, idx) => {
      const stateClass = idx === activeIndex ? 'is-active' : idx < activeIndex ? 'is-visited' : ''
      return `
        <button
          type="button"
          class="pkg-crate ${stateClass}"
          data-pkg-idx="${idx}"
          style="--pkg-accent:${esc(pkg.accent)};"
          title="Dispense ${esc(pkg.code)}: ${esc(pkg.shortLabel)}"
        >
          <span class="pkg-crate-stripe"></span>
          <span class="pkg-crate-code">${esc(pkg.code)}</span>
          <span class="pkg-crate-label">${esc(pkg.shortLabel)}</span>
        </button>
      `
    })
    .join('')

  const html = `
    <div class="conveyor-machine" style="--pkg-accent:${esc(active.accent)};">
      <div class="conveyor-top">
        <span class="conveyor-title">📦 PACKAGE UNPACKER · ${esc(active.code)} / 0${count}</span>
        <span class="conveyor-badge">● LASER SCANNED</span>
      </div>
      <div class="conveyor-belt">
        <div class="conveyor-rollers" aria-hidden="true"></div>
        <div class="conveyor-crates">${cratesHtml}</div>
      </div>
      <div class="conveyor-nav">
        <button type="button" class="btn btn-paper conveyor-nav-btn" data-pkg-step="-1">◀ Prev</button>
        <span class="conveyor-hint">${activeIndex + 1} / ${count} · ◀ ▶</span>
        <button type="button" class="btn btn-coral conveyor-nav-btn" data-pkg-step="1">Next ▶</button>
      </div>
    </div>

    <div class="parcel-stage" style="--pkg-accent:${esc(active.accent)};">
      <div class="parcel-ribbon">
        <span>${esc(active.code)} · ${esc(active.shortLabel.toUpperCase())}</span>
        <span>UNPACKED FROM CONTAINER</span>
      </div>
      ${active.bodyHtml}
    </div>
  `

  return { html, activeIndex, activeAccent: active.accent }
}

export function renderDrawer(
  view: DrawerView,
  telemetry: EcosystemTelemetry | null,
  footer: DrawerFooterOpts,
  options: DrawerRenderOptions = { mode: 'conveyor', packageIndex: 0 },
): DrawerRenderResult {
  let content = ''
  let packageCount = 0
  let activeIndex = 0
  let activeAccent = '#f59e0b'

  switch (view.kind) {
    case 'about': {
      const res = renderAboutDrawer(options)
      content = res.html
      packageCount = res.packageCount
      activeIndex = res.activeIndex
      activeAccent = res.activeAccent
      break
    }
    case 'experience': {
      const res = renderExperienceDrawer(options)
      content = res.html
      packageCount = res.packageCount
      activeIndex = res.activeIndex
      activeAccent = res.activeAccent
      break
    }
    case 'skills': {
      const res = renderSkillsDrawer(options)
      content = res.html
      packageCount = res.packageCount
      activeIndex = res.activeIndex
      activeAccent = res.activeAccent
      break
    }
    case 'projects-all': {
      content = renderAllProjectsDrawer(telemetry)
      break
    }
    case 'project': {
      const p = PROJECT_BY_SLUG[view.slug] ?? PROJECTS[0]
      const res = renderSingleProjectDrawer(p, telemetry, options)
      content = res.html
      packageCount = res.packageCount
      activeIndex = res.activeIndex
      activeAccent = res.activeAccent
      break
    }
  }

  let nextBtn = ''
  if (footer.nextStopId && footer.nextActionLabel) {
    nextBtn = `<button type="button" class="btn btn-coral" data-jump-stop="${esc(footer.nextStopId)}">${esc(footer.nextActionLabel)}</button>`
  } else if (footer.nextProjectSlug && footer.nextActionLabel) {
    nextBtn = `<button type="button" class="btn btn-coral" data-deliver-project="${esc(footer.nextProjectSlug)}">${esc(footer.nextActionLabel)}</button>`
  }

  // Place ← Back cleanly inside the drawer content body (never crowding the footer!)
  if (footer.canGoBackSection) {
    const inlineBack = `<button type="button" class="drawer-back-inline" data-drawer-back>← Back to previous section</button>`
    content = content.replace('<div class="drawer-body">', `<div class="drawer-body">${inlineBack}`)
  }

  const html = `
    ${content}
    <div class="drawer-foot">
      <button type="button" class="btn btn-ink" data-close-drawer>${esc(footer.backLabel)}</button>
      ${nextBtn}
    </div>
  `

  return { html, packageCount, activeIndex, activeAccent }
}

function renderAboutDrawer(options: DrawerRenderOptions): DrawerRenderResult {
  const ed = PROFILE.education

  const profileCard = `
    <div class="editorial-card">
      <h3>${esc(PROFILE.headline)}</h3>
      <p style="margin:8px 0 0;font-size:14px;line-height:1.6;color:var(--ink-soft);">
        ${esc(PROFILE.summary)}
      </p>
      <div class="btn-row" style="margin-top:14px;">
        <a class="btn btn-coral" href="mailto:${esc(PROFILE.email)}">Email Me ✉</a>
        <button type="button" class="btn btn-ink" data-print-cv>📄 Print ATS CV</button>
        <a class="btn btn-paper" href="${esc(PROFILE.linkedin)}" target="_blank" rel="noopener noreferrer">LinkedIn ↗</a>
        <a class="btn btn-paper" href="${esc(PROFILE.github)}" target="_blank" rel="noopener noreferrer">GitHub ↗</a>
        <a class="btn btn-paper" href="${esc(PROFILE.docsUrl)}" target="_blank" rel="noopener noreferrer">Docs &amp; Build Log</a>
      </div>
    </div>
  `

  const educationCard = `
    <div class="editorial-card">
      <div class="kicker">EDUCATION &amp; HONORS</div>
      <h3>${esc(ed.institution)}</h3>
      <div class="meta-line">${esc(ed.degree)} · ${esc(ed.period)} · ${esc(ed.location)}</div>
      <div class="chip-row">
        <span class="chip" style="background:#fef3c7;border-color:#f59e0b;color:#92400e;">★ ${esc(ed.honors)}</span>
      </div>
    </div>
  `

  const certsCard = `
    <div class="editorial-card">
      <div class="kicker">CERTIFICATIONS</div>
      <ul class="bullet-list">
        ${PROFILE.certifications
          .map((c) => `<li><strong>${esc(c.title)}</strong> — ${esc(c.issuer)} (${esc(c.year)})</li>`)
          .join('')}
      </ul>
    </div>
  `

  const navActions = `
    <div class="btn-row">
      <button type="button" class="btn btn-ink" data-open-drawer="experience">Experience Timeline →</button>
      <button type="button" class="btn btn-coral" data-enter-port>Operate Giant Crane Yard 🏗️</button>
    </div>
  `

  const packages: CargoPackage[] = [
    {
      code: 'PKG 01',
      shortLabel: 'Profile',
      accent: '#f59e0b',
      bodyHtml: `${profileCard}${navActions}`,
    },
    {
      code: 'PKG 02',
      shortLabel: 'Education',
      accent: '#ea580c',
      bodyHtml: `${educationCard}${navActions}`,
    },
    {
      code: 'PKG 03',
      shortLabel: 'Certs',
      accent: '#10b981',
      bodyHtml: `${certsCard}${navActions}`,
    },
  ]

  const headHtml = `
    <div class="drawer-head">
      <div class="drawer-head-top">
        <div class="kicker">EXIT 01 · HQ · ABOUT ME</div>
        ${renderHeaderActions(true)}
      </div>
      <h2>${esc(PROFILE.fullName)}</h2>
      <div class="meta-line">${esc(PROFILE.location)} · ${esc(PROFILE.languages.join(' · '))}</div>
      ${renderModeSwitch(options.mode)}
    </div>
  `

  if (options.mode === 'conveyor') {
    const stage = renderConveyorStage(packages, options.packageIndex)
    return {
      html: `${headHtml}<div class="drawer-body">${stage.html}</div>`,
      packageCount: packages.length,
      activeIndex: stage.activeIndex,
      activeAccent: stage.activeAccent,
    }
  }

  return {
    html: `${headHtml}<div class="drawer-body">${profileCard}${educationCard}${certsCard}${navActions}</div>`,
    packageCount: packages.length,
    activeIndex: 0,
    activeAccent: '#f59e0b',
  }
}

function renderExperienceDrawer(options: DrawerRenderOptions): DrawerRenderResult {
  const shortCompany = (name: string): string => {
    if (name.startsWith('Independent')) return 'Independent'
    return name
  }

  const jobCards = PROFILE.experience.map(
    (job) => `
      <article class="editorial-card">
        <div class="timeline-item" style="border-left-color:${esc(job.accent)};">
          <div class="meta-line" style="margin-bottom:2px;color:${esc(job.accent)};font-weight:700;">
            ${esc(job.period)} · ${esc(job.location)}
          </div>
          <h3>${esc(job.company)} — ${esc(job.role)}</h3>
          <ul class="bullet-list" style="margin-top:8px;">
            ${job.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}
          </ul>
          <div class="chip-row">
            ${job.stack.map((s) => `<span class="chip">${esc(s)}</span>`).join('')}
          </div>
        </div>
      </article>
    `,
  )

  const footerActions = `
    <div class="btn-row">
      <button type="button" class="btn btn-coral" data-open-drawer="skills">Technical Skills &amp; Education →</button>
      <a class="btn btn-paper" href="${esc(PROFILE.linkedin)}" target="_blank" rel="noopener noreferrer">Full LinkedIn Profile ↗</a>
    </div>
  `

  const packages: CargoPackage[] = PROFILE.experience.map((job, idx) => ({
    code: `PKG 0${idx + 1}`,
    shortLabel: shortCompany(job.company),
    accent: job.accent,
    bodyHtml: `${jobCards[idx]}${footerActions}`,
  }))

  const headHtml = `
    <div class="drawer-head">
      <div class="drawer-head-top">
        <div class="kicker">EXIT 02 · CAREER TIMELINE</div>
        ${renderHeaderActions(true)}
      </div>
      <h2>Professional Experience</h2>
      <div class="meta-line">Enterprise ERP · Fintech Integrations · Cloud Data/ML · Web Marketplaces</div>
      ${renderModeSwitch(options.mode)}
    </div>
  `

  if (options.mode === 'conveyor') {
    const stage = renderConveyorStage(packages, options.packageIndex)
    return {
      html: `${headHtml}<div class="drawer-body">${stage.html}</div>`,
      packageCount: packages.length,
      activeIndex: stage.activeIndex,
      activeAccent: stage.activeAccent,
    }
  }

  return {
    html: `${headHtml}<div class="drawer-body">${jobCards.join('')}${footerActions}</div>`,
    packageCount: packages.length,
    activeIndex: 0,
    activeAccent: '#ef5b3c',
  }
}

function renderSkillsDrawer(options: DrawerRenderOptions): DrawerRenderResult {
  const ed = PROFILE.education

  const renderGroupCard = (idx: number): string => {
    const group = PROFILE.skills[idx]
    if (!group) return ''
    return `
      <div class="editorial-card">
        <div class="kicker" style="color:${esc(group.accent)};">${esc(group.category)}</div>
        <div class="chip-row" style="margin-top:4px;">
          ${group.items.map((item) => `<span class="chip">${esc(item)}</span>`).join('')}
        </div>
      </div>
    `
  }

  const uniCard = `
    <div class="editorial-card">
      <div class="kicker">UNIVERSITY &amp; CERTIFICATIONS</div>
      <h3>${esc(ed.degree)} — ${esc(ed.institution)}</h3>
      <div class="meta-line">${esc(ed.period)} · ${esc(ed.honors)}</div>
      <ul class="bullet-list">
        ${PROFILE.certifications
          .map((c) => `<li><strong>${esc(c.title)}</strong> (${esc(c.issuer)}, ${esc(c.year)})</li>`)
          .join('')}
      </ul>
    </div>
  `

  const packages: CargoPackage[] = [
    {
      code: 'PKG 01',
      shortLabel: 'Code & Web',
      accent: '#ef5b3c',
      bodyHtml: `${renderGroupCard(0)}${renderGroupCard(1)}`,
    },
    {
      code: 'PKG 02',
      shortLabel: 'Cloud & Ops',
      accent: '#0ea5e9',
      bodyHtml: renderGroupCard(2),
    },
    {
      code: 'PKG 03',
      shortLabel: 'Data & DBs',
      accent: '#f59e0b',
      bodyHtml: `${renderGroupCard(3)}${renderGroupCard(4)}`,
    },
    {
      code: 'PKG 04',
      shortLabel: 'Credentials',
      accent: '#10b981',
      bodyHtml: uniCard,
    },
  ]

  const headHtml = `
    <div class="drawer-head">
      <div class="drawer-head-top">
        <div class="kicker">EXIT 03 · TECHNICAL STACK &amp; CREDENTIALS</div>
        ${renderHeaderActions(true)}
      </div>
      <h2>Skills, Cloud &amp; Education</h2>
      <div class="meta-line">${esc(ed.institution)} · ${esc(PROFILE.languages.join(' · '))}</div>
      ${renderModeSwitch(options.mode)}
    </div>
  `

  if (options.mode === 'conveyor') {
    const stage = renderConveyorStage(packages, options.packageIndex)
    return {
      html: `${headHtml}<div class="drawer-body">${stage.html}</div>`,
      packageCount: packages.length,
      activeIndex: stage.activeIndex,
      activeAccent: stage.activeAccent,
    }
  }

  return {
    html: `${headHtml}<div class="drawer-body">${PROFILE.skills.map((_, i) => renderGroupCard(i)).join('')}${uniCard}</div>`,
    packageCount: packages.length,
    activeIndex: 0,
    activeAccent: '#0ea5e9',
  }
}

function renderAllProjectsDrawer(telemetry: EcosystemTelemetry | null): string {
  return `
    <div class="drawer-head">
      <div class="drawer-head-top">
        <div class="kicker">CONTAINER TERMINAL · ${PROJECTS.length} LIVE PROJECT BAYS</div>
        ${renderHeaderActions(false)}
      </div>
      <h2>Projects Directory on edmarod.com</h2>
      <div class="meta-line">Auto-Crane grabs &amp; unpacks any project container, or launch the live app directly</div>
    </div>
    <div class="drawer-body">
      ${PROJECTS.map((p) => {
        const svc = telemetry?.services[p.statusId]
        const color = statusColorHex(svc?.status ?? 'operational')
        const ms = svc?.latencyMs != null ? `${svc.latencyMs} ms` : p.phase
        return `
        <article class="editorial-card" style="border-top:3px solid ${esc(p.accentHex)};">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <span class="kicker" style="color:${esc(p.accentHex)};margin:0;">BAY ${esc(p.index)}</span>
            <span class="meta-line" style="margin:0;color:${color};font-weight:700;">● ${esc(ms)}</span>
          </div>
          <h3 style="margin-top:4px;">${esc(p.name)}</h3>
          <p style="margin:0 0 10px;font-size:13.5px;color:var(--ink-soft);line-height:1.5;">${esc(p.tagline)}</p>
          <div class="chip-row" style="margin-bottom:12px;">
            ${p.stack.slice(0, 6).map((s) => `<span class="chip">${esc(s)}</span>`).join('')}
          </div>
          <div class="btn-row">
            <a class="btn btn-coral" href="${esc(p.liveUrl)}" target="_blank" rel="noopener noreferrer">Launch Live ↗</a>
            <button type="button" class="btn btn-ink" data-deliver-project="${esc(p.slug)}">Auto-Crane &amp; Scan 🏗️</button>
            <a class="btn btn-paper" href="${esc(p.repoUrl)}" target="_blank" rel="noopener noreferrer">GitHub</a>
          </div>
        </article>
      `
      }).join('')}
    </div>
  `
}

function renderSingleProjectDrawer(
  project: Project,
  telemetry: EcosystemTelemetry | null,
  options: DrawerRenderOptions,
): DrawerRenderResult {
  const svc = telemetry?.services[project.statusId]
  const st = svc?.status ?? 'operational'
  const color = statusColorHex(st)
  const label = statusLabel(st)
  const latency = svc?.latencyMs != null ? `${svc.latencyMs} ms` : 'Live'
  const uptime = svc?.uptime24h != null ? `${svc.uptime24h}% (24h)` : 'Zero-SPOF'

  const metricsHtml = `
    <div class="metric-grid">
      ${project.metrics
        .map(
          (m) => `
        <div class="metric-box">
          <span>${esc(m.label)}</span>
          <strong>${esc(m.value)}</strong>
        </div>`,
        )
        .join('')}
    </div>
  `

  const overviewCard = `
    <div class="editorial-card">
      <div class="kicker" style="color:${esc(project.accentHex)};">MISSION OVERVIEW</div>
      <p style="margin:0;font-size:14px;line-height:1.6;color:var(--ink-soft);">${esc(project.tagline)}</p>
    </div>
  `

  const secondaryCard =
    project.secondaryLinks && project.secondaryLinks.length > 0
      ? `
      <div class="editorial-card">
        <div class="kicker">LIVE ENDPOINTS</div>
        <div class="btn-row">
          ${project.secondaryLinks
            .map(
              (l) =>
                `<a class="btn btn-paper" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)} ↗</a>`,
            )
            .join('')}
        </div>
      </div>`
      : ''

  const problemCard = `
    <div class="editorial-card">
      <div class="kicker">PROBLEM &amp; SOLUTION</div>
      <p style="margin:0 0 8px;font-size:13.5px;line-height:1.55;color:var(--ink-soft);"><strong>Challenge:</strong> ${esc(project.problem)}</p>
      <p style="margin:0;font-size:13.5px;line-height:1.55;color:var(--ink-soft);"><strong>Solution:</strong> ${esc(project.solution)}</p>
    </div>
  `

  const highlightsCard = `
    <div class="editorial-card">
      <div class="kicker">HIGHLIGHTS &amp; ENGINEERING</div>
      <ul class="bullet-list">
        ${project.features.map((f) => `<li>${esc(f)}</li>`).join('')}
      </ul>
      ${
        project.challenges.length > 0
          ? `<div class="kicker" style="margin-top:12px;">KEY TECHNICAL CHALLENGES SOLVED</div>
             <ul class="bullet-list">
               ${project.challenges.map((c) => `<li>${esc(c)}</li>`).join('')}
             </ul>`
          : ''
      }
    </div>
  `

  const archCard = `
    <div class="editorial-card">
      <div class="kicker">ARCHITECTURE &amp; STACK</div>
      <div class="meta-line">${esc(project.architecture.join('  →  '))}</div>
      <div class="chip-row">
        ${project.stack.map((s) => `<span class="chip">${esc(s)}</span>`).join('')}
      </div>
    </div>
  `

  const launchActions = `
    <div class="btn-row">
      <a class="btn btn-coral" href="${esc(project.liveUrl)}" target="_blank" rel="noopener noreferrer">Launch Live App ↗</a>
      <a class="btn btn-ink" href="${esc(project.docsUrl)}" target="_blank" rel="noopener noreferrer">Read Build Log</a>
      <a class="btn btn-paper" href="${esc(project.repoUrl)}" target="_blank" rel="noopener noreferrer">GitHub Repo</a>
    </div>
  `

  const packages: CargoPackage[] = [
    {
      code: 'PKG 01',
      shortLabel: 'Live Status',
      accent: project.accentHex,
      bodyHtml: `${metricsHtml}${overviewCard}${secondaryCard}${launchActions}`,
    },
    {
      code: 'PKG 02',
      shortLabel: 'Problem',
      accent: '#f59e0b',
      bodyHtml: `${problemCard}${launchActions}`,
    },
    {
      code: 'PKG 03',
      shortLabel: 'Highlights',
      accent: '#10b981',
      bodyHtml: `${highlightsCard}${launchActions}`,
    },
    {
      code: 'PKG 04',
      shortLabel: 'Tech Stack',
      accent: '#0ea5e9',
      bodyHtml: `${archCard}${launchActions}`,
    },
  ]

  const headHtml = `
    <div class="drawer-head">
      <div class="drawer-head-top">
        <div class="kicker" style="color:${esc(project.accentHex)};">SCANNED CONTAINER · BAY ${esc(project.index)} · ${esc(project.phase)}</div>
        ${renderHeaderActions(true)}
      </div>
      <h2>${esc(project.name)}</h2>
      <div class="meta-line" style="color:${color};font-weight:700;">● ${esc(label)} · ${esc(latency)} · ${esc(uptime)}</div>
      ${renderModeSwitch(options.mode)}
    </div>
  `

  if (options.mode === 'conveyor') {
    const stage = renderConveyorStage(packages, options.packageIndex)
    return {
      html: `${headHtml}<div class="drawer-body">${stage.html}</div>`,
      packageCount: packages.length,
      activeIndex: stage.activeIndex,
      activeAccent: stage.activeAccent,
    }
  }

  return {
    html: `${headHtml}<div class="drawer-body">${metricsHtml}${secondaryCard}${problemCard}${highlightsCard}${archCard}${launchActions}</div>`,
    packageCount: packages.length,
    activeIndex: 0,
    activeAccent: project.accentHex,
  }
}
