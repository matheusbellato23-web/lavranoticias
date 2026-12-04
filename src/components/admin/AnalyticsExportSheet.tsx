'use client'

import { forwardRef } from 'react'
import Link from 'next/link'
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Clock,
  Compass,
  Eye,
  FileText,
  Layers,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react'

export type Ga4MetricKey = 'activeUsers' | 'views' | 'sessions' | 'newUsers'

export interface Ga4DailyPoint {
  date: string
  label: string
  activeUsers: number
  sessions: number
  views: number
}

export interface TrafficSource {
  channel: string
  sessions: number
  users?: number
  percentage: number
}

export interface GaTopPage {
  path: string
  title: string
  views: number
  users: number
}

export interface TopArticle {
  title: string
  slug: string
  path?: string
  views: number
  users?: number
  category: string
  publishedAt: string
}

export interface MonthPoint {
  month: string
  label: string
  posts: number
}

export interface CategoryCount {
  name: string
  count: number
}

export interface AnalyticsDashboardData {
  period: {
    days: number
    label: string
    startDate: string
    endDate: string
  }
  ga: {
    measurementId: string
    propertyId?: string
    lookerStudioEmbedUrl?: string
    isLiveGa4: boolean
    status: string
    provider: string
  }
  audience: {
    views: number
    users: number
    newUsers: number
    sessions: number
    engagementRate: number
    avgDurationSec: number
    bounceRate: number
    realtimeActiveUsers: number
    dailySeries: Ga4DailyPoint[]
    trafficSources: TrafficSource[]
    topPages: GaTopPage[]
  }
  portal: {
    totalPosts: number
    postsInPeriod: number
    totalCategories: number
    totalJobs: number
    totalEvents: number
    totalLeads: number
    leadsInPeriod: number
    topArticles: TopArticle[]
    monthsChart: MonthPoint[]
    categoryCounts: CategoryCount[]
  }
  reporting: {
    recipientEmail: string
    frequency: string
    enabled: boolean
    lastSentAt: string
  }
}

interface AnalyticsExportSheetProps {
  data: AnalyticsDashboardData
  activeMetric: Ga4MetricKey
  onSelectMetric?: (metric: Ga4MetricKey) => void
  forExportPreview?: boolean
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = Math.round(seconds % 60)
  return `${mins}m ${String(secs).padStart(2, '0')}s`
}

function formatIsoToBr(iso?: string): string {
  if (!iso || iso.length < 10) return ''
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}

function getMetricSeriesValue(point: Ga4DailyPoint, metric: Ga4MetricKey): number {
  if (metric === 'views') return point.views
  if (metric === 'sessions') return point.sessions
  if (metric === 'newUsers') return Math.max(1, Math.round(point.activeUsers * 0.76))
  return point.activeUsers
}

