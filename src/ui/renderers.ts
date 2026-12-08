import type { Project } from '../data/projects'
import {
  statusColorHex,
  statusLabel,
  type EcosystemTelemetry,
  type ServiceTelemetry,
} from '../services/status'

function esc(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function getTelemetryFor(
  project: Project,
  telemetry: EcosystemTelemetry | null,
): ServiceTelemetry | null {
  if (!telemetry) return null
  return telemetry.services[project.statusId] ?? null
}

export function renderInspectorContent(
  project: Project,
  telemetry: EcosystemTelemetry | null,
): string {
  const svc = getTelemetryFor(project, telemetry)
  const status = svc?.status ?? (project.statusId === 'platform' ? 'operational' : 'operational')
  const color = statusColorHex(status)
  const label = statusLabel(status)
  const latency = svc?.latencyMs != null ? `${svc.latencyMs} ms` : 'Edge / Core'
  const uptime = svc?.uptime24h != null ? `${svc.uptime24h}% (24h)` : 'Zero-SPOF'

  const secondaryHtml =
    project.secondaryLinks && project.secondaryLinks.length > 0
      ? `
        <div>
          <div class="section-label">Live Surfaces</div>
          <div class="hero-actions">
            ${project.secondaryLinks
              .map(
                (l) =>
                  `<a class="btn btn-ghost" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)} ↗</a>`,
              )
              .join('')}
          </div>
        </div>
      `
      : ''

  return `
    <div class="inspector-head">
      <div>
        <div class="eyebrow" style="color:${esc(project.accentHex)};margin-bottom:2px;">
          SYSTEM ${esc(project.index)} · ${esc(project.phase)}
        </div>
        <h2>${esc(project.name)}</h2>
        <div class="detail-copy">${esc(project.tagline)}</div>
      </div>
      <button type="button" class="inspector-close" data-action="close-inspector" aria-label="Close inspector">✕</button>
    </div>

    <div class="inspector-body">
      <div class="telemetry-strip">
        <span style="display:inline-flex;align-items:center;gap:7px;color:${color};font-weight:600;">
          <span class="status-dot" style="background:${color};box-shadow:0 0 8px ${color};"></span>
          ${esc(label)}
        </span>
        <span style="color:#94a3b8;">${esc(latency)} · ${esc(uptime)}</span>
      </div>

      <div class="metrics-row">
        ${project.metrics
          .map(
            (m) => `
          <div class="metric-box">
            <span>${esc(m.label)}</span>
            <strong style="color:${esc(project.accentHex)};">${esc(m.value)}</strong>
          </div>`,
          )
          .join('')}
      </div>

      <div>
        <div class="section-label">Architecture Flow</div>
        <div class="arch-chain">
          ${project.architecture
            .map((step, i) =>
              i === 0
                ? `<span class="arch-step">${esc(step)}</span>`
                : `<span class="arch-arrow">→</span><span class="arch-step">${esc(step)}</span>`,
            )
            .join('')}
        </div>
      </div>

      ${secondaryHtml}

      <div>
        <div class="section-label">Problem &amp; Engineering Solution</div>
        <p class="detail-copy" style="margin-bottom:6px;"><strong>Reto:</strong> ${esc(project.problem)}</p>
        <p class="detail-copy"><strong>Solución:</strong> ${esc(project.solution)}</p>
      </div>

      <div>
        <div class="section-label">Key Capabilities</div>
        <ul class="detail-list">
          ${project.features.map((f) => `<li>${esc(f)}</li>`).join('')}
        </ul>
      </div>

      <div>
        <div class="section-label">Hard Challenges Solved</div>
        <ul class="detail-list">
          ${project.challenges.map((c) => `<li>${esc(c)}</li>`).join('')}
        </ul>
      </div>

      <div>
        <div class="section-label">Stack</div>
        <div class="stack-chips">
          ${project.stack.map((s) => `<span class="chip">${esc(s)}</span>`).join('')}
        </div>
      </div>
    </div>

    <div class="inspector-foot">
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <a class="btn btn-primary" href="${esc(project.liveUrl)}" target="_blank" rel="noopener noreferrer">Launch Live ↗</a>
        <a class="btn btn-ghost" href="${esc(project.docsUrl)}" target="_blank" rel="noopener noreferrer">Build Log</a>
        <a class="btn btn-ghost" href="${esc(project.repoUrl)}" target="_blank" rel="noopener noreferrer">GitHub</a>
      </div>
      <div style="display:flex;gap:6px;">
        <button type="button" class="btn btn-ghost" data-action="prev-project" title="Previous (Left Arrow)">←</button>
        <button type="button" class="btn btn-ghost" data-action="next-project" title="Next (Right Arrow)">→</button>
      </div>
    </div>
  `
}

