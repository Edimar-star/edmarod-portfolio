export type ServiceHealthStatus = 'operational' | 'degraded' | 'outage' | 'planned' | 'unknown'

export interface ServiceTelemetry {
  id: string
  name: string
  url: string
  status: ServiceHealthStatus
  latencyMs: number | null
  uptime24h: number | null
  recentTicks: string
  checkedAt: string | null
}

export interface EcosystemTelemetry {
  overall: string
  updatedAt: string | null
  services: Record<string, ServiceTelemetry>
}

const STATUS_API = 'https://status.edmarod.com/api/status'

export async function fetchEcosystemTelemetry(): Promise<EcosystemTelemetry | null> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 5000)
  try {
    const res = await fetch(STATUS_API, { signal: controller.signal })
    if (!res.ok) return null
    const raw = (await res.json()) as {
      overall?: string
      updatedAt?: string | null
      services?: ServiceTelemetry[]
    }
    const map: Record<string, ServiceTelemetry> = {}
    for (const s of raw.services ?? []) {
      map[s.id] = s
    }
    return {
      overall: raw.overall ?? 'operational',
      updatedAt: raw.updatedAt ?? null,
      services: map,
    }
  } catch {
    return null
  } finally {
    window.clearTimeout(timer)
  }
}

export function statusColorHex(status: ServiceHealthStatus): string {
  switch (status) {
    case 'operational':
      return '#22c55e'
    case 'degraded':
      return '#f59e0b'
    case 'outage':
      return '#ef4444'
    case 'planned':
      return '#64748b'
    default:
      return '#38bdf8'
  }
}

export function statusLabel(status: ServiceHealthStatus): string {
  switch (status) {
    case 'operational':
      return 'Operational'
    case 'degraded':
      return 'Degraded'
    case 'outage':
      return 'Outage'
    case 'planned':
      return 'Core Infra'
    default:
      return 'Live'
  }
}
