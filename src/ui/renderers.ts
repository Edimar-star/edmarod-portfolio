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

export function renderDrawer(
  view: DrawerView,
  telemetry: EcosystemTelemetry | null,
  footer: DrawerFooterOpts,
): string {
  let content: string
  switch (view.kind) {
    case 'about':
      content = renderAboutDrawer()
      break
    case 'experience':
      content = renderExperienceDrawer()
      break
    case 'skills':
      content = renderSkillsDrawer()
      break
    case 'projects-all':
      content = renderAllProjectsDrawer(telemetry)
      break
    case 'project': {
      const p = PROJECT_BY_SLUG[view.slug] ?? PROJECTS[0]
      content = renderSingleProjectDrawer(p, telemetry)
      break
    }
  }

  let nextBtn = ''
  if (footer.nextStopId && footer.nextActionLabel) {
    nextBtn = `<button type="button" class="btn btn-coral" data-jump-stop="${esc(footer.nextStopId)}">${esc(footer.nextActionLabel)}</button>`
  } else if (footer.nextProjectSlug && footer.nextActionLabel) {
    nextBtn = `<button type="button" class="btn btn-coral" data-deliver-project="${esc(footer.nextProjectSlug)}">${esc(footer.nextActionLabel)}</button>`
  }

  const prevBtn = footer.canGoBackSection
    ? `<button type="button" class="btn btn-paper" data-drawer-back>← Back</button>`
    : ''

  return `
    ${content}
    <div class="drawer-foot">
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        ${prevBtn}
        <button type="button" class="btn btn-ink" data-close-drawer>${esc(footer.backLabel)}</button>
      </div>
      ${nextBtn}
    </div>
  `
}

function renderAboutDrawer(): string {
  const ed = PROFILE.education
  return `
    <div class="drawer-head">
      <div>
        <div class="kicker">EXIT 01 · HQ · ABOUT ME</div>
        <h2>${esc(PROFILE.fullName)}</h2>
        <div class="meta-line">${esc(PROFILE.location)} · ${esc(PROFILE.languages.join(' · '))}</div>
      </div>
      <button type="button" class="drawer-close" data-close-drawer aria-label="Close">✕</button>
    </div>
    <div class="drawer-body">
      <div class="editorial-card">
        <h3>${esc(PROFILE.headline)}</h3>
        <p style="margin:8px 0 0;font-size:14px;line-height:1.6;color:var(--ink-soft);">
          ${esc(PROFILE.summary)}
        </p>
        <div class="btn-row" style="margin-top:14px;">
          <a class="btn btn-coral" href="mailto:${esc(PROFILE.email)}">Email Me ✉</a>
          <a class="btn btn-ink" href="${esc(PROFILE.linkedin)}" target="_blank" rel="noopener noreferrer">LinkedIn ↗</a>
          <a class="btn btn-paper" href="${esc(PROFILE.github)}" target="_blank" rel="noopener noreferrer">GitHub ↗</a>
          <a class="btn btn-paper" href="${esc(PROFILE.docsUrl)}" target="_blank" rel="noopener noreferrer">Docs &amp; Build Log</a>
        </div>
      </div>

      <div class="editorial-card">
        <div class="kicker">EDUCATION &amp; HONORS</div>
        <h3>${esc(ed.institution)}</h3>
        <div class="meta-line">${esc(ed.degree)} · ${esc(ed.period)} · ${esc(ed.location)}</div>
        <div class="chip-row">
          <span class="chip" style="background:#fef3c7;border-color:#f59e0b;color:#92400e;">★ ${esc(ed.honors)}</span>
        </div>
      </div>

      <div class="editorial-card">
        <div class="kicker">CERTIFICATIONS</div>
        <ul class="bullet-list">
          ${PROFILE.certifications
            .map((c) => `<li><strong>${esc(c.title)}</strong> — ${esc(c.issuer)} (${esc(c.year)})</li>`)
            .join('')}
        </ul>
      </div>

      <div class="btn-row">
        <button type="button" class="btn btn-ink" data-open-drawer="experience">Experience Timeline →</button>
        <button type="button" class="btn btn-coral" data-enter-port>Operate Giant Crane Yard 🏗️</button>
      </div>
    </div>
  `
}

function renderExperienceDrawer(): string {
  return `
    <div class="drawer-head">
      <div>
        <div class="kicker">EXIT 02 · CAREER TIMELINE</div>
        <h2>Professional Experience</h2>
        <div class="meta-line">Enterprise ERP · Fintech Integrations · Cloud Data/ML · Web Marketplaces</div>
      </div>
      <button type="button" class="drawer-close" data-close-drawer aria-label="Close">✕</button>
    </div>
    <div class="drawer-body">
      ${PROFILE.experience
        .map(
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
        .join('')}

      <div class="btn-row">
        <button type="button" class="btn btn-coral" data-open-drawer="skills">Technical Skills &amp; Education →</button>
        <a class="btn btn-paper" href="${esc(PROFILE.linkedin)}" target="_blank" rel="noopener noreferrer">Full LinkedIn Profile ↗</a>
      </div>
    </div>
  `
}