export function renderCatalogCards(
  projects: Project[],
  filter: 'all' | 'data-ai' | 'vps' | 'edge',
  telemetry: EcosystemTelemetry | null,
): string {
  const list = filter === 'all' ? projects : projects.filter((p) => p.category === filter)
  return list
    .map((p) => {
      const svc = getTelemetryFor(p, telemetry)
      const status = svc?.status ?? 'operational'
      const color = statusColorHex(status)
      const latencyText = svc?.latencyMs != null ? `${svc.latencyMs} ms` : p.phase
      return `
      <article class="sys-card" style="--card-accent:${esc(p.accentHex)};">
        <div class="sys-card-top">
          <span style="color:${esc(p.accentHex)};">SYSTEM ${esc(p.index)}</span>
          <span style="display:inline-flex;align-items:center;gap:6px;color:${color};">
            <span class="status-dot" style="background:${color};box-shadow:0 0 6px ${color};"></span>
            ${esc(latencyText)}
          </span>
        </div>
        <h3>${esc(p.name)}</h3>
        <p>${esc(p.tagline)}</p>
        <div class="metrics-row">
          ${p.metrics
            .map(
              (m) => `
            <div class="metric-box">
              <span>${esc(m.label)}</span>
              <strong>${esc(m.value)}</strong>
            </div>`,
            )
            .join('')}
        </div>
        <div class="stack-chips">
          ${p.stack.slice(0, 6).map((s) => `<span class="chip">${esc(s)}</span>`).join('')}
        </div>
        <div class="hero-actions" style="margin-top:auto;padding-top:4px;">
          <button type="button" class="btn btn-primary" data-inspect-3d="${esc(p.slug)}">Inspect in 3D</button>
          <a class="btn btn-ghost" href="${esc(p.liveUrl)}" target="_blank" rel="noopener noreferrer">Launch Live ↗</a>
          <a class="btn btn-ghost" href="${esc(p.repoUrl)}" target="_blank" rel="noopener noreferrer">Repo</a>
        </div>
      </article>
    `
    })
    .join('')
}

export function renderArchitectureAndAbout(): string {
  return `
    <div class="view-header">
      <div>
        <div class="eyebrow">ZERO-SPOF PLATFORM ARCHITECTURE · $0 EDGE + HARDENED VPS</div>
        <h2>Infraestructura &amp; Perfil Técnico</h2>
      </div>
      <div class="hero-actions">
        <a class="btn btn-primary" href="https://status.edmarod.com" target="_blank" rel="noopener noreferrer">Live System Status ↗</a>
        <a class="btn btn-ghost" href="https://docs.edmarod.com/architecture/platform-overview/" target="_blank" rel="noopener noreferrer">Architecture Docs</a>
      </div>
    </div>

    <div class="arch-grid">
      <div class="arch-layer">
        <div class="eyebrow">LAYER 01 · ZERO-SPOF EDGE ($0/MO)</div>
        <h3>Cloudflare Workers Static Assets</h3>
        <p>Portafolio 3D (edmarod.com), Docs Hub (docs.edmarod.com), Status Monitor externo con KV + Telegram (status.edmarod.com) y los 3 frontends de WeGotYou operan 100% independientes del VPS.</p>
      </div>
      <div class="arch-layer">
        <div class="eyebrow">LAYER 02 · ZERO PUBLIC PORTS</div>
        <h3>Cloudflare Tunnel + UFW + DOCKER-USER</h3>
        <p>El VPS Ubuntu 26.04 no expone ningún puerto público. Reglas persistentes en DOCKER-USER (IPv4/IPv6) impiden que Docker salte UFW, y toda la administración corre por malla privada Tailscale.</p>
      </div>
      <div class="arch-layer">
        <div class="eyebrow">LAYER 03 · ISOLATED WORKLOADS</div>
        <h3>Coolify + Traefik + Multi-Stack</h3>
        <p>Contenedores no-root con curl healthcheck (ADR-002), límites estrictos de CPU/RAM, imágenes inmutables en GHCR (Go, Python FastAPI/Flask, Node Socket.IO, Kong 3.7, DuckDB Parquet).</p>
      </div>
      <div class="arch-layer">
        <div class="eyebrow">LAYER 04 · VERIFIED RESILIENCE</div>
        <h3>PostgreSQL Aislado + Restic → R2</h3>
        <p>Cada proyecto usa su propia base y rol en PostgreSQL 16 + Redis autenticado, respaldados diariamente con Restic cifrado hacia Cloudflare R2 y validados mediante pruebas reales de restore (58 tablas).</p>
      </div>
    </div>

    <div class="about-panel">
      <div>
        <div class="eyebrow">ABOUT · EDILBERTO RODRIGUEZ</div>
        <h3 style="margin:0 0 10px;font-family:var(--font-display);font-size:22px;">Full-Stack, Data/ML &amp; Platform Engineering</h3>
        <p class="detail-copy" style="margin-bottom:12px;">
          Diseño, construyo y opero sistemas de punta a punta: desde pipelines geoespaciales en DuckDB/Parquet y modelos de Machine Learning hasta arquitecturas en tiempo real con Socket.IO, API Gateways Kong, CI/CD reproducible y seguridad de infraestructura.
        </p>
        <p class="detail-copy">
          Cada proyecto de este ecosistema está desplegado con pruebas automatizadas, despliegues inmutables vía Pull Requests atómicos, documentación pública en Build Logs y monitoreo externo continuo.
        </p>
      </div>
      <div style="display:flex;flex-direction:column;gap:10px;justify-content:center;">
        <div class="metric-box">
          <span>VPS Production Node</span>
          <strong>Ubuntu 26.04 · 32 GB RAM · 500 GB SSD</strong>
        </div>
        <div class="metric-box">
          <span>Public Subdomains Active</span>
          <strong>10 live endpoints · Universal SSL Free</strong>
        </div>
        <div class="hero-actions" style="margin-top:4px;">
          <a class="btn btn-primary" href="https://github.com/Edimar-star" target="_blank" rel="noopener noreferrer">GitHub @Edimar-star ↗</a>
          <a class="btn btn-ghost" href="https://docs.edmarod.com" target="_blank" rel="noopener noreferrer">Docs Hub</a>
          <a class="btn btn-ghost" href="https://status.edmarod.com" target="_blank" rel="noopener noreferrer">Status Page</a>
        </div>
      </div>
    </div>
  `
}
