'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { formatArticleHtml } from '@/lib/formatArticleHtml'
import { fromBrazilDateTimeLocal, formatBrDateTime, toBrazilDateTimeLocal } from '@/lib/date'
import RichTextEditor from './RichTextEditor'
import {
  ArrowLeft,
  Save,
  Eye,
  CheckCircle2,
  AlertCircle,
  Image as ImageIcon,
  Upload,
  Loader2,
  Cloud,
  CloudOff,
  RotateCcw,
  Trash2,
  Send,
  FileEdit,
  CalendarClock,
  Clock,
} from 'lucide-react'

interface CategoryOption {
  id: string
  name: string
  slug: string
}

interface PostEditorProps {
  initialData?: {
    id?: string
    title?: string
    slug?: string
    excerpt?: string | null
    content?: string
    coverImage?: string | null
    authorName?: string | null
    categoryId?: string | null
    categoryIds?: string[]
    featured?: boolean
    published?: boolean
    publishedAt?: string
  }
  isEditing?: boolean
}

type PublishMode = 'now' | 'schedule' | 'draft'

interface LocalDraftSnapshot {
  title: string
  slug: string
  excerpt: string
  content: string
  coverImage: string
  authorName: string
  selectedCategoryIds: string[]
  featured: boolean
  publishedAt?: string
  publishMode?: PublishMode
  serverDraftId: string | null
  savedAt: string
}

type AutoSaveStatus = 'idle' | 'saving' | 'saved_server' | 'saved_local' | 'offline'

function getNextFullHourBrLocal(): string {
  const nextHourMs = Math.ceil((Date.now() + 30 * 60 * 1000) / 3600000) * 3600000
  return toBrazilDateTimeLocal(new Date(nextHourMs))
}