function renderSkillsDrawer(): string {
  const ed = PROFILE.education
  return `
    <div class="drawer-head">
      <div>
        <div class="kicker">EXIT 03 · TECHNICAL STACK &amp; CREDENTIALS</div>
        <h2>Skills, Cloud &amp; Education</h2>
        <div class="meta-line">${esc(ed.institution)} · ${esc(PROFILE.languages.join(' · '))}</div>
      </div>
      <button type="button" class="drawer-close" data-close-drawer aria-label="Close">✕</button>
    </div>
    <div class="drawer-body">
      ${PROFILE.skills
        .map(
          (group) => `
        <div class="editorial-card">
          <div class="kicker" style="color:${esc(group.accent)};">${esc(group.category)}</div>
          <div class="chip-row" style="margin-top:4px;">
            ${group.items.map((item) => `<span class="chip">${esc(item)}</span>`).join('')}
          </div>
        </div>
      `,
        )
        .join('')}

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
    </div>
  `
}

function renderAllProjectsDrawer(telemetry: EcosystemTelemetry | null): string {
  return `
    <div class="drawer-head">
      <div>
        <div class="kicker">CONTAINER TERMINAL · ${PROJECTS.length} LIVE PROJECT BAYS</div>
        <h2>Projects Directory on edmarod.com</h2>
        <div class="meta-line">Auto-Crane grabs and scans any project container, or launch the live app directly</div>
      </div>
      <button type="button" class="drawer-close" data-close-drawer aria-label="Close">✕</button>
    </div>
    <div class="drawer-body">
      ${PROJECTS.map((p) => {
        const svc = telemetry?.services[p.statusId]
        const color = statusColorHex(svc?.status ?? 'operational')
        const ms = svc?.latencyMs != null ? `${svc.latencyMs} ms` : p.phase
        return `
        <article class="editorial-card" style="border-top:3px solid ${esc(p.accentHex)};">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <span class="kicker" style="color:${esc(p.accentHex)};margin:0;">PIER ${esc(p.index)}</span>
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

function renderSingleProjectDrawer(project: Project, telemetry: EcosystemTelemetry | null): string {
  const svc = telemetry?.services[project.statusId]
  const st = svc?.status ?? 'operational'
  const color = statusColorHex(st)
  const label = statusLabel(st)
  const latency = svc?.latencyMs != null ? `${svc.latencyMs} ms` : 'Live'
  const uptime = svc?.uptime24h != null ? `${svc.uptime24h}% (24h)` : 'Zero-SPOF'

  const secondary =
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

  return `
    <div class="drawer-head">
      <div>
        <div class="kicker" style="color:${esc(project.accentHex)};">SCANNED CONTAINER · BAY ${esc(project.index)} · ${esc(project.phase)}</div>
        <h2>${esc(project.name)}</h2>
        <div class="meta-line" style="color:${color};font-weight:700;">● ${esc(label)} · ${esc(latency)} · ${esc(uptime)}</div>
      </div>
      <button type="button" class="drawer-close" data-close-drawer aria-label="Close">✕</button>
    </div>
    <div class="drawer-body">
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

      ${secondary}

      <div class="editorial-card">
        <div class="kicker">PROBLEM &amp; SOLUTION</div>
        <p style="margin:0 0 8px;font-size:13.5px;line-height:1.55;color:var(--ink-soft);"><strong>Challenge:</strong> ${esc(project.problem)}</p>
        <p style="margin:0;font-size:13.5px;line-height:1.55;color:var(--ink-soft);"><strong>Solution:</strong> ${esc(project.solution)}</p>
      </div>

      <div class="editorial-card">
        <div class="kicker">HIGHLIGHTS &amp; ENGINEERING</div>
        <ul class="bullet-list">
          ${project.features.map((f) => `<li>${esc(f)}</li>`).join('')}
        </ul>
      </div>

      <div class="editorial-card">
        <div class="kicker">ARCHITECTURE &amp; STACK</div>
        <div class="meta-line">${esc(project.architecture.join('  →  '))}</div>
        <div class="chip-row">
          ${project.stack.map((s) => `<span class="chip">${esc(s)}</span>`).join('')}
        </div>
      </div>

      <div class="btn-row">
        <a class="btn btn-coral" href="${esc(project.liveUrl)}" target="_blank" rel="noopener noreferrer">Launch Live App ↗</a>
        <a class="btn btn-ink" href="${esc(project.docsUrl)}" target="_blank" rel="noopener noreferrer">Read Build Log</a>
        <a class="btn btn-paper" href="${esc(project.repoUrl)}" target="_blank" rel="noopener noreferrer">GitHub Repo</a>
      </div>
    </div>
  `
}
