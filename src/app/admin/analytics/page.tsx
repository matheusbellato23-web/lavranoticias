'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  Calendar,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileDown,
  Image as ImageIcon,
  Loader2,
  Mail,
  Printer,
  RefreshCw,
  Send,
  X,
} from 'lucide-react'
import {
  AnalyticsExportSheet,
  type AnalyticsDashboardData,
  type Ga4MetricKey,
} from '@/components/admin/AnalyticsExportSheet'
import { exportElementToPdf, exportElementToPng } from '@/lib/analytics-export'

type PeriodOption = '7' | '15' | '28' | '30' | '90'

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [period, setPeriod] = useState<PeriodOption>('28')
  const [activeMetric, setActiveMetric] = useState<Ga4MetricKey>('activeUsers')
  const [viewMode, setViewMode] = useState<'ga4_home' | 'looker'>('ga4_home')

  const [showPreviewModal, setShowPreviewModal] = useState(false)
  const [previewFormat, setPreviewFormat] = useState<'pdf' | 'png'>('pdf')
  const [exportingType, setExportingType] = useState<'pdf' | 'png' | null>(null)
  const [exportFeedback, setExportFeedback] = useState<{ ok: boolean; msg: string } | null>(null)

  const [sendingEmail, setSendingEmail] = useState(false)
  const [emailStatus, setEmailStatus] = useState<{ ok: boolean; msg: string } | null>(null)

  const liveSheetRef = useRef<HTMLDivElement | null>(null)
  const previewSheetRef = useRef<HTMLDivElement | null>(null)

  async function loadData(selectedPeriod: PeriodOption = period) {
    setLoading(true)
    try {
      const res = await fetch(`/api/analytics/dashboard?period=${selectedPeriod}`)
      const json = await res.json()
      if (json.ok) {
        setData(json)
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData(period)
  }, [period])

  function getExportFileName() {
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
    return `lavras-noticias-analytics-${period}d-${today}`
  }

  async function handleExport(format: 'pdf' | 'png', fromPreviewModal = false) {
    const targetEl = fromPreviewModal
      ? previewSheetRef.current
      : liveSheetRef.current || previewSheetRef.current
    if (!targetEl) return

    setExportingType(format)
    setExportFeedback(null)
    try {
      const fileName = getExportFileName()
      if (format === 'png') {
        await exportElementToPng(targetEl, fileName)
        setExportFeedback({
          ok: true,
          msg: `Imagem exportada com sucesso (${fileName}.png)!`,
        })
      } else {
        await exportElementToPdf(targetEl, fileName)
        setExportFeedback({
          ok: true,
          msg: `Relatório PDF exportado com sucesso (${fileName}.pdf)!`,
        })
      }
    } catch (err) {
      console.error('Export error:', err)
      setExportFeedback({
        ok: false,
        msg: 'Não foi possível gerar o arquivo. Tente usar a opção Imprimir (A4).',
      })
    } finally {
      setExportingType(null)
    }
  }

  async function handleSendEmail() {
    setSendingEmail(true)
    setEmailStatus(null)
    try {
      const freq = period === '15' ? 'biweekly' : 'monthly'
      const res = await fetch('/api/analytics/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ frequency: freq, force: true }),
      })
      const json = await res.json()
      if (json.success) {
        setEmailStatus({
          ok: true,
          msg: `Relatório enviado com sucesso para ${json.recipientEmail || 'o destinatário cadastrado'}!`,
        })
      } else {
        setEmailStatus({
          ok: false,
          msg: json.dispatch?.reason || 'Não foi possível disparar o e-mail no momento.',
        })
      }
    } catch {
      setEmailStatus({ ok: false, msg: 'Falha na comunicação ao enviar e-mail.' })
    } finally {
      setSendingEmail(false)
    }
  }

  const hasLookerEmbed = Boolean(data?.ga.lookerStudioEmbedUrl)

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Barra Superior Executiva (ocultada na impressão) */}
      <div className="no-print bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Google Analytics 4 Ativo</span>
              <span className="text-emerald-900 font-mono font-bold">
                {data?.ga.measurementId || 'G-N6DSK7ZNSL'}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl md:text-3xl font-archivo-black text-slate-900 tracking-tight">
              Google Analytics &amp; Exportação de Relatórios
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 max-w-2xl">
              Visualização da tela inicial do Google Analytics para{' '}
              <strong>Lavras Notícias</strong> com pré-visualização e exportação direta em{' '}
              <strong>PDF</strong> e <strong>Imagem (PNG)</strong>.
            </p>
          </div>

          {/* Ações de Atualização e Exportação */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => loadData(period)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors disabled:opacity-50"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              <span>Atualizar</span>
            </button>

            <button
              type="button"
              disabled={!data || loading}
              onClick={() => {
                setPreviewFormat('pdf')
                setShowPreviewModal(true)
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white transition-colors shadow-sm disabled:opacity-50"
            >
              <Eye size={14} />
              <span>Pré-visualizar Exportação</span>
            </button>

            <button
              type="button"
              disabled={!data || loading || exportingType !== null}
              onClick={() => handleExport('pdf', false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white transition-colors shadow-sm disabled:opacity-50"
            >
              {exportingType === 'pdf' ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <FileDown size={14} />
              )}
              <span>Exportar PDF</span>
            </button>

            <button
              type="button"
              disabled={!data || loading || exportingType !== null}
              onClick={() => handleExport('png', false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white transition-colors shadow-sm disabled:opacity-50"
            >
              {exportingType === 'png' ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <ImageIcon size={14} />
              )}
              <span>Exportar Imagem</span>
            </button>

            <a
              href="https://analytics.google.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 transition-colors"
            >
              <span>Abrir GA4</span>
              <ExternalLink size={12} />
            </a>
          </div>
        </div>

        {/* Barra de Período + Alternador Looker Studio (se configurado) */}
        <div className="pt-4 border-t border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 uppercase tracking-wider mr-1">
              <Calendar size={14} className="text-slate-400" />
              Período:
            </span>
            <div className="inline-flex flex-wrap p-1 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold gap-1">
              {(
                [
                  { id: '7', label: '7 dias' },
                  { id: '15', label: '15 dias' },
                  { id: '28', label: '28 dias (GA4)' },
                  { id: '30', label: '30 dias' },
                  { id: '90', label: '90 dias' },
                ] as Array<{ id: PeriodOption; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPeriod(opt.id)}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    period === opt.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {hasLookerEmbed && (
            <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold self-start md:self-auto">
              <button
                type="button"
                onClick={() => setViewMode('ga4_home')}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  viewMode === 'ga4_home'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tela Inicial GA4
              </button>
              <button
                type="button"
                onClick={() => setViewMode('looker')}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  viewMode === 'looker'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Painel Looker Studio
              </button>
            </div>
          )}
        </div>

        {exportFeedback && (
          <div
            className={`p-3 rounded-xl text-xs flex items-center justify-between gap-2 ${
              exportFeedback.ok
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-amber-50 text-amber-800 border border-amber-200'
            }`}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 size={15} className="shrink-0" />
              <span>{exportFeedback.msg}</span>
            </div>
            <button
              type="button"
              onClick={() => setExportFeedback(null)}
              className="text-slate-400 hover:text-slate-700"
            >
              <X size={14} />
            </button>
          </div>
        )}
      </div>

      {/* Conteúdo Principal: Tela Inicial GA4 Embutida ou Looker Studio */}
      {loading && !data ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-400">
          Carregando painel do Google Analytics...
        </div>
      ) : viewMode === 'looker' && hasLookerEmbed ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-4 shadow-sm">
          <iframe
            src={data?.ga.lookerStudioEmbedUrl}
            title="Relatório Google Analytics — Looker Studio"
            className="w-full min-h-[680px] rounded-xl border border-slate-200"
            allowFullScreen
            sandbox="allow-storage-access-by-user-activation allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          />
        </div>
      ) : (
        data && (
          <AnalyticsExportSheet
            ref={liveSheetRef}
            data={data}
            activeMetric={activeMetric}
            onSelectMetric={setActiveMetric}
          />
        )
      )}

      {/* Disparo de Relatório Periódico por E-mail (ocultado na impressão) */}
      <div className="no-print bg-gradient-to-br from-slate-900 to-slate-800 rounded-2xl p-6 md:p-8 text-white shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-blue-300">
              <Mail size={14} />
              <span>Envio de Relatório Periódico</span>
            </div>
            <h3 className="text-xl font-archivo-black tracking-tight">
              Entregar Relatório Executivo por E-mail
            </h3>
            <p className="text-xs text-slate-300 max-w-xl leading-relaxed">
              Dispara o relatório consolidado de audiência formatado em HTML diretamente para a caixa de entrada cadastrada.
              {data?.reporting.recipientEmail && (
                <>
                  {' '}
                  Destinatário configurado: <strong>{data.reporting.recipientEmail}</strong>.
                </>
              )}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <button
              type="button"
              onClick={handleSendEmail}
              disabled={sendingEmail}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-xs font-bold bg-primary hover:bg-blue-600 text-white transition-colors shadow-sm disabled:opacity-50"
            >
              <Send size={14} className={sendingEmail ? 'animate-pulse' : ''} />
              <span>{sendingEmail ? 'Enviando...' : 'Disparar Relatório Agora'}</span>
            </button>

            <Link
              href="/api/analytics/report?format=html"
              target="_blank"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 text-white transition-colors border border-white/20"
            >
              <Printer size={14} />
              <span>Pré-visualizar HTML</span>
            </Link>
          </div>
        </div>

        {emailStatus && (
          <div
            className={`mt-4 p-3 rounded-xl text-xs flex items-center gap-2 ${
              emailStatus.ok
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
            }`}
          >
            {emailStatus.ok ? <CheckCircle2 size={15} /> : <Mail size={15} />}
            <span>{emailStatus.msg}</span>
          </div>
        )}
      </div>

      {/* Modal de Pré-visualização da Exportação (PDF A4 / Imagem PNG) */}
      {showPreviewModal && data && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-sm flex flex-col"
          role="dialog"
          aria-modal="true"
          aria-label="Pré-visualização da Exportação"
        >
          {/* Cabeçalho Fixo do Modal */}
          <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#1a73e8] flex items-center justify-center shrink-0">
                <Eye size={17} />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-archivo-black text-slate-900">
                  Pré-visualização da Exportação
                </h2>
                <p className="text-[11px] text-slate-500">
                  Confira exatamente como o relatório será salvo antes de baixar
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Alternador Visual PDF / PNG */}
              <div className="inline-flex p-0.5 rounded-lg bg-slate-100 border border-slate-200 text-xs font-semibold mr-1">
                <button
                  type="button"
                  onClick={() => setPreviewFormat('pdf')}
                  className={`px-2.5 py-1 rounded-md transition-all ${
                    previewFormat === 'pdf'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  PDF (A4)
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewFormat('png')}
                  className={`px-2.5 py-1 rounded-md transition-all ${
                    previewFormat === 'png'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Imagem (PNG)
                </button>
              </div>

              <button
                type="button"
                disabled={exportingType !== null}
                onClick={() => handleExport('pdf', true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white transition-colors disabled:opacity-50"
              >
                {exportingType === 'pdf' ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Download size={14} />
                )}
                <span>Baixar PDF</span>
              </button>

              <button
                type="button"
                disabled={exportingType !== null}
                onClick={() => handleExport('png', true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-50"
              >
                {exportingType === 'png' ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <ImageIcon size={14} />
                )}
                <span>Baixar Imagem (PNG)</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 transition-colors"
              >
                <Printer size={14} />
                <span>Imprimir</span>
              </button>

              <button
                type="button"
                onClick={() => setShowPreviewModal(false)}
                aria-label="Fechar pré-visualização"
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Corpo Rolável com Moldura A4 / PNG */}
          <div className="flex-1 overflow-auto p-4 sm:p-8">
            <div
              className={`mx-auto transition-all ${
                previewFormat === 'pdf'
                  ? 'w-[860px] bg-white shadow-2xl ring-1 ring-white/20 rounded-xl'
                  : 'w-[920px] bg-white shadow-2xl ring-1 ring-white/20 rounded-xl'
              }`}
            >
              <AnalyticsExportSheet
                ref={previewSheetRef}
                data={data}
                activeMetric={activeMetric}
                forExportPreview
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
