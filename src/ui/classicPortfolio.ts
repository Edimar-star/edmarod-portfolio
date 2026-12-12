import { PROFILE } from '../data/profile'
import { PROJECTS } from '../data/projects'
import { statusColorHex, statusLabel, type EcosystemTelemetry } from '../services/status'

function esc(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function renderClassicPortfolio(
  telemetry: EcosystemTelemetry | null,
  activeCategory: string = 'all',
): string {
  const services = telemetry ? Object.values(telemetry.services) : []
  const okCount = services.filter((s) => s.status === 'operational').length
  const statusSummary =
    services.length > 0 ? `${okCount}/${services.length} systems operational` : 'Live ecosystem · edmarod.com'
  const allOk = services.length === 0 || okCount === services.length

  const filteredProjects =
    activeCategory === 'all' ? PROJECTS : PROJECTS.filter((p) => p.category === activeCategory)

  const categories = [
    { id: 'all', label: `All (${PROJECTS.length})` },
    { id: 'data-ai', label: `Data & AI (${PROJECTS.filter((p) => p.category === 'data-ai').length})` },
    { id: 'vps', label: `VPS Realtime (${PROJECTS.filter((p) => p.category === 'vps').length})` },
    { id: 'edge', label: `Cloudflare Edge (${PROJECTS.filter((p) => p.category === 'edge').length})` },
  ]

  const ed = PROFILE.education

  return `
    <header class="cl-nav">
      <div class="cl-container cl-nav-inner">
        <a href="#cl-top" class="cl-brand">
          <span class="cl-brand-badge">ER</span>
          <span>edmarod<span>.com</span></span>
        </a>
        <nav class="cl-nav-links" aria-label="Classic portfolio navigation">
          <a href="#cl-projects">Projects</a>
          <a href="#cl-experience">Experience</a>
          <a href="#cl-skills">Skills</a>
          <a href="#cl-education">Education</a>
          <a href="${esc(PROFILE.docsUrl)}" target="_blank" rel="noopener noreferrer">Docs ↗</a>
          <a href="${esc(PROFILE.statusUrl)}" target="_blank" rel="noopener noreferrer">Status ↗</a>
        </nav>
        <button type="button" class="cl-mode-cta" data-switch-mode="game">
          🎮 3D Game Mode
        </button>
      </div>
    </header>

    <main id="cl-top" class="cl-main">
      <!-- HERO -->
      <section class="cl-hero">
        <div class="cl-container">
          <div class="cl-status-pill">
            <span class="cl-dot" style="background:${allOk ? '#22c55e' : '#f59e0b'};box-shadow:0 0 8px ${allOk ? '#22c55e' : '#f59e0b'};"></span>
            <span>${esc(statusSummary)}</span>
            <span class="cl-sep">·</span>
            <span>${esc(PROFILE.location)}</span>
          </div>

          <h1 class="cl-title">${esc(PROFILE.fullName)}</h1>
          <p class="cl-headline">${esc(PROFILE.headline)}</p>
          <p class="cl-summary">${esc(PROFILE.summary)}</p>

          <div class="cl-actions">
            <a class="cl-btn cl-btn-primary" href="mailto:${esc(PROFILE.email)}">Email Me ✉</a>
            <a class="cl-btn cl-btn-secondary" href="${esc(PROFILE.linkedin)}" target="_blank" rel="noopener noreferrer">LinkedIn ↗</a>
            <a class="cl-btn cl-btn-secondary" href="${esc(PROFILE.github)}" target="_blank" rel="noopener noreferrer">GitHub ↗</a>
            <a class="cl-btn cl-btn-secondary" href="${esc(PROFILE.docsUrl)}" target="_blank" rel="noopener noreferrer">Docs &amp; Build Log ↗</a>
            <button type="button" class="cl-btn cl-btn-game" data-switch-mode="game">🎮 Explore in 3D Interactive Mode</button>
          </div>
        </div>
      </section>

      <!-- PROJECTS -->
      <section id="cl-projects" class="cl-section">
        <div class="cl-container">
          <div class="cl-section-head">
            <div>
              <div class="cl-kicker">PRODUCTION ECOSYSTEM · EDMAROD.COM</div>
              <h2>Live Projects &amp; Architecture</h2>
            </div>
            <div class="cl-filter-row" role="group" aria-label="Filter projects">
              ${categories
                .map(
                  (c) => `
                <button
                  type="button"
                  class="cl-filter-pill ${activeCategory === c.id ? 'is-active' : ''}"
                  data-classic-cat="${esc(c.id)}"
                >${esc(c.label)}</button>`,
                )
                .join('')}
            </div>
          </div>

          <div class="cl-projects-grid">
            ${filteredProjects
              .map((p) => {
                const svc = telemetry?.services[p.statusId]
                const st = svc?.status ?? 'operational'
                const color = statusColorHex(st)
                const label = statusLabel(st)
                const ms = svc?.latencyMs != null ? `${svc.latencyMs} ms` : p.phase
                return `
              <article class="cl-card" style="--card-accent:${esc(p.accentHex)};">
                <div class="cl-card-top">
                  <span class="cl-card-idx">${esc(p.index)} · ${esc(p.phase)}</span>
                  <span class="cl-card-status" style="color:${color};">● ${esc(label)} · ${esc(ms)}</span>
                </div>
                <h3>${esc(p.name)}</h3>
                <p class="cl-card-tagline">${esc(p.tagline)}</p>

                <div class="cl-metrics">
                  ${p.metrics
                    .map(
                      (m) => `
                    <div class="cl-metric">
                      <span>${esc(m.label)}</span>
                      <strong>${esc(m.value)}</strong>
                    </div>`,
                    )
                    .join('')}
                </div>

                <div class="cl-arch-line">${esc(p.architecture.join('  →  '))}</div>

                <div class="cl-chips">
                  ${p.stack.map((s) => `<span class="cl-chip">${esc(s)}</span>`).join('')}
                </div>

                <details class="cl-details">
                  <summary>Engineering Details &amp; Highlights</summary>
                  <div class="cl-details-body">
                    <p><strong>Challenge:</strong> ${esc(p.problem)}</p>
                    <p><strong>Solution:</strong> ${esc(p.solution)}</p>
                    <ul>
                      ${p.features.map((f) => `<li>${esc(f)}</li>`).join('')}
                    </ul>
                  </div>
                </details>

                <div class="cl-card-actions">
                  <a class="cl-btn cl-btn-primary cl-btn-sm" href="${esc(p.liveUrl)}" target="_blank" rel="noopener noreferrer">Launch Live ↗</a>
                  <a class="cl-btn cl-btn-secondary cl-btn-sm" href="${esc(p.docsUrl)}" target="_blank" rel="noopener noreferrer">Build Log</a>
                  <a class="cl-btn cl-btn-secondary cl-btn-sm" href="${esc(p.repoUrl)}" target="_blank" rel="noopener noreferrer">GitHub</a>
                </div>
              </article>`
              })
              .join('')}
          </div>
        </div>
      </section>

      <!-- EXPERIENCE -->
      <section id="cl-experience" class="cl-section">
        <div class="cl-container">
          <div class="cl-section-head">
            <div>
              <div class="cl-kicker">CAREER TIMELINE</div>
              <h2>Professional Experience</h2>
            </div>
          </div>

          <div class="cl-timeline">
            ${PROFILE.experience
              .map(
                (job) => `
              <article class="cl-exp-card" style="--exp-accent:${esc(job.accent)};">
                <div class="cl-exp-meta">
                  <span class="cl-exp-period">${esc(job.period)}</span>
                  <span class="cl-exp-loc">${esc(job.location)}</span>
                </div>
                <h3>${esc(job.company)} — <span>${esc(job.role)}</span></h3>
                <ul class="cl-exp-list">
                  ${job.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}
                </ul>
                <div class="cl-chips">
                  ${job.stack.map((s) => `<span class="cl-chip">${esc(s)}</span>`).join('')}
                </div>
              </article>`,
              )
              .join('')}
          </div>
        </div>
      </section>

      <!-- SKILLS -->
      <section id="cl-skills" class="cl-section">
        <div class="cl-container">
          <div class="cl-section-head">
            <div>
              <div class="cl-kicker">TECHNICAL STACK</div>
              <h2>Skills &amp; Technologies</h2>
            </div>
          </div>

          <div class="cl-skills-grid">
            ${PROFILE.skills
              .map(
                (group) => `
              <div class="cl-skill-card" style="--card-accent:${esc(group.accent)};">
                <div class="cl-kicker" style="color:${esc(group.accent)};margin-bottom:8px;">${esc(group.category)}</div>
                <div class="cl-chips">
                  ${group.items.map((item) => `<span class="cl-chip">${esc(item)}</span>`).join('')}
                </div>
              </div>`,
              )
              .join('')}
          </div>
        </div>
      </section>

      <!-- EDUCATION & CERTS -->
      <section id="cl-education" class="cl-section">
        <div class="cl-container">
          <div class="cl-section-head">
            <div>
              <div class="cl-kicker">ACADEMIC BACKGROUND &amp; CREDENTIALS</div>
              <h2>Education &amp; Certifications</h2>
            </div>
          </div>

          <div class="cl-edu-grid">
            <div class="cl-skill-card" style="--card-accent:#f59e0b;">
              <div class="cl-kicker" style="color:#f59e0b;">UNIVERSITY</div>
              <h3 style="margin:4px 0 6px;">${esc(ed.institution)}</h3>
              <p class="cl-card-tagline" style="margin:0 0 10px;">
                ${esc(ed.degree)} · ${esc(ed.period)} · ${esc(ed.location)}
              </p>
              <div class="cl-chips">
                <span class="cl-chip cl-chip-gold">★ ${esc(ed.honors)}</span>
                ${PROFILE.languages.map((lang) => `<span class="cl-chip">${esc(lang)}</span>`).join('')}
              </div>
            </div>

            <div class="cl-skill-card" style="--card-accent:#10b981;">
              <div class="cl-kicker" style="color:#10b981;">CERTIFICATIONS</div>
              <ul class="cl-exp-list" style="margin-top:8px;">
                ${PROFILE.certifications
                  .map((c) => `<li><strong>${esc(c.title)}</strong> — ${esc(c.issuer)} (${esc(c.year)})</li>`)
                  .join('')}
              </ul>
            </div>
          </div>
        </div>
      </section>
    </main>

    <footer class="cl-footer">
      <div class="cl-container cl-footer-inner">
        <div>
          <strong>${esc(PROFILE.fullName)}</strong>
          <span class="cl-sep">·</span>
          <span>${esc(PROFILE.location)}</span>
        </div>
        <div class="cl-footer-links">
          <a href="mailto:${esc(PROFILE.email)}">${esc(PROFILE.email)}</a>
          <a href="${esc(PROFILE.linkedin)}" target="_blank" rel="noopener noreferrer">LinkedIn</a>
          <a href="${esc(PROFILE.github)}" target="_blank" rel="noopener noreferrer">GitHub</a>
          <button type="button" class="cl-link-btn" data-switch-mode="game">🎮 Switch to 3D Game</button>
        </div>
      </div>
    </footer>
  `
}
