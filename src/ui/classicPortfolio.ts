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
  const currentJob = PROFILE.experience[0]

  return `
    <header class="cl-nav">
      <div class="cl-container cl-nav-inner">
        <a href="#cl-top" class="cl-brand">
          <span class="cl-brand-badge">ER</span>
          <span>Edilberto <span>Rodríguez</span></span>
        </a>
        <nav class="cl-nav-links" aria-label="Classic portfolio navigation">
          <a href="#cl-projects">Projects</a>
          <a href="#cl-experience">Experience</a>
          <a href="#cl-skills">Skills</a>
          <a href="#cl-education">Education</a>
          <a href="${esc(PROFILE.docsUrl)}" target="_blank" rel="noopener noreferrer">Docs ↗</a>
          <a href="${esc(PROFILE.statusUrl)}" target="_blank" rel="noopener noreferrer">Status ↗</a>
        </nav>
        <div class="cl-nav-actions">
          <button type="button" class="cl-nav-print" data-print-cv title="Export 1-page ATS PDF Resume">📄 PDF CV</button>
          <button type="button" class="cl-mode-cta" data-switch-mode="game">
            🎮 3D Mode
          </button>
        </div>
      </div>
    </header>

    <main id="cl-top" class="cl-main">
      <!-- ASYMMETRIC EXECUTIVE HERO -->
      <section class="cl-hero">
        <div class="cl-container cl-hero-grid">
          <div class="cl-hero-copy">
            <div class="cl-status-pill">
              <span class="cl-dot" style="background:${allOk ? '#059669' : '#d97706'};"></span>
              <span>${esc(statusSummary)}</span>
              <span class="cl-sep">·</span>
              <span>${esc(PROFILE.location)}</span>
            </div>

            <h1 class="cl-title">${esc(PROFILE.fullName)}</h1>
            <p class="cl-headline">${esc(PROFILE.headline)}</p>
            <p class="cl-summary">${esc(PROFILE.summary)}</p>

            <div class="cl-actions">
              <a class="cl-btn cl-btn-primary" href="mailto:${esc(PROFILE.email)}">Get in Touch ✉</a>
              <button type="button" class="cl-btn cl-btn-secondary" data-print-cv>📄 Export 1-Page ATS CV (PDF)</button>
              <a class="cl-btn cl-btn-secondary" href="${esc(PROFILE.linkedin)}" target="_blank" rel="noopener noreferrer">LinkedIn ↗</a>
              <a class="cl-btn cl-btn-secondary" href="${esc(PROFILE.github)}" target="_blank" rel="noopener noreferrer">GitHub ↗</a>
              <a class="cl-btn cl-btn-secondary" href="${esc(PROFILE.docsUrl)}" target="_blank" rel="noopener noreferrer">Build Docs ↗</a>
            </div>
          </div>

          <aside class="cl-snapshot" aria-label="Executive profile snapshot">
            <div class="cl-snapshot-head">
              <span class="cl-kicker">EXECUTIVE SNAPSHOT</span>
              <span class="cl-eco-tag">Zero-GPU Mode</span>
            </div>

            <dl class="cl-fact-list">
              <div class="cl-fact">
                <dt>Current Role</dt>
                <dd><strong>${esc(currentJob.role)}</strong> · ${esc(currentJob.company)}</dd>
              </div>
              <div class="cl-fact">
                <dt>Core Focus</dt>
                <dd>Backend APIs, Enterprise ERP, Fintech Integrations &amp; AWS Data/ML</dd>
              </div>
              <div class="cl-fact">
                <dt>Production Ecosystem</dt>
                <dd><strong>${PROJECTS.length} live platforms</strong> under <code>edmarod.com</code></dd>
              </div>
              <div class="cl-fact">
                <dt>Education &amp; Honors</dt>
                <dd>${esc(ed.degree)} · ${esc(ed.institution)} <em>(${esc(PROFILE.languages.join(', '))})</em></dd>
              </div>
            </dl>

            <div class="cl-3d-promo">
              <div>
                <strong>Interactive 3D Edition</strong>
                <span>Drive a semi-truck &amp; operate a gantry crane to inspect each project.</span>
              </div>
              <button type="button" class="cl-btn cl-btn-accent cl-btn-sm" data-switch-mode="game">
                Launch 3D →
              </button>
            </div>
          </aside>
        </div>
      </section>

      <!-- PROJECTS -->
      <section id="cl-projects" class="cl-section">
        <div class="cl-container">
          <div class="cl-section-head">
            <div>
              <div class="cl-kicker">PRODUCTION ECOSYSTEM · EDMAROD.COM</div>
              <h2>Selected Production Projects</h2>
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

      <!-- EXPERIENCE (2-COLUMN EDITORIAL MONOGRAPH LAYOUT) -->
      <section id="cl-experience" class="cl-section cl-section-alt">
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
                <div class="cl-exp-aside">
                  <span class="cl-exp-period">${esc(job.period)}</span>
                  <strong class="cl-exp-company">${esc(job.company)}</strong>
                  <span class="cl-exp-loc">${esc(job.location)}</span>
                </div>
                <div class="cl-exp-main">
                  <h3>${esc(job.role)}</h3>
                  <ul class="cl-exp-list">
                    ${job.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}
                  </ul>
                  <div class="cl-chips">
                    ${job.stack.map((s) => `<span class="cl-chip">${esc(s)}</span>`).join('')}
                  </div>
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
              <div class="cl-kicker">TECHNICAL CAPABILITIES</div>
              <h2>Skills &amp; Technologies</h2>
            </div>
          </div>

          <div class="cl-skills-grid">
            ${PROFILE.skills
              .map(
                (group) => `
              <div class="cl-skill-card" style="--card-accent:${esc(group.accent)};">
                <div class="cl-skill-head">
                  <span class="cl-skill-dot" style="background:${esc(group.accent)};"></span>
                  <span class="cl-skill-cat">${esc(group.category)}</span>
                </div>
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
      <section id="cl-education" class="cl-section cl-section-alt">
        <div class="cl-container">
          <div class="cl-section-head">
            <div>
              <div class="cl-kicker">ACADEMIC BACKGROUND &amp; CREDENTIALS</div>
              <h2>Education &amp; Certifications</h2>
            </div>
          </div>

          <div class="cl-edu-grid">
            <div class="cl-skill-card">
              <div class="cl-skill-head">
                <span class="cl-skill-dot" style="background:#d97706;"></span>
                <span class="cl-skill-cat">University</span>
              </div>
              <h3 class="cl-edu-title">${esc(ed.institution)}</h3>
              <p class="cl-card-tagline" style="margin:0 0 12px;">
                ${esc(ed.degree)} · ${esc(ed.period)} · ${esc(ed.location)}
              </p>
              <div class="cl-chips">
                <span class="cl-chip cl-chip-honors">★ ${esc(ed.honors)}</span>
                ${PROFILE.languages.map((lang) => `<span class="cl-chip">${esc(lang)}</span>`).join('')}
              </div>
            </div>

            <div class="cl-skill-card">
              <div class="cl-skill-head">
                <span class="cl-skill-dot" style="background:#059669;"></span>
                <span class="cl-skill-cat">Certifications</span>
              </div>
              <ul class="cl-exp-list" style="margin:8px 0 0;">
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
          <button type="button" class="cl-link-btn" data-switch-mode="game">🎮 Interactive 3D Mode</button>
        </div>
      </div>
    </footer>
  `
}

/**
 * Exact 1-page ATS-optimized LaTeX-style resume layout rendered exclusively for `@media print` / Save as PDF.
 * Structured identically to Edilberto's LaTeX article CV (\documentclass[10pt,a4paper]{article}).
 */
export function renderAtsPrintCv(): string {
  const ed = PROFILE.education
  return `
    <div class="ats-page">
      <header class="ats-header">
        <h1>${esc(PROFILE.fullName)}</h1>
        <div class="ats-loc">${esc(PROFILE.location)}</div>
        <div class="ats-links">
          <a href="mailto:${esc(PROFILE.email)}">${esc(PROFILE.email)}</a>
          <span>|</span>
          <a href="${esc(PROFILE.linkedin)}">linkedin.com/in/edilberto-rodriguez</a>
          <span>|</span>
          <a href="${esc(PROFILE.github)}">github.com/Edimar-star</a>
          <span>|</span>
          <a href="https://edmarod.com">edmarod.com</a>
        </div>
      </header>

      <section class="ats-section">
        <h2>Professional Summary</h2>
        <p class="ats-p">${esc(PROFILE.summary)}</p>
      </section>

      <section class="ats-section">
        <h2>Professional Experience</h2>
        ${PROFILE.experience
          .map(
            (job) => `
          <div class="ats-job">
            <div class="ats-row">
              <strong>${esc(job.company)}</strong>
              <span>${esc(job.location)}</span>
            </div>
            <div class="ats-row ats-subrow">
              <em>${esc(job.role)}</em>
              <em>${esc(job.period)}</em>
            </div>
            <ul class="ats-bullets">
              ${job.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}
            </ul>
          </div>`,
          )
          .join('')}
      </section>

      <section class="ats-section">
        <h2>Education</h2>
        <div class="ats-row">
          <strong>${esc(ed.institution)}</strong>
          <span>${esc(ed.location)}</span>
        </div>
        <div class="ats-row">
          <span>${esc(ed.degree)}</span>
          <span>${esc(ed.period)}</span>
        </div>
        <div class="ats-honors">${esc(ed.honors)}</div>
      </section>

      <section class="ats-section">
        <h2>Technical Skills</h2>
        <div class="ats-skills">
          ${PROFILE.skills
            .map(
              (group) =>
                `<p class="ats-skill-line"><strong>${esc(group.category)}:</strong> ${esc(group.items.join(', '))}</p>`,
            )
            .join('')}
        </div>
      </section>

      <section class="ats-section">
        <h2>Certifications</h2>
        <div class="ats-certs">
          ${PROFILE.certifications
            .map(
              (c) =>
                `<p class="ats-cert-line">${esc(c.title)} — ${esc(c.issuer)} (${esc(c.year)})</p>`,
            )
            .join('')}
        </div>
      </section>

      <section class="ats-section">
        <h2>Languages</h2>
        <p class="ats-p">${esc(PROFILE.languages.join(', '))}</p>
      </section>
    </div>
  `
}