function getBrazilPresetDateTime(daysAhead: number, hour: number, minute = 0): string {
  const todayBr = toBrazilDateTimeLocal(new Date()).slice(0, 10)
  const midDay = new Date(`${todayBr}T12:00:00-03:00`)
  midDay.setUTCDate(midDay.getUTCDate() + daysAhead)
  const targetDayBr = toBrazilDateTimeLocal(midDay).slice(0, 10)
  return `${targetDayBr}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

function getPlusHoursBrLocal(hours: number): string {
  return toBrazilDateTimeLocal(new Date(Date.now() + hours * 3600000))
}

function resolveInitialPublishMode(
  initialData: PostEditorProps['initialData'],
  isEditing: boolean
): PublishMode {
  if (isEditing && initialData?.published === false) {
    return 'draft'
  }
  if (
    initialData?.published &&
    initialData.publishedAt &&
    new Date(initialData.publishedAt).getTime() > Date.now()
  ) {
    return 'schedule'
  }
  return 'now'
}

export default function PostEditorForm({ initialData = {}, isEditing = false }: PostEditorProps) {
  const router = useRouter()
  const [categories, setCategories] = useState<CategoryOption[]>([])
  const [loading, setLoading] = useState(false)
  const [uploadingCover, setUploadingCover] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [activeTab, setActiveTab] = useState<'edit' | 'preview'>('edit')
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(Boolean(initialData.slug))

  const [draftId, setDraftId] = useState<string | null>(initialData.id || null)
  const [title, setTitle] = useState(initialData.title || '')
  const [slug, setSlug] = useState(initialData.slug || '')
  const [excerpt, setExcerpt] = useState(initialData.excerpt || '')
  const [content, setContent] = useState(initialData.content || '')
  const [coverImage, setCoverImage] = useState(initialData.coverImage || '')
  const [authorName, setAuthorName] = useState(initialData.authorName || 'Redação Lavras Notícias')
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>(
    initialData.categoryIds && initialData.categoryIds.length > 0
      ? initialData.categoryIds
      : initialData.categoryId
      ? [initialData.categoryId]
      : []
  )
  const [featured, setFeatured] = useState(initialData.featured || false)
  const [publishMode, setPublishMode] = useState<PublishMode>(() =>
    resolveInitialPublishMode(initialData, isEditing)
  )
  const [published, setPublished] = useState(initialData.published ?? true)
  const [publishedAt, setPublishedAt] = useState(
    initialData.publishedAt ? toBrazilDateTimeLocal(initialData.publishedAt) : ''
  )
  const [minScheduleDateTime, setMinScheduleDateTime] = useState('')

  const [isOnline, setIsOnline] = useState(true)
  const [autoSaveStatus, setAutoSaveStatus] = useState<AutoSaveStatus>('idle')
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null)
  const [recoveredDraft, setRecoveredDraft] = useState<LocalDraftSnapshot | null>(null)

  const storageKey = `lavras_post_draft_${initialData.id || 'new'}`
  const isMountedRef = useRef(false)
  const isAutoSavingRef = useRef(false)
  const isSubmittingOrDoneRef = useRef(false)
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const wasOfflineRef = useRef(false)
  const autoSavePromiseRef = useRef<Promise<string | null> | null>(null)
  const draftIdRef = useRef<string | null>(initialData.id || null)
  const lastServerSnapshotRef = useRef<string>('')
  const hasUserEditedRef = useRef(false)

  // Pré-preenche data e hora atual de Brasília na criação de um novo artigo (sem causar mismatch SSR)
  useEffect(() => {
    const nowLocal = toBrazilDateTimeLocal(new Date())
    setMinScheduleDateTime(nowLocal)
    if (!initialData.publishedAt) {
      setPublishedAt((prev) => prev || nowLocal)
    }
  }, [initialData.publishedAt])

  // Carrega categorias
  useEffect(() => {
    fetch('/api/admin/categories')
      .then((res) => res.json())
      .then((data: CategoryOption[]) => {
        if (Array.isArray(data)) {
          setCategories(data)
          if (!isEditing) {
            const todas = data.find((c) => c.slug === 'todas-as-noticias')
            if (todas) {
              setSelectedCategoryIds((prev) =>
                prev.length === 0 ? [todas.id] : prev
              )
            }
          }
        }
      })
      .catch(() => {})
  }, [isEditing])

  // Monitora conexão com a internet (online / offline)
  useEffect(() => {
    if (typeof window === 'undefined') return
    setIsOnline(navigator.onLine)

    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => {
      setIsOnline(false)
      setAutoSaveStatus('offline')
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  // Verifica se existe rascunho recuperável salvo localmente (ex.: após queda de conexão)
  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const raw = localStorage.getItem(storageKey)
      if (!raw) return
      const parsed = JSON.parse(raw) as LocalDraftSnapshot
      const hasMeaningfulData =
        Boolean(parsed.title?.trim()) ||
        Boolean(parsed.content?.replace(/<[^>]+>/g, '').trim()) ||
        /<(img|video|iframe)\b/i.test(parsed.content || '')

      if (!hasMeaningfulData) return

      const differsFromInitial =
        !isEditing ||
        parsed.title !== (initialData.title || '') ||
        parsed.content !== (initialData.content || '') ||
        parsed.excerpt !== (initialData.excerpt || '')

      if (differsFromInitial) {
        setRecoveredDraft(parsed)
      }
    } catch {
      // Ignora JSON corrompido
    }
  }, [storageKey, isEditing, initialData.title, initialData.content, initialData.excerpt])

  // Monta payload comum
  const buildPayload = useCallback(
    (targetMode: PublishMode, overridePublishedAt?: string) => {
      const thematicId = selectedCategoryIds.find((id) => {
        const cat = categories.find((c) => c.id === id)
        return cat && cat.slug !== 'todas-as-noticias'
      })
      const effectiveDateStr = overridePublishedAt ?? publishedAt
      return {
        title: title.trim(),
        slug: slug.trim(),
        excerpt,
        content,
        coverImage,
        authorName,
        categoryId: thematicId || selectedCategoryIds[0] || null,
        categoryIds: selectedCategoryIds,
        featured,
        published: targetMode !== 'draft',
        scheduleMode: targetMode,
        ...(effectiveDateStr ? { publishedAt: effectiveDateStr } : {}),
      }
    },
    [title, slug, excerpt, content, coverImage, authorName, selectedCategoryIds, featured, publishedAt, categories]
  )

  // Salva backup instantâneo no navegador (funciona 100% offline)
  useEffect(() => {
    if (!isMountedRef.current) {
      isMountedRef.current = true
      return
    }
    if (loading) return

    hasUserEditedRef.current = true
    const hasSomething =
      Boolean(title.trim()) ||
      Boolean(content.replace(/<[^>]+>/g, '').trim()) ||
      Boolean(excerpt.trim())

    if (!hasSomething) return

    try {
      const snapshot: LocalDraftSnapshot = {
        title,
        slug,
        excerpt,
        content,
        coverImage,
        authorName,
        selectedCategoryIds,
        featured,
        publishedAt,
        publishMode,
        serverDraftId: draftId,
        savedAt: new Date().toISOString(),
      }
      localStorage.setItem(storageKey, JSON.stringify(snapshot))
      if (!navigator.onLine) {
        setAutoSaveStatus('offline')
      } else if (autoSaveStatus === 'idle') {
        setAutoSaveStatus('saved_local')
      }
    } catch {
      // Ignora erro de quota do localStorage
    }
  }, [title, slug, excerpt, content, coverImage, authorName, selectedCategoryIds, featured, publishedAt, publishMode, draftId, storageKey, loading])

  // Função de auto-salvamento de rascunho no servidor (published: false)
  const saveDraftToServer = useCallback(async (): Promise<string | null> => {
    if (isAutoSavingRef.current || isSubmittingOrDoneRef.current) return draftIdRef.current
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setAutoSaveStatus('offline')
      return draftIdRef.current
    }

    // Se o artigo já está publicado ou agendado no servidor e o usuário está apenas editando,
    // não sobrescrevemos para rascunho automaticamente (mantemos backup local até clicar em Salvar).
    if (isEditing && initialData.published) {
      return draftIdRef.current
    }

    const plainTextCheck = content.replace(/<[^>]+>/g, '').trim()
    const hasMedia = /<(img|video|iframe)\b/i.test(content)
    if (title.trim().length < 3 || (!plainTextCheck && !hasMedia)) {
      return draftIdRef.current
    }

    const payload = buildPayload('draft')
    const snapshotJson = JSON.stringify(payload)
    if (snapshotJson === lastServerSnapshotRef.current) {
      return draftIdRef.current
    }

    isAutoSavingRef.current = true
    setAutoSaveStatus('saving')

    const run = async (): Promise<string | null> => {
      try {
        const targetId = draftIdRef.current
        const url = targetId ? `/api/admin/posts/${targetId}` : '/api/admin/posts'
        const method = targetId ? 'PUT' : 'POST'

        let res = await fetch(url, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })

        // Se der conflito de slug no rascunho automático de post novo, ajusta slug automaticamente
        if (res.status === 409 && !targetId) {
          const uniqueSlug = `${payload.slug || 'rascunho'}-${Date.now().toString().slice(-4)}`
          res = await fetch(url, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...payload, slug: uniqueSlug }),
          })
          if (res.ok) {
            setSlug(uniqueSlug)
          }
        }

        if (!res.ok) {
          setAutoSaveStatus('saved_local')
          return draftIdRef.current
        }

        const data = await res.json()
        if (data?.post?.id) {
          const savedId = data.post.id as string
          if (!draftIdRef.current) {
            draftIdRef.current = savedId
            setDraftId(savedId)
            if (typeof window !== 'undefined' && window.location.pathname === '/admin/posts/novo') {
              window.history.replaceState(null, '', `/admin/posts/${savedId}`)
            }
          }
          lastServerSnapshotRef.current = snapshotJson
          setAutoSaveStatus('saved_server')
          setLastSavedAt(
            new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
          )
          return savedId
        }
        return draftIdRef.current
      } catch {
        setAutoSaveStatus('offline')
        return draftIdRef.current
      } finally {
        isAutoSavingRef.current = false
        autoSavePromiseRef.current = null
      }
    }

    const promise = run()
    autoSavePromiseRef.current = promise
    return promise
  }, [isEditing, initialData.published, content, title, buildPayload])

  // Debounce de 3s para salvar rascunho automático no servidor quando estiver online
  useEffect(() => {
    if (!hasUserEditedRef.current || isSubmittingOrDoneRef.current) return
    if (!isOnline) {
      setAutoSaveStatus('offline')
      return
    }
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current)
    }
    autoSaveTimerRef.current = setTimeout(() => {
      saveDraftToServer()
    }, 3000)
    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current)
      }
    }
  }, [title, slug, excerpt, content, coverImage, authorName, selectedCategoryIds, featured, publishedAt, publishMode, isOnline, saveDraftToServer])

  // Quando a internet voltar (offline -> online), sincroniza imediatamente o rascunho local com o servidor
  useEffect(() => {
    if (!isOnline) {
      wasOfflineRef.current = true
      return
    }
    if (wasOfflineRef.current) {
      wasOfflineRef.current = false
      if (hasUserEditedRef.current && !isSubmittingOrDoneRef.current) {
        saveDraftToServer()
      }
    }
  }, [isOnline, saveDraftToServer])

  const handleRestoreDraft = () => {
    if (!recoveredDraft) return
    setTitle(recoveredDraft.title || '')
    setSlug(recoveredDraft.slug || '')
    setExcerpt(recoveredDraft.excerpt || '')
    setContent(recoveredDraft.content || '')
    setCoverImage(recoveredDraft.coverImage || '')
    if (recoveredDraft.authorName) setAuthorName(recoveredDraft.authorName)
    if (Array.isArray(recoveredDraft.selectedCategoryIds) && recoveredDraft.selectedCategoryIds.length > 0) {
      setSelectedCategoryIds(recoveredDraft.selectedCategoryIds)
    }
    setFeatured(Boolean(recoveredDraft.featured))
    if (recoveredDraft.publishedAt) setPublishedAt(recoveredDraft.publishedAt)
    if (recoveredDraft.publishMode) {
      setPublishMode(recoveredDraft.publishMode)
      setPublished(recoveredDraft.publishMode !== 'draft')
    }
    if (recoveredDraft.serverDraftId && !draftIdRef.current) {
      draftIdRef.current = recoveredDraft.serverDraftId
      setDraftId(recoveredDraft.serverDraftId)
    }
    hasUserEditedRef.current = true
    setRecoveredDraft(null)
    setSuccess('Rascunho restaurado com sucesso!')
    setTimeout(() => setSuccess(''), 3000)
  }

  const handleDiscardRecoveredDraft = () => {
    try {
      localStorage.removeItem(storageKey)
    } catch {}
    setRecoveredDraft(null)
  }

  const toggleCategory = (id: string) => {
    setSelectedCategoryIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const handleTitleChange = (val: string) => {
    setTitle(val)
    if (!isEditing && !draftId && !slugManuallyEdited) {
      const generated = val
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)+/g, '')
      setSlug(generated)
    }
  }

  const handleCoverImageUpload = async (file: File | undefined) => {
    if (!file) return
    setUploadingCover(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await fetch('/api/admin/upload', { method: 'POST', body: fd })
      const data = await res.json()
      if (res.ok && data.url) {
        setCoverImage(data.url)
      } else {
        alert(data.error || 'Erro ao enviar imagem de capa')
      }
    } catch {
      alert('Erro de conexão ao enviar foto de capa')
    } finally {
      setUploadingCover(false)
    }
  }

  const handleSelectPublishMode = (mode: PublishMode) => {
    setPublishMode(mode)
    setError('')

    if (mode === 'draft') {
      setPublished(false)
      return
    }

    setPublished(true)
    const nowLocal = toBrazilDateTimeLocal(new Date())
    setMinScheduleDateTime(nowLocal)

    if (mode === 'now') {
      const parsed = fromBrazilDateTimeLocal(publishedAt)
      if (parsed && parsed.getTime() > Date.now()) {
        setPublishedAt(nowLocal)
      }
      return
    }

    if (mode === 'schedule') {
      const parsed = fromBrazilDateTimeLocal(publishedAt)
      if (!parsed || parsed.getTime() <= Date.now()) {
        setPublishedAt(getNextFullHourBrLocal())
      }
    }
  }

  const handlePublishedAtChange = (val: string) => {
    setPublishedAt(val)
    const parsed = fromBrazilDateTimeLocal(val)
    if (parsed && parsed.getTime() > Date.now() && publishMode === 'now') {
      setPublishMode('schedule')
      setPublished(true)
    }
  }

  const submitPost = async (targetMode: PublishMode) => {
    const plainTextCheck = content.replace(/<[^>]+>/g, '').trim()
    const hasMedia = /<(img|video|iframe)\b/i.test(content)
    if (!title.trim()) {
      setError('Informe o título da matéria antes de salvar.')
      return
    }
    if (!plainTextCheck && !hasMedia) {
      setError('Escreva o conteúdo ou adicione mídia antes de salvar.')
      return
    }

    let overridePublishedAt: string | undefined
    if (targetMode === 'schedule') {
      const scheduledDate = fromBrazilDateTimeLocal(publishedAt)
      if (!scheduledDate || scheduledDate.getTime() <= Date.now()) {
        setError(
          'Para agendar a publicação, selecione uma data e hora futura (Horário de Brasília).'
        )
        return
      }
    } else if (targetMode === 'now') {
      const currentParsed = fromBrazilDateTimeLocal(publishedAt)
      if (currentParsed && currentParsed.getTime() > Date.now()) {
        overridePublishedAt = toBrazilDateTimeLocal(new Date())
        setPublishedAt(overridePublishedAt)
      }
    }

    isSubmittingOrDoneRef.current = true
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current)
      autoSaveTimerRef.current = null
    }

    setLoading(true)
    setError('')
    setSuccess('')
    setPublishMode(targetMode)
    setPublished(targetMode !== 'draft')

    try {
      // Aguarda eventual auto-save em andamento para não criar rascunho duplicado / conflito de slug
      if (autoSavePromiseRef.current) {
        await autoSavePromiseRef.current
      }

      const payload = buildPayload(targetMode, overridePublishedAt)
      const targetId = draftIdRef.current || (isEditing ? initialData.id : null)
      const url = targetId ? `/api/admin/posts/${targetId}` : '/api/admin/posts'
      const method = targetId ? 'PUT' : 'POST'

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || 'Erro ao salvar artigo.')
      }

      // Limpa rascunho local após publicar, agendar ou salvar com sucesso
      try {
        localStorage.removeItem(storageKey)
        localStorage.removeItem('lavras_post_draft_new')
      } catch {}

      if (targetMode === 'schedule') {
        const scheduledDate = fromBrazilDateTimeLocal(overridePublishedAt ?? publishedAt)
        const whenLabel = scheduledDate ? formatBrDateTime(scheduledDate) : publishedAt
        setSuccess(`Matéria agendada para ${whenLabel} (Horário de Brasília)!`)
      } else if (targetMode === 'now') {
        setSuccess('Matéria publicada no site com sucesso!')
      } else {
        setSuccess('Rascunho salvo no servidor com sucesso!')
      }

      setTimeout(() => {
        router.push('/admin/posts')
        router.refresh()
      }, 900)
    } catch (err: any) {
      isSubmittingOrDoneRef.current = false
      setLoading(false)
      setError(
        err.message ||
          'Erro de conexão ao salvar. Seus dados continuam salvos localmente neste aparelho.'
      )
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (publishMode === 'schedule') {
      await submitPost('schedule')
      return
    }
    await submitPost('now')
  }

  const parsedScheduleDate = fromBrazilDateTimeLocal(publishedAt)
  const hasMounted = Boolean(minScheduleDateTime)
  const isScheduledDateFuture = Boolean(
    hasMounted && parsedScheduleDate && parsedScheduleDate.getTime() > Date.now()
  )
  const formattedSchedulePreview = parsedScheduleDate
    ? formatBrDateTime(parsedScheduleDate)
    : ''
  const todayAt18Br = hasMounted ? getBrazilPresetDateTime(0, 18, 0) : ''
  const isToday18Future = Boolean(
    hasMounted &&
      fromBrazilDateTimeLocal(todayAt18Br) &&
      fromBrazilDateTimeLocal(todayAt18Br)!.getTime() > Date.now()
  )

  return (
    <form onSubmit={handleSubmit} className="space-y-5 pb-20 md:pb-6">
      {/* Top Header */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0">
          <Link
            href="/admin/posts"
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200 transition-colors shrink-0"
            title="Voltar"
          >
            <ArrowLeft size={18} />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-archivo-black text-xl sm:text-2xl text-editorial-black">
                {isEditing || draftId ? 'Editar Notícia' : 'Nova Notícia'}
              </h1>
              {publishMode === 'draft' && (draftId || isEditing) && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-100 text-amber-800 border border-amber-200">
                  Rascunho
                </span>
              )}
              {publishMode === 'schedule' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-indigo-100 text-indigo-800 border border-indigo-200">
                  <Clock size={11} />
                  <span>
                    Agendado{formattedSchedulePreview ? ` · ${formattedSchedulePreview}` : ''}
                  </span>
                </span>
              )}
              {publishMode === 'now' && isEditing && initialData.published && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800 border border-emerald-200">
                  Publicado
                </span>
              )}
            </div>

            {/* Status do salvamento automático */}
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-archivo">
              {!isOnline || autoSaveStatus === 'offline' ? (
                <span className="inline-flex items-center gap-1 text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md font-semibold">
                  <CloudOff size={12} className="shrink-0" />
                  <span>Sem internet — salvo neste aparelho</span>
                </span>
              ) : autoSaveStatus === 'saving' ? (
                <span className="inline-flex items-center gap-1 text-blue-700 font-medium">
                  <Loader2 size={12} className="animate-spin shrink-0" />
                  <span>Salvando rascunho automático...</span>
                </span>
              ) : autoSaveStatus === 'saved_server' ? (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                  <Cloud size={12} className="shrink-0" />
                  <span>Rascunho salvo automaticamente{lastSavedAt ? ` às ${lastSavedAt}` : ''}</span>
                </span>
              ) : autoSaveStatus === 'saved_local' ? (
                <span className="inline-flex items-center gap-1 text-slate-500 font-medium">
                  <Cloud size={12} className="shrink-0" />
                  <span>Backup local ativo no aparelho</span>
                </span>
              ) : (
                <span className="text-slate-500">
                  Salvamento automático de rascunho ativado
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Desktop Action Buttons */}
        <div className="hidden md:flex items-center gap-2.5 shrink-0">
          <Link
            href="/admin/posts"
            className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors"
          >
            Cancelar
          </Link>

          <button
            type="button"
            disabled={loading}
            onClick={() => submitPost('draft')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors disabled:opacity-50"
          >
            <FileEdit size={14} />
            <span>Salvar Rascunho</span>
          </button>

          {publishMode === 'schedule' ? (
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold uppercase tracking-wider px-5 py-2.5 rounded-lg shadow hover:shadow-md transition-all active:scale-95 disabled:opacity-50"
            >
              <CalendarClock size={15} />
              <span>
                {loading
                  ? 'Agendando...'
                  : isEditing && initialData.published
                  ? 'Atualizar Agendamento'
                  : 'Agendar Publicação'}
              </span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 bg-primary hover:bg-primary-dark text-white text-xs sm:text-sm font-bold uppercase tracking-wider px-5 py-2.5 rounded-lg shadow hover:shadow-md transition-all active:scale-95 disabled:opacity-50"
            >
              <Send size={15} />
              <span>
                {loading
                  ? 'Publicando...'
                  : isEditing && initialData.published && publishMode === 'now'
                  ? 'Atualizar Artigo'
                  : 'Publicar Artigo'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Banner de Recuperação de Rascunho Local */}
      {recoveredDraft && (
        <div className="p-3.5 sm:p-4 bg-blue-50 border border-blue-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <RotateCcw size={18} className="text-primary shrink-0 mt-0.5" />
            <div className="text-xs text-slate-800">
              <p className="font-bold text-primary">
                Rascunho não publicado encontrado neste dispositivo!
              </p>
              <p className="text-slate-600 mt-0.5">
                Salvo automaticamente em{' '}
                {new Date(recoveredDraft.savedAt).toLocaleString('pt-BR', {
                  day: '2-digit',
                  month: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                {recoveredDraft.title ? ` — "${recoveredDraft.title}"` : ''}.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRestoreDraft}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary-dark transition-colors"
            >
              <RotateCcw size={13} />
              <span>Restaurar</span>
            </button>
            <button
              type="button"
              onClick={handleDiscardRecoveredDraft}
              className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-600 text-xs font-semibold hover:bg-slate-50 transition-colors"
            >
              <Trash2 size={13} />
              <span>Descartar</span>
            </button>
          </div>
        </div>
      )}

      {/* Notifications */}
      {error && (
        <div className="p-3.5 sm:p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs flex items-center gap-2">
          <AlertCircle size={16} className="text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="p-3.5 sm:p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs flex items-center gap-2">
          <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
        {/* Left Column (2/3): Content, Excerpt, Toolbar */}
        <div className="lg:col-span-2 space-y-4 sm:space-y-5 min-w-0">
          {/* Title */}
          <div className="bg-white p-3.5 sm:p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <div>
              <label className="block text-xs font-archivo font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Título da Matéria *
              </label>
              <input
                type="text"
                required
                placeholder="Ex: Nova unidade básica de saúde será inaugurada no bairro Lavras"
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                className="w-full text-base sm:text-lg font-source-serif font-bold px-3 py-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-blue-royal focus:ring-1 focus:ring-blue-royal"
              />
            </div>

            {/* Slug */}
            <div>
              <label className="block text-xs font-archivo font-bold uppercase tracking-wider text-slate-500 mb-1">
                Slug (URL amigável) *
              </label>
              <div className="flex items-center text-xs text-slate-400 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 min-w-0">
                <span className="hidden sm:inline shrink-0">lavrasnoticias.com/noticia/</span>
                <input
                  type="text"
                  required
                  value={slug}
                  onChange={(e) => {
                    setSlugManuallyEdited(true)
                    setSlug(e.target.value)
                  }}
                  placeholder="titulo-da-materia"
                  className="flex-1 min-w-0 w-full bg-transparent text-slate-800 font-mono focus:outline-none sm:ml-1 text-base sm:text-xs"
                />
              </div>
            </div>

            {/* Excerpt */}
            <div>
              <label className="block text-xs font-archivo font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Resumo Curto / Subtítulo (1 a 3 linhas na capa)
              </label>
              <textarea
                rows={2}
                placeholder="Escreva apenas 1 ou 2 frases de resumo (o texto completo da matéria vai abaixo no Editor Visual)..."
                value={excerpt}
                onChange={(e) => setExcerpt(e.target.value)}
                className="w-full text-base sm:text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:border-blue-royal resize-y"
              />
            </div>
          </div>

          {/* Visual Rich Text Editor & Preview */}
          <div className="bg-white p-3 sm:p-5 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3 mb-4">
              <div className="flex items-center gap-1.5 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setActiveTab('edit')}
                  className={`flex-1 sm:flex-initial text-xs font-bold uppercase tracking-wider px-3 py-2 sm:py-1.5 rounded transition-colors text-center ${
                    activeTab === 'edit'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 bg-slate-100 sm:bg-transparent hover:bg-slate-100'
                  }`}
                >
                  Editor Visual
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('preview')}
                  className={`flex-1 sm:flex-initial text-xs font-bold uppercase tracking-wider px-3 py-2 sm:py-1.5 rounded transition-colors flex items-center justify-center gap-1.5 ${
                    activeTab === 'preview'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 bg-slate-100 sm:bg-transparent hover:bg-slate-100'
                  }`}
                >
                  <Eye size={13} />
                  <span className="sm:hidden">Prévia</span>
                  <span className="hidden sm:inline">Pré-visualização no Site</span>
                </button>
              </div>
              <span className="hidden md:inline text-[11px] text-slate-500 font-medium">
                Use os botões <strong>Adicionar Foto</strong> e <strong>Adicionar Vídeo</strong> na barra abaixo
              </span>
            </div>

            {activeTab === 'edit' ? (
              <RichTextEditor value={content} onChange={setContent} />
            ) : (
              <div className="p-3.5 sm:p-5 bg-slate-50 border border-slate-200 rounded-lg min-h-[300px] sm:min-h-[380px]">
                <h2 className="font-source-serif font-bold text-xl sm:text-2xl text-editorial-black mb-3">
                  {title || 'Título da Notícia'}
                </h2>
                {excerpt && (
                  <p className="text-slate-600 font-source-serif italic text-sm mb-4">
                    {excerpt}
                  </p>
                )}
                <div
                  className="article-prose"
                  dangerouslySetInnerHTML={{
                    __html: content
                      ? formatArticleHtml(content)
                      : '<p class="text-slate-400 italic">O conteúdo aparecerá formatado aqui...</p>',
                  }}
                />
              </div>
            )}
          </div>
        </div>

        {/* Right Column (1/3): Publishing Settings */}
        <div className="space-y-4 sm:space-y-5 min-w-0">
          {/* Publishing Box */}
          <div className="bg-white p-3.5 sm:p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <h3 className="font-archivo-black text-xs uppercase tracking-wider text-editorial-black border-b border-slate-100 pb-2">
              Publicação & Status
            </h3>

            {/* Multi-Category Checkboxes */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-archivo font-bold uppercase tracking-wider text-slate-700">
                  Editorias / Categorias *
                </label>
                <span className="text-[10px] font-semibold text-primary">
                  {selectedCategoryIds.length} selecionada(s)
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mb-2">
                Marque <strong>Todas as Notícias</strong> + o tema da matéria (pode escolher mais de uma).
              </p>
              <div className="max-h-60 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/70 p-2 space-y-1">
                {categories.map((c) => {
                  const checked = selectedCategoryIds.includes(c.id)
                  const isMaster = c.slug === 'todas-as-noticias'
                  return (
                    <label
                      key={c.id}
                      className={`flex items-center gap-2.5 px-2.5 py-2 sm:py-1.5 rounded cursor-pointer text-xs transition-colors ${
                        checked
                          ? 'bg-primary/10 text-primary font-bold'
                          : 'hover:bg-white text-slate-700 font-medium'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleCategory(c.id)}
                        className="w-4 h-4 rounded border-slate-300 text-primary focus:ring-primary shrink-0"
                      />
                      <span className="truncate">{c.name}</span>
                      {isMaster && (
                        <span className="ml-auto text-[9px] uppercase bg-primary/15 text-primary px-1.5 py-0.5 rounded shrink-0">
                          Geral
                        </span>
                      )}
                    </label>
                  )
                })}
              </div>
            </div>

            {/* Author */}
            <div>
              <label className="block text-xs font-archivo font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Nome do Autor / Assinatura
              </label>
              <input
                type="text"
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="Redação Lavras Notícias"
                className="w-full text-base sm:text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:border-blue-royal"
              />
            </div>

            {/* Quando Publicar (Publicar agora / Agendar / Rascunho) */}
            <div className="pt-2 border-t border-slate-100 space-y-2">
              <label className="block text-xs font-archivo font-bold uppercase tracking-wider text-slate-700">
                Quando publicar?
              </label>
              <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() => handleSelectPublishMode('now')}
                  className={`flex flex-col sm:flex-row items-center justify-center gap-1 px-2 py-2 rounded-md text-[11px] font-bold transition-all ${
                    publishMode === 'now'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-white/80'
                  }`}
                >
                  <Send size={13} className="shrink-0" />
                  <span className="truncate">Publicar agora</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectPublishMode('schedule')}
                  className={`flex flex-col sm:flex-row items-center justify-center gap-1 px-2 py-2 rounded-md text-[11px] font-bold transition-all ${
                    publishMode === 'schedule'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-white/80'
                  }`}
                >
                  <CalendarClock size={13} className="shrink-0" />
                  <span className="truncate">Agendar</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectPublishMode('draft')}
                  className={`flex flex-col sm:flex-row items-center justify-center gap-1 px-2 py-2 rounded-md text-[11px] font-bold transition-all ${
                    publishMode === 'draft'
                      ? 'bg-amber-500 text-slate-950 shadow-sm'
                      : 'text-slate-600 hover:bg-white/80'
                  }`}
                >
                  <FileEdit size={13} className="shrink-0" />
                  <span className="truncate">Rascunho</span>
                </button>
              </div>
            </div>

            {/* Data e Hora de Publicação / Agendamento (Horário de Brasília) */}
            <div
              className={`p-3 rounded-lg border space-y-2 transition-colors ${
                publishMode === 'schedule'
                  ? 'bg-indigo-50/70 border-indigo-200'
                  : 'bg-slate-50 border-slate-200/80'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-archivo font-bold uppercase tracking-wider text-slate-700">
                  {publishMode === 'schedule'
                    ? 'Agendar para (Data e Hora)'
                    : 'Data e Hora da Publicação'}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const nowLocal = toBrazilDateTimeLocal(new Date())
                    setPublishedAt(nowLocal)
                    if (publishMode === 'schedule') {
                      setPublishMode('now')
                      setPublished(true)
                    }
                  }}
                  className="text-[11px] font-bold text-primary hover:underline shrink-0"
                >
                  Usar agora
                </button>
              </div>

              <input
                type="datetime-local"
                min={publishMode === 'schedule' ? minScheduleDateTime : undefined}
                value={publishedAt}
                onChange={(e) => handlePublishedAtChange(e.target.value)}
                className="w-full text-base sm:text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:border-blue-royal bg-white"
              />

              {publishMode === 'schedule' && hasMounted && (
                <>
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setPublishedAt(getPlusHoursBrLocal(1))}
                      className="px-2.5 py-1 rounded-md bg-white border border-indigo-200 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100/70 transition-colors"
                    >
                      +1 hora
                    </button>
                    <button
                      type="button"
                      disabled={!isToday18Future}
                      title={
                        isToday18Future
                          ? 'Agendar para hoje às 18h (Brasília)'
                          : 'O horário de hoje às 18h já passou'
                      }
                      onClick={() => setPublishedAt(todayAt18Br)}
                      className="px-2.5 py-1 rounded-md bg-white border border-indigo-200 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100/70 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Hoje às 18h
                    </button>
                    <button
                      type="button"
                      onClick={() => setPublishedAt(getBrazilPresetDateTime(1, 8, 0))}
                      className="px-2.5 py-1 rounded-md bg-white border border-indigo-200 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100/70 transition-colors"
                    >
                      Amanhã às 08h
                    </button>
                    <button
                      type="button"
                      onClick={() => setPublishedAt(getBrazilPresetDateTime(1, 12, 0))}
                      className="px-2.5 py-1 rounded-md bg-white border border-indigo-200 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100/70 transition-colors"
                    >
                      Amanhã às 12h
                    </button>
                  </div>

                  {isScheduledDateFuture ? (
                    <div className="p-2.5 rounded-md bg-indigo-100/80 border border-indigo-200 text-[11px] text-indigo-950 font-medium leading-relaxed flex items-start gap-2">
                      <CalendarClock size={14} className="text-indigo-700 shrink-0 mt-0.5" />
                      <span>
                        Agendado para <strong>{formattedSchedulePreview}</strong> (Horário de Brasília) — ficará oculto até essa hora e entrará no ar automaticamente.
                      </span>
                    </div>
                  ) : (
                    <div className="p-2.5 rounded-md bg-amber-50 border border-amber-200 text-[11px] text-amber-900 font-medium flex items-start gap-2">
                      <AlertCircle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                      <span>
                        Escolha uma data e hora futura (depois do horário atual) para agendar a publicação.
                      </span>
                    </div>
                  )}
                </>
              )}

              {publishMode === 'now' && (
                <p className="text-[11px] text-slate-500">
                  Horário de Brasília. Ao escolher uma data e hora futura, alterna automaticamente para <strong>Agendar</strong>.
                </p>
              )}

              {publishMode === 'draft' && (
                <p className="text-[11px] text-amber-800 font-medium">
                  Salvo como rascunho invisível aos leitores até você clicar em <strong>Publicar Artigo</strong> ou <strong>Agendar</strong>.
                </p>
              )}
            </div>

            {/* Featured toggle */}
            <div className="pt-2 border-t border-slate-100">
              <label className="flex items-start gap-2.5 cursor-pointer select-none py-1">
                <input
                  type="checkbox"
                  checked={featured}
                  onChange={(e) => setFeatured(e.target.checked)}
                  className="mt-0.5 w-4 h-4 text-primary rounded border-slate-300 focus:ring-primary shrink-0"
                />
                <div>
                  <span className="font-bold text-xs text-editorial-black block">
                    ★ Destaque Principal na Capa (Foto Grande)
                  </span>
                  <span className="text-[11px] text-slate-500 block mt-0.5">
                    {publishMode === 'schedule'
                      ? 'Mantém o destaque atual da capa até o horário agendado e promove esta matéria automaticamente quando entrar no ar.'
                      : 'Coloca esta matéria na foto grande do topo (e move o destaque anterior para Últimas Notícias).'}
                  </span>
                </div>
              </label>
            </div>
          </div>

          {/* Cover Image Box */}
          <div className="bg-white p-3.5 sm:p-5 rounded-xl border border-slate-200 shadow-sm space-y-3">
            <h3 className="font-archivo-black text-xs uppercase tracking-wider text-editorial-black border-b border-slate-100 pb-2">
              Foto de Capa (Card / Destaque)
            </h3>

            <div>
              <label className="block text-xs font-archivo font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Enviar Foto de Capa
              </label>
              <label className="flex items-center justify-center gap-2 w-full cursor-pointer rounded-lg bg-slate-50 border border-dashed border-slate-300 hover:border-primary hover:text-primary px-3 py-3 text-xs font-semibold text-slate-700 transition-colors mb-3">
                {uploadingCover ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Enviando capa...</span>
                  </>
                ) : (
                  <>
                    <Upload size={14} />
                    <span>Selecionar foto do dispositivo</span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                  disabled={uploadingCover}
                  onChange={(e) => {
                    handleCoverImageUpload(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
              </label>

              <label className="block text-xs font-archivo font-bold uppercase tracking-wider text-slate-500 mb-1">
                Ou cole a URL / Caminho
              </label>
              <input
                type="text"
                placeholder="/assets/hero-bairro.jpg ou https://..."
                value={coverImage}
                onChange={(e) => setCoverImage(e.target.value)}
                className="w-full text-base sm:text-xs px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:border-blue-royal"
              />
            </div>

            {/* Preview image */}
            {coverImage ? (
              <div className="rounded-lg overflow-hidden border border-slate-200 aspect-[16/10] bg-slate-100 relative">
                <img src={coverImage} alt="Capa" className="w-full h-full object-cover" />
              </div>
            ) : (
              <div className="p-4 border-2 border-dashed border-slate-200 rounded-lg text-center text-slate-400 text-xs">
                <ImageIcon className="mx-auto text-slate-300 mb-1" size={24} />
                <span>Nenhuma imagem informada</span>
              </div>
            )}

            {/* Quick presets */}
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                Fotos locais e sugestões rápidas:
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { name: 'Lavras Ônibus (Hero)', url: '/assets/hero-bairro.jpg' },
                  { name: 'Teatro Padre Bento', url: '/assets/noticia-documento-6.jpg' },
                  { name: 'Bienal do Livro', url: '/assets/noticia-documento-7.jpg' },
                  { name: 'Qualifica SP / CTMO', url: '/assets/noticia-documento-9.jpg' },
                  { name: 'Sesc Guarulhos', url: '/assets/noticia-documento-10.jpg' },
                ].map((preset, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setCoverImage(preset.url)}
                    className="p-1.5 border border-slate-200 rounded text-[10px] font-semibold text-slate-600 hover:bg-slate-100 truncate text-left"
                  >
                    {preset.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Barra Fixa Mobile no Rodapé para Salvar Rascunho, Agendar ou Publicar facilmente */}
      <div className="md:hidden fixed inset-x-0 bottom-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 px-3 py-2.5 flex items-center gap-2 shadow-[0_-4px_12px_rgba(0,0,0,0.06)]">
        <button
          type="button"
          disabled={loading}
          onClick={() => submitPost('draft')}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-slate-300 bg-slate-50 text-xs font-bold text-slate-700 active:scale-95 transition-all disabled:opacity-50"
        >
          <FileEdit size={14} />
          <span>Rascunho</span>
        </button>

        {publishMode === 'schedule' ? (
          <button
            type="button"
            disabled={loading}
            onClick={() => submitPost('schedule')}
            className="flex-[1.5] inline-flex items-center justify-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold uppercase tracking-wider px-4 py-2.5 rounded-lg shadow active:scale-95 transition-all disabled:opacity-50"
          >
            <CalendarClock size={14} />
            <span>{loading ? 'Agendando...' : 'Agendar'}</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={loading}
            onClick={() => submitPost('now')}
            className="flex-[1.5] inline-flex items-center justify-center gap-1.5 bg-primary hover:bg-primary-dark text-white text-xs font-bold uppercase tracking-wider px-4 py-2.5 rounded-lg shadow active:scale-95 transition-all disabled:opacity-50"
          >
            <Send size={14} />
            <span>{loading ? 'Salvando...' : 'Publicar Agora'}</span>
          </button>
        )}
      </div>
    </form>
  )
}
