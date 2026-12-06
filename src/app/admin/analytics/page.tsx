'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  AlertCircle,
  BarChart3,
  Camera,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileDown,
  Image as ImageIcon,
  Loader2,
  Mail,
  Maximize2,
  Printer,
  RefreshCw,
  Save,
  Send,
  Settings2,
  X,
} from 'lucide-react'
import {
  captureEmbeddedAreaScreenshot,
  downloadCapturedImageAsPdf,
  downloadCapturedImageAsPng,
  type CapturedReportImage,
} from '@/lib/analytics-export'

const FALLBACK_EMBED_URL =
  'https://lookerstudio.google.com/embed/reporting/cbcf94e6-473f-4cf3-abca-a5f93ef33aa4/page/kIV1C'

interface SeoAnalyticsSettings {
  gaMeasurementId: string
  gaPropertyId: string
  lookerStudioEmbedUrl: string
  reportRecipientEmail: string
  reportFrequency: 'biweekly' | 'monthly'
}

export default function AnalyticsPage() {
  const [settings, setSettings] = useState<SeoAnalyticsSettings | null>(null)
  const [userRole, setUserRole] = useState<string>('ADMIN')
  const [loading, setLoading] = useState(true)

  const [embedUrl, setEmbedUrl] = useState(FALLBACK_EMBED_URL)
  const [draftEmbedUrl, setDraftEmbedUrl] = useState(FALLBACK_EMBED_URL)
  const [iframeKey, setIframeKey] = useState(0)
  const [iframeHeightMode, setIframeHeightMode] = useState<'default' | 'expanded'>('default')

  const [showConfigPanel, setShowConfigPanel] = useState(false)
  const [savingEmbedUrl, setSavingEmbedUrl] = useState(false)
  const [configFeedback, setConfigFeedback] = useState<{ ok: boolean; msg: string } | null>(null)

  const [capturingAction, setCapturingAction] = useState<'preview' | 'pdf' | 'png' | null>(null)
  const [capturedImage, setCapturedImage] = useState<CapturedReportImage | null>(null)
  const [showPreviewModal, setShowPreviewModal] = useState(false)
  const [previewFormat, setPreviewFormat] = useState<'pdf' | 'png'>('pdf')
  const [captureFeedback, setCaptureFeedback] = useState<{ ok: boolean; msg: string } | null>(null)

  const [sendingEmail, setSendingEmail] = useState(false)
  const [emailStatus, setEmailStatus] = useState<{ ok: boolean; msg: string } | null>(null)

  const embedContainerRef = useRef<HTMLDivElement | null>(null)

  const loadSettings = useCallback(async () => {
    setLoading(true)
    try {
      const [settingsRes, profileRes] = await Promise.all([
        fetch('/api/admin/settings', { cache: 'no-store' }),
        fetch('/api/admin/profile', { cache: 'no-store' }),
      ])

      if (settingsRes.ok) {
        const data: SeoAnalyticsSettings = await settingsRes.json()
        setSettings(data)
        const resolvedUrl = data.lookerStudioEmbedUrl?.trim() || FALLBACK_EMBED_URL
        setEmbedUrl(resolvedUrl)
        setDraftEmbedUrl(resolvedUrl)
      }

      if (profileRes.ok) {
        const profileData = await profileRes.json()
        if (profileData?.user?.role) {
          setUserRole(profileData.user.role)
        }
      }
    } catch (error) {
      console.error('Erro ao carregar configurações do Analytics:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadSettings()
  }, [loadSettings])

  const fullReportUrl = useMemo(() => {
    if (!embedUrl) return 'https://lookerstudio.google.com/'
    return embedUrl.replace('/embed/', '/')
  }, [embedUrl])

  function getExportFileName() {
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
    return `lavrasnoticias-analytics-${today}`
  }

  function formatCapturedAtLabel(iso: string) {
    return new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })
  }

  function mapCaptureErrorMessage(err: unknown): string {
    if (err instanceof Error) {
      if (err.message === 'UNSUPPORTED_CAPTURE') {
        return 'Este navegador ou dispositivo móvel não suporta captura direta da guia para print. Utilize um computador (Chrome/Edge) ou abra o relatório em tela cheia para exportar direto pelo Google.'
      }
      if (err.name === 'NotAllowedError' || err.name === 'AbortError') {
        return 'Captura cancelada. Para gerar a pré-visualização, PDF ou imagem do relatório real do Google, clique novamente e selecione "Esta guia" no navegador.'
      }
      if (err.message) return err.message
    }
    return 'Não foi possível capturar o painel embutido no momento. Tente usar Imprimir (A4) ou abrir o relatório em tela cheia.'
  }

  async function runCapture(action: 'preview' | 'pdf' | 'png') {
    if (!embedContainerRef.current) return

    setCapturingAction(action)
    setCaptureFeedback(null)

    try {
      const captured = await captureEmbeddedAreaScreenshot(embedContainerRef.current)
      setCapturedImage(captured)

      const fileName = getExportFileName()

      if (action === 'preview') {
        setPreviewFormat('pdf')
        setShowPreviewModal(true)
        return
      }

      if (action === 'png') {
        downloadCapturedImageAsPng(captured, fileName)
        setCaptureFeedback({
          ok: true,
          msg: `Imagem real do painel exportada com sucesso (${fileName}.png)!`,
        })
        return
      }

      downloadCapturedImageAsPdf(captured, fileName, {
        title: 'Lavras Notícias — Google Analytics 4',
        domain: 'lavrasnoticias.com',
        capturedAtLabel: formatCapturedAtLabel(captured.capturedAt),
      })
      setCaptureFeedback({
        ok: true,
        msg: `Relatório PDF real exportado com sucesso (${fileName}.pdf)!`,
      })
    } catch (error) {
      setCaptureFeedback({
        ok: false,
        msg: mapCaptureErrorMessage(error),
      })
    } finally {
      setCapturingAction(null)
    }
  }

  function handleDownloadFromModal(format: 'pdf' | 'png') {
    if (!capturedImage) return
    const fileName = getExportFileName()
    if (format === 'png') {
      downloadCapturedImageAsPng(capturedImage, fileName)
      setCaptureFeedback({
        ok: true,
        msg: `Imagem salva com sucesso (${fileName}.png)!`,
      })
    } else {
      downloadCapturedImageAsPdf(capturedImage, fileName, {
        title: 'Lavras Notícias — Google Analytics 4',
        domain: 'lavrasnoticias.com',
        capturedAtLabel: formatCapturedAtLabel(capturedImage.capturedAt),
      })
      setCaptureFeedback({
        ok: true,
        msg: `Relatório PDF salvo com sucesso (${fileName}.pdf)!`,
      })
    }
  }

  async function handleSaveEmbedUrl(e: React.FormEvent) {
    e.preventDefault()
    setSavingEmbedUrl(true)
    setConfigFeedback(null)

    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lookerStudioEmbedUrl: draftEmbedUrl }),
      })

      const json = await res.json()
      if (!res.ok) {
        setConfigFeedback({
          ok: false,
          msg: json.error || 'Não foi possível salvar a URL de incorporação.',
        })
        return
      }

      const nextUrl = json.settings?.lookerStudioEmbedUrl?.trim() || FALLBACK_EMBED_URL
      setEmbedUrl(nextUrl)
      setDraftEmbedUrl(nextUrl)
      setIframeKey((k) => k + 1)
      setConfigFeedback({
        ok: true,
        msg: 'URL do painel oficial atualizada e aplicada ao visualizador!',
      })
    } catch {
      setConfigFeedback({
        ok: false,
        msg: 'Falha de comunicação ao salvar a URL de incorporação.',
      })
    } finally {
      setSavingEmbedUrl(false)
    }
  }

  async function handleSendEmail() {
    setSendingEmail(true)
    setEmailStatus(null)
    try {
      const res = await fetch('/api/analytics/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          frequency: settings?.reportFrequency || 'monthly',
          force: true,
        }),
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

  const isAdmin = userRole === 'ADMIN'

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      {/* Cabeçalho e Barra de Ações */}
      <div className="no-print bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex flex-wrap items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Google Analytics 4 · lavrasnoticias.com</span>
              <span className="text-emerald-950 font-mono font-bold">
                {settings?.gaMeasurementId || 'G-N6DSK7ZNSL'}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl md:text-3xl font-archivo-black text-slate-900 tracking-tight flex items-center gap-2.5">
              <BarChart3 className="w-7 h-7 text-primary shrink-0" />
              Google Analytics (Painel Oficial Embutido)
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 max-w-3xl">
              Visualização direta e oficial do relatório do Google Analytics via Looker Studio para{' '}
              <strong>lavrasnoticias.com</strong>, com captura da tela real para{' '}
              <strong>pré-visualização</strong> e download em <strong>PDF</strong> ou{' '}
              <strong>Imagem (PNG)</strong>.
            </p>
          </div>

          {/* Ações */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIframeKey((k) => k + 1)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
            >
              <RefreshCw size={14} />
              <span>Recarregar Painel</span>
            </button>

            <button
              type="button"
              disabled={capturingAction !== null || loading}
              onClick={() => runCapture('preview')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
            >
              {capturingAction === 'preview' ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Eye size={14} />
              )}
              <span>Pré-visualizar Exportação</span>
            </button>

            <button
              type="button"
              disabled={capturingAction !== null || loading}
              onClick={() => runCapture('pdf')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
            >
              {capturingAction === 'pdf' ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <FileDown size={14} />
              )}
              <span>Exportar PDF</span>
            </button>

            <button
              type="button"
              disabled={capturingAction !== null || loading}
              onClick={() => runCapture('png')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
            >
              {capturingAction === 'png' ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <ImageIcon size={14} />
              )}
              <span>Exportar Imagem</span>
            </button>

            <a
              href={fullReportUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 transition-colors"
            >
              <Maximize2 size={13} />
              <span>Abrir em Tela Cheia</span>
            </a>

            <a
              href="https://analytics.google.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 transition-colors"
            >
              <span>Abrir GA4</span>
              <ExternalLink size={12} />
            </a>

            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setConfigFeedback(null)
                  setShowConfigPanel((prev) => !prev)
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  showConfigPanel
                    ? 'border-primary bg-red-50 text-primary'
                    : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
                }`}
              >
                <Settings2 size={13} />
                <span>Configurar Embed</span>
              </button>
            )}
          </div>
        </div>

        {/* Painel retrátil de configuração da URL do Looker Studio */}
        {showConfigPanel && isAdmin && (
          <form
            onSubmit={handleSaveEmbedUrl}
            className="pt-4 border-t border-slate-200 space-y-3 bg-slate-50/70 rounded-xl p-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Link Oficial de Incorporação (Google Looker Studio)
                </h2>
                <p className="text-xs text-slate-500">
                  Cole a URL de incorporação ou o código <code className="bg-slate-200/80 px-1 rounded">&lt;iframe&gt;</code> completo gerado no Looker Studio.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowConfigPanel(false)}
                className="text-slate-400 hover:text-slate-700 self-end sm:self-auto cursor-pointer p-1"
                aria-label="Fechar configuração"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                required
                value={draftEmbedUrl}
                onChange={(e) => setDraftEmbedUrl(e.target.value)}
                placeholder="https://lookerstudio.google.com/embed/reporting/..."
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs sm:text-sm font-mono focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
              <button
                type="submit"
                disabled={savingEmbedUrl}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary hover:bg-primary/90 disabled:opacity-60 text-white px-5 py-2.5 text-xs font-bold transition-colors cursor-pointer shrink-0"
              >
                {savingEmbedUrl ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Save size={14} />
                )}
                <span>Salvar URL do Painel</span>
              </button>
            </div>

            <div className="text-[11px] text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
              <span>• No Looker Studio: <strong>Arquivo → Incorporar relatório → Ativar incorporação</strong></span>
              <span>• Compartilhamento: <strong>Qualquer pessoa com o link pode ver</strong></span>
              <span>• Fonte GA4: <strong>Credenciais do proprietário</strong></span>
            </div>

            {configFeedback && (
              <div
                className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
                  configFeedback.ok
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-red-50 text-red-800 border border-red-200'
                }`}
              >
                {configFeedback.ok ? (
                  <CheckCircle2 size={15} className="shrink-0" />
                ) : (
                  <AlertCircle size={15} className="shrink-0" />
                )}
                <span>{configFeedback.msg}</span>
              </div>
            )}
          </form>
        )}

        {/* Feedback da captura / exportação */}
        {captureFeedback && (
          <div
            className={`p-3 rounded-xl text-xs flex items-center justify-between gap-2 ${
              captureFeedback.ok
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-amber-50 text-amber-900 border border-amber-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {captureFeedback.ok ? (
                <CheckCircle2 size={15} className="shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle size={15} className="shrink-0 text-amber-600" />
              )}
              <span>{captureFeedback.msg}</span>
            </div>
            <button
              type="button"
              onClick={() => setCaptureFeedback(null)}
              className="text-slate-400 hover:text-slate-700 cursor-pointer p-0.5"
              aria-label="Fechar aviso"
            >
              <X size={14} />
            </button>
          </div>
        )}
      </div>

      {/* Controles de Altura do Quadro */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1">
        <p className="text-xs text-slate-500 flex items-center gap-1.5">
          <Camera size={14} className="text-slate-400 shrink-0" />
          <span>
            Ao clicar em <strong>Pré-visualizar</strong> ou <strong>Exportar</strong>, confirme a guia atual no navegador para gerar a imagem/PDF exato do relatório exibido abaixo.
          </span>
        </p>

        <div className="inline-flex p-1 rounded-xl bg-slate-200/70 border border-slate-200 text-xs font-semibold self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setIframeHeightMode('default')}
            className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
              iframeHeightMode === 'default'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Altura Padrão (780px)
          </button>
          <button
            type="button"
            onClick={() => setIframeHeightMode('expanded')}
            className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
              iframeHeightMode === 'expanded'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Expandido (1050px)
          </button>
        </div>
      </div>

      {/* Área Principal Capturável: Iframe Real do Google Looker Studio */}
      <div
        ref={embedContainerRef}
        className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
      >
        {/* Faixa de identificação do domínio */}
        <div className="bg-slate-900 text-white px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs sm:text-sm">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-400" />
            <strong className="font-archivo-black tracking-wide">lavrasnoticias.com</strong>
            <span className="text-slate-400">·</span>
            <span className="text-slate-300 text-xs">
              Relatório Oficial Google Analytics 4 (Looker Studio)
            </span>
          </div>
          <span className="text-[11px] font-mono text-slate-300">
            {settings?.gaMeasurementId || 'G-N6DSK7ZNSL'}
          </span>
        </div>

        {loading ? (
          <div className="h-[620px] sm:h-[780px] flex flex-col items-center justify-center gap-3 text-slate-400">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
            <p className="text-sm font-medium">Carregando painel oficial do Google Analytics...</p>
          </div>
        ) : (
          <iframe
            key={`${embedUrl}-${iframeKey}`}
            src={embedUrl}
            title="Google Analytics 4 — Lavras Notícias (Looker Studio)"
            className={`w-full border-0 bg-white block transition-all ${
              iframeHeightMode === 'expanded'
                ? 'h-[760px] sm:h-[1050px]'
                : 'h-[620px] sm:h-[780px]'
            }`}
            allowFullScreen
            sandbox="allow-storage-access-by-user-activation allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          />
        )}
      </div>

      {/* Barra Compacta de Envio Periódico por E-mail */}
      <div className="no-print bg-slate-900 rounded-2xl p-5 sm:p-6 text-white shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-300">
              <Mail size={14} />
              <span>Envio Automático por E-mail</span>
            </div>
            <h3 className="text-base sm:text-lg font-archivo-black tracking-tight">
              Disparar Resumo Executivo por E-mail
            </h3>
            <p className="text-xs text-slate-300 max-w-xl">
              Envia o relatório HTML consolidado para a caixa de entrada configurada.
              {settings?.reportRecipientEmail && (
                <>
                  {' '}
                  Destinatário: <strong>{settings.reportRecipientEmail}</strong>.
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleSendEmail}
              disabled={sendingEmail}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-primary hover:bg-primary/90 text-white transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Send size={14} className={sendingEmail ? 'animate-pulse' : ''} />
              <span>{sendingEmail ? 'Enviando...' : 'Disparar Relatório Agora'}</span>
            </button>

            <Link
              href="/api/analytics/report?format=html"
              target="_blank"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 text-white transition-colors border border-white/20"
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

      {/* Modal de Pré-visualização Real (Captura da Tela Embutida) */}
      {showPreviewModal && capturedImage && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex flex-col"
          role="dialog"
          aria-modal="true"
          aria-label="Pré-visualização da Exportação"
        >
          {/* Barra Superior do Modal */}
          <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <Eye size={18} />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-archivo-black text-slate-900">
                  Pré-visualização da Exportação
                </h2>
                <p className="text-[11px] text-slate-500">
                  Captura real realizada em {formatCapturedAtLabel(capturedImage.capturedAt)} ({capturedImage.width} × {capturedImage.height}px)
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex p-0.5 rounded-lg bg-slate-100 border border-slate-200 text-xs font-semibold mr-1">
                <button
                  type="button"
                  onClick={() => setPreviewFormat('pdf')}
                  className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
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
                  className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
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
                disabled={capturingAction !== null}
                onClick={() => runCapture('preview')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {capturingAction === 'preview' ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Camera size={14} />
                )}
                <span>Recapturar Agora</span>
              </button>

              <button
                type="button"
                onClick={() => handleDownloadFromModal('pdf')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white transition-colors cursor-pointer"
              >
                <Download size={14} />
                <span>Baixar PDF (A4)</span>
              </button>

              <button
                type="button"
                onClick={() => handleDownloadFromModal('png')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white transition-colors cursor-pointer"
              >
                <ImageIcon size={14} />
                <span>Baixar Imagem (PNG)</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer"
              >
                <Printer size={14} />
                <span>Imprimir</span>
              </button>

              <button
                type="button"
                onClick={() => setShowPreviewModal(false)}
                aria-label="Fechar pré-visualização"
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Área Rolável com Moldura Fiel ao Formato Selecionado */}
          <div className="flex-1 overflow-auto p-4 sm:p-8 flex items-start justify-center">
            {previewFormat === 'pdf' ? (
              <div className="bg-white rounded-xl shadow-2xl border border-slate-200 p-6 sm:p-8 w-full max-w-[980px] space-y-4">
                <div className="border-b border-slate-200 pb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-slate-900 text-base">
                      Lavras Notícias — Google Analytics 4
                    </h3>
                    <p className="text-xs text-slate-500">
                      lavrasnoticias.com • Capturado em {formatCapturedAtLabel(capturedImage.capturedAt)}
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold bg-slate-100 text-slate-600 px-2.5 py-1 rounded-md">
                    Folha A4 ({capturedImage.width > capturedImage.height * 1.1 ? 'Paisagem' : 'Retrato'})
                  </span>
                </div>
                <img
                  src={capturedImage.dataUrl}
                  alt="Pré-visualização da captura real do Google Analytics"
                  className="w-full h-auto rounded-lg border border-slate-200 block"
                />
              </div>
            ) : (
              <div className="bg-white rounded-xl shadow-2xl border border-slate-200 p-3 w-full max-w-[1040px]">
                <img
                  src={capturedImage.dataUrl}
                  alt="Pré-visualização da imagem PNG do Google Analytics"
                  className="w-full h-auto rounded-lg block"
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