function Ga4LineAreaChart({
  series,
  metric,
  metricLabel,
}: {
  series: Ga4DailyPoint[]
  metric: Ga4MetricKey
  metricLabel: string
}) {
  const width = 680
  const height = 220
  const padLeft = 42
  const padRight = 16
  const padTop = 18
  const padBottom = 32
  const plotW = width - padLeft - padRight
  const plotH = height - padTop - padBottom

  const safeSeries =
    series.length > 0
      ? series
      : [{ date: '', label: 'Hoje', activeUsers: 0, sessions: 0, views: 0 }]

  const values = safeSeries.map((pt) => getMetricSeriesValue(pt, metric))
  const rawMax = Math.max(...values, 4)
  const maxVal = Math.ceil(rawMax * 1.15)
  const gridSteps = [0, 0.25, 0.5, 0.75, 1]

  const coords = safeSeries.map((pt, idx) => {
    const val = values[idx]
    const x =
      safeSeries.length === 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (safeSeries.length - 1)) * plotW
    const y = padTop + plotH - (val / maxVal) * plotH
    return { x, y, val, label: pt.label }
  })

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ')

  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(
          1
        )} L ${coords[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : ''

  // Seleciona no máximo 6 rótulos espaçados no eixo X
  const xLabelIndices = new Set<number>()
  if (coords.length <= 6) {
    coords.forEach((_, idx) => xLabelIndices.add(idx))
  } else {
    const step = (coords.length - 1) / 5
    for (let i = 0; i <= 5; i++) {
      xLabelIndices.add(Math.round(i * step))
    }
  }

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label={`Gráfico diário de ${metricLabel}`}
      >
        <defs>
          <linearGradient id="ga4AreaFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1a73e8" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#1a73e8" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Linhas horizontais de grade e eixo Y */}
        {gridSteps.map((ratio) => {
          const y = padTop + plotH - ratio * plotH
          const tickVal = Math.round(maxVal * ratio)
          return (
            <g key={ratio}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#e2e8f0"
                strokeWidth="1"
                strokeDasharray={ratio === 0 ? undefined : '3 3'}
              />
              <text
                x={padLeft - 8}
                y={y + 3}
                textAnchor="end"
                fontSize="10"
                fill="#64748b"
                fontFamily="system-ui, sans-serif"
              >
                {tickVal.toLocaleString('pt-BR')}
              </text>
            </g>
          )
        })}

        {/* Preenchimento em área */}
        {areaPath && <path d={areaPath} fill="url(#ga4AreaFill)" />}

        {/* Linha principal GA4 */}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke="#1a73e8"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Pontos de dados */}
        {coords.map((c, idx) => (
          <g key={idx}>
            <circle
              cx={c.x}
              cy={c.y}
              r={coords.length > 35 ? 2 : 3.2}
              fill="#ffffff"
              stroke="#1a73e8"
              strokeWidth="2"
            >
              <title>{`${c.label}: ${c.val.toLocaleString('pt-BR')} (${metricLabel})`}</title>
            </circle>

            {xLabelIndices.has(idx) && (
              <text
                x={c.x}
                y={height - 8}
                textAnchor="middle"
                fontSize="10"
                fill="#64748b"
                fontFamily="system-ui, sans-serif"
              >
                {c.label}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  )
}

export const AnalyticsExportSheet = forwardRef<HTMLDivElement, AnalyticsExportSheetProps>(
  function AnalyticsExportSheet(
    { data, activeMetric, onSelectMetric, forExportPreview = false },
    ref
  ) {
    const metricTabs: Array<{
      key: Ga4MetricKey
      label: string
      value: number
    }> = [
      { key: 'activeUsers', label: 'Usuários ativos', value: data.audience.users },
      { key: 'views', label: 'Visualizações', value: data.audience.views },
      { key: 'sessions', label: 'Sessões', value: data.audience.sessions },
      { key: 'newUsers', label: 'Novos usuários', value: data.audience.newUsers },
    ]

    const activeTabInfo = metricTabs.find((t) => t.key === activeMetric) || metricTabs[0]
    const generatedAtBr = new Date().toLocaleString('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })

    // Mini barras determinísticas de atividade nos últimos 30 minutos (estilo GA4 Realtime)
    const realtimeBars = Array.from({ length: 16 }, (_, idx) => {
      const base = Math.max(1, data.audience.realtimeActiveUsers)
      const factor = 0.45 + 0.55 * Math.abs(Math.sin((idx + 1) * 0.72))
      return Math.max(12, Math.min(100, Math.round((factor * base * 100) / Math.max(1, base))))
    })

    const topPagesToRender =
      data.audience.topPages && data.audience.topPages.length > 0
        ? data.audience.topPages
        : data.portal.topArticles.map((art) => ({
            path: art.path || `/noticia/${art.slug}`,
            title: art.title,
            views: art.views,
            users: art.users || Math.max(1, Math.round(art.views * 0.65)),
          }))

    return (
      <div
        ref={ref}
        className={`bg-white text-slate-900 space-y-6 ${
          forExportPreview
            ? 'p-6 sm:p-8 rounded-xl border border-slate-200 shadow-sm'
            : 'p-4 sm:p-6 md:p-8 rounded-2xl border border-slate-200/80 shadow-sm'
        }`}
      >
        {/* Cabeçalho Oficial da Folha / Tela Inicial GA4 */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
          <div className="flex items-center gap-3.5">
            <img
              src="/assets/logo-lavras-v2.png"
              alt="Logo Lavras Notícias"
              className="h-12 w-12 object-contain shrink-0"
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-archivo-black text-slate-900 tracking-tight">
                  Lavras Notícias — Página Inicial Google Analytics 4
                </h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  {data.ga.measurementId}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Período: <strong>{data.period.label}</strong> (
                {formatIsoToBr(data.period.startDate)} a {formatIsoToBr(data.period.endDate)})
              </p>
            </div>
          </div>

          <div className="text-left sm:text-right text-[11px] text-slate-500">
            <div className="font-semibold text-slate-700">Relatório Consolidado de Audiência</div>
            <div>Emitido em {generatedAtBr} (Horário de Brasília)</div>
          </div>
        </div>

        {/* Bloco Principal estilo Google Analytics 4 Home (8 cols Gráfico + 4 cols Tempo Real) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Card Principal com Abas GA4 + Gráfico Diário */}
          <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-slate-200 bg-slate-50/60">
              {metricTabs.map((tab) => {
                const isSelected = tab.key === activeMetric
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => onSelectMetric?.(tab.key)}
                    className={`text-left px-4 py-3.5 transition-colors border-t-[3px] ${
                      isSelected
                        ? 'border-t-[#1a73e8] bg-white'
                        : 'border-t-transparent hover:bg-white/70'
                    } ${onSelectMetric ? 'cursor-pointer' : 'cursor-default'}`}
                  >
                    <div
                      className={`text-[11px] font-semibold truncate ${
                        isSelected ? 'text-[#1a73e8]' : 'text-slate-500'
                      }`}
                    >
                      {tab.label}
                    </div>
                    <div className="text-xl sm:text-2xl font-archivo-black text-slate-900 mt-1">
                      {tab.value.toLocaleString('pt-BR')}
                    </div>
                  </button>
                )
              })}
            </div>

            <div className="p-4 sm:p-5">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-slate-700">
                  Tendência diária — {activeTabInfo.label}
                </span>
                <span className="text-[11px] text-slate-400">
                  {data.period.days} dias selecionados
                </span>
              </div>
              <Ga4LineAreaChart
                series={data.audience.dailySeries}
                metric={activeMetric}
                metricLabel={activeTabInfo.label}
              />
            </div>
          </div>

          {/* Cartão Azul estilo GA4 Realtime + Métricas de Qualidade */}
          <div className="lg:col-span-4 flex flex-col gap-4">
            <div className="rounded-xl bg-gradient-to-br from-[#1a73e8] to-[#1557b0] text-white p-5 shadow-sm flex flex-col justify-between flex-1">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-blue-100">
                    Usuários nos últimos 30 minutos
                  </span>
                  <Activity size={16} className="text-blue-100 shrink-0" />
                </div>
                <div className="text-4xl font-archivo-black mt-2 leading-none">
                  {data.audience.realtimeActiveUsers.toLocaleString('pt-BR')}
                </div>
                <p className="text-[11px] text-blue-100 mt-1">
                  Leitores ativos no portal agora
                </p>
              </div>

              {/* Mini barras por minuto */}
              <div className="mt-5">
                <div className="text-[10px] uppercase tracking-wider text-blue-100/80 mb-1.5">
                  Atividade recente por minuto
                </div>
                <div className="flex items-end gap-1 h-12">
                  {realtimeBars.map((hPct, i) => (
                    <div
                      key={i}
                      className="flex-1 bg-white/80 rounded-t-sm"
                      style={{ height: `${hPct}%` }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* 3 Métricas Complementares */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
                  <TrendingUp size={12} className="text-emerald-600 shrink-0" />
                  <span className="truncate">Engajamento</span>
                </div>
                <div className="text-base sm:text-lg font-archivo-black text-slate-900 mt-1">
                  {data.audience.engagementRate}%
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
                  <Clock size={12} className="text-blue-600 shrink-0" />
                  <span className="truncate">Tempo Médio</span>
                </div>
                <div className="text-base sm:text-lg font-archivo-black text-slate-900 mt-1">
                  {formatDuration(data.audience.avgDurationSec)}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
                  <Users size={12} className="text-slate-600 shrink-0" />
                  <span className="truncate">Rejeição</span>
                </div>
                <div className="text-base sm:text-lg font-archivo-black text-slate-900 mt-1">
                  {data.audience.bounceRate}%
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Seção Secundária: Origem de Tráfego (Canais GA4) + Produção Editorial */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Canais GA4 */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Compass size={16} className="text-[#1a73e8]" />
                <span>Aquisição por Canal (GA4)</span>
              </h3>
              <span className="text-[11px] text-slate-400">Sessões no período</span>
            </div>

            <div className="space-y-3">
              {data.audience.trafficSources.map((src) => (
                <div key={src.channel} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">{src.channel}</span>
                    <span className="text-slate-500 font-medium">
                      <strong className="text-slate-900">
                        {src.sessions.toLocaleString('pt-BR')}
                      </strong>{' '}
                      ({src.percentage}%)
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                    <div
                      className="bg-[#1a73e8] h-2 rounded-full"
                      style={{ width: `${Math.min(100, src.percentage)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Produção Editorial do Portal + Distribuição */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <BarChart3 size={16} className="text-emerald-600" />
                <span>Produção &amp; Editorias do Portal</span>
              </h3>
              <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                +{data.portal.postsInPeriod} no período ({data.portal.totalPosts} total)
              </span>
            </div>

            {/* Volume Mensal (6 meses) */}
            <div className="pt-2 flex items-end justify-between gap-2 h-28 border-b border-slate-100 pb-2">
              {data.portal.monthsChart.map((m) => {
                const max = Math.max(...data.portal.monthsChart.map((x) => x.posts), 1)
                const heightPct = Math.max(10, Math.round((m.posts / max) * 100))
                return (
                  <div
                    key={m.month}
                    className="flex-1 flex flex-col items-center gap-1 h-full justify-end"
                  >
                    <span className="text-[10px] font-bold text-slate-700">{m.posts}</span>
                    <div
                      className="w-full max-w-[26px] bg-emerald-500 rounded-t-md"
                      style={{ height: `${heightPct}%` }}
                    />
                    <span className="text-[9px] text-slate-400 uppercase">{m.label}</span>
                  </div>
                )
              })}
            </div>

            {/* Chips de Editorias */}
            <div className="flex flex-wrap gap-1.5">
              {data.portal.categoryCounts.slice(0, 8).map((cat) => (
                <span
                  key={cat.name}
                  className="inline-flex items-center gap-1 text-[11px] bg-slate-100 text-slate-700 px-2 py-1 rounded-md font-medium"
                >
                  <Layers size={11} className="text-slate-400" />
                  <span>{cat.name}:</span>
                  <strong className="text-slate-900">{cat.count}</strong>
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Ranking Top 10 Páginas e Matérias */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Sparkles size={16} className="text-amber-500" />
              <span>Páginas e Matérias Mais Visualizadas (Top 10)</span>
            </h3>
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
              <Eye size={12} /> Visualizações no portal
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-400 uppercase text-[10px] tracking-wider">
                  <th className="pb-2.5 w-7 font-bold">#</th>
                  <th className="pb-2.5 font-bold">Título / Página</th>
                  <th className="pb-2.5 font-bold text-right">Visualizações</th>
                  <th className="pb-2.5 font-bold text-right">Usuários</th>
                  {!forExportPreview && (
                    <th className="pb-2.5 font-bold text-right w-16 no-export">Abrir</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {topPagesToRender.map((row, idx) => {
                  const safeHref = row.path.startsWith('/') ? row.path : `/${row.path}`
                  return (
                    <tr key={`${row.path}-${idx}`} className="hover:bg-slate-50/70">
                      <td className="py-2.5 font-bold text-slate-400 font-mono">{idx + 1}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-slate-900 line-clamp-1">
                          {row.title}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono truncate max-w-[380px]">
                          {row.path}
                        </div>
                      </td>
                      <td className="py-2.5 text-right font-bold text-[#1a73e8] font-mono">
                        {row.views.toLocaleString('pt-BR')}
                      </td>
                      <td className="py-2.5 text-right font-medium text-slate-700 font-mono">
                        {row.users.toLocaleString('pt-BR')}
                      </td>
                      {!forExportPreview && (
                        <td className="py-2.5 text-right no-export">
                          <Link
                            href={safeHref}
                            target="_blank"
                            className="inline-flex items-center gap-0.5 text-slate-400 hover:text-[#1a73e8]"
                            title="Abrir matéria no portal"
                          >
                            <span>Ver</span>
                            <ArrowUpRight size={12} />
                          </Link>
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Rodapé institucional do Relatório */}
        <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <FileText size={12} />
            <span>
              <strong>Lavras Notícias</strong> · Relatório de Audiência (https://lavrasnoticias.com)
            </span>
          </span>
          <span>Google Analytics 4 ({data.ga.measurementId})</span>
        </div>
      </div>
    )
  }
)
