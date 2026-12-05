'use client'

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Loader2,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  User as UserIcon,
  UserCog,
  Users,
  X,
} from 'lucide-react'
import { formatBrDate } from '@/lib/date'

interface AdminUser {
  id: string
  email: string
  name: string | null
  role: string
  createdAt: string
  updatedAt: string
  _count?: {
    posts: number
  }
}

type TabKey = 'profile' | 'team'

function getInitials(name: string | null | undefined, email: string): string {
  const source = (name || email || 'AD').trim()
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}

function getRoleLabel(role: string): string {
  return role === 'ADMIN' ? 'Administrador' : 'Editor'
}

function generateSecurePassword(): string {
  const digits = Math.floor(1000 + Math.random() * 9000)
  return `Lavras#${digits}`
}

function UsersManagementContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const tabParam = searchParams.get('tab')

  const [loading, setLoading] = useState(true)
  const [users, setUsers] = useState<AdminUser[]>([])
  const [currentUserId, setCurrentUserId] = useState<string>('')
  const [currentUserRole, setCurrentUserRole] = useState<string>('ADMIN')
  const [activeTab, setActiveTab] = useState<TabKey>('profile')
  const initializedTabRef = useRef(false)

  // Feedback global
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  )

  // Formulário Meu Perfil
  const [profileName, setProfileName] = useState('')
  const [profileEmail, setProfileEmail] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)

  // Formulário Alterar Senha
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showCurrentPwd, setShowCurrentPwd] = useState(false)
  const [showNewPwd, setShowNewPwd] = useState(false)
  const [showConfirmPwd, setShowConfirmPwd] = useState(false)
  const [savingPassword, setSavingPassword] = useState(false)

  // Busca da equipe
  const [searchQuery, setSearchQuery] = useState('')

  // Modal Criar / Editar Usuário
  const [modalOpen, setModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create')
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null)
  const [formName, setFormName] = useState('')
  const [formEmail, setFormEmail] = useState('')
  const [formRole, setFormRole] = useState<'ADMIN' | 'EDITOR'>('ADMIN')
  const [formPassword, setFormPassword] = useState('')
  const [showFormPwd, setShowFormPwd] = useState(false)
  const [copiedCreds, setCopiedCreds] = useState(false)
  const [submittingModal, setSubmittingModal] = useState(false)
  const [modalError, setModalError] = useState('')

  // Modal de confirmação de exclusão
  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null)
  const [deletingUser, setDeletingUser] = useState(false)

  const currentUser = useMemo(
    () => users.find((u) => u.id === currentUserId) || null,
    [users, currentUserId]
  )

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setFeedback({ type, message })
  }, [])

  const loadData = useCallback(async () => {
    try {
      setLoading(true)
      const [profileRes, usersRes] = await Promise.all([
        fetch('/api/admin/profile', { cache: 'no-store' }),
        fetch('/api/admin/users', { cache: 'no-store' }),
      ])

      if (profileRes.status === 401 || usersRes.status === 401) {
        router.push('/admin/login')
        return
      }

      const profileData = await profileRes.json()
      const usersData = await usersRes.json()

      if (!profileRes.ok || !usersRes.ok) {
        throw new Error(profileData.error || usersData.error || 'Erro ao carregar dados.')
      }

      const loadedUsers: AdminUser[] = usersData.users || []
      const me: AdminUser | undefined = profileData.user

      setUsers(loadedUsers)
      setCurrentUserId(usersData.currentUserId || me?.id || '')
      setCurrentUserRole(usersData.currentUserRole || me?.role || 'ADMIN')

      if (me) {
        setProfileName(me.name || '')
        setProfileEmail(me.email || '')
      }

      if (!initializedTabRef.current) {
        initializedTabRef.current = true
        if (tabParam === 'team') {
          setActiveTab('team')
        } else if (tabParam === 'profile') {
          setActiveTab('profile')
        } else if ((me?.name || '').trim() === 'Administrador') {
          setActiveTab('profile')
        } else {
          setActiveTab('team')
        }
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erro ao carregar informações.'
      showToast('error', msg)
    } finally {
      setLoading(false)
    }
  }, [router, showToast, tabParam])

  useEffect(() => {
    loadData()
  }, [loadData])

  useEffect(() => {
    if (tabParam === 'profile' || tabParam === 'team') {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const adminCount = useMemo(
    () => users.filter((u) => u.role === 'ADMIN').length,
    [users]
  )
  const editorCount = useMemo(
    () => users.filter((u) => u.role !== 'ADMIN').length,
    [users]
  )

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return users
    return users.filter(
      (u) =>
        (u.name || '').toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        getRoleLabel(u.role).toLowerCase().includes(q)
    )
  }, [users, searchQuery])

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setFeedback(null)

    const trimmedName = profileName.trim()
    const trimmedEmail = profileEmail.trim().toLowerCase()

    if (trimmedName.length < 2) {
      showToast('error', 'Informe um nome com pelo menos 2 caracteres.')
      return
    }
    if (!trimmedEmail) {
      showToast('error', 'Informe um endereço de e-mail válido.')
      return
    }

    setSavingProfile(true)
    try {
      const res = await fetch('/api/admin/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          email: trimmedEmail,
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        showToast('error', data.error || 'Não foi possível salvar seu perfil.')
        return
      }

      setUsers((prev) =>
        prev.map((u) => (u.id === data.user.id ? data.user : u))
      )
      setProfileName(data.user.name || '')
      setProfileEmail(data.user.email || '')
      window.dispatchEvent(new CustomEvent('admin-profile-updated', { detail: data.user }))
      router.refresh()
      showToast('success', 'Seu nome e e-mail foram atualizados com sucesso!')
    } catch {
      showToast('error', 'Erro de conexão ao atualizar perfil.')
    } finally {
      setSavingProfile(false)
    }
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setFeedback(null)

    if (!currentPassword) {
      showToast('error', 'Informe sua senha atual para continuar.')
      return
    }
    if (newPassword.length < 6) {
      showToast('error', 'A nova senha deve ter pelo menos 6 caracteres.')
      return
    }
    if (newPassword !== confirmPassword) {
      showToast('error', 'A confirmação da nova senha não confere.')
      return
    }

    setSavingPassword(true)
    try {
      const res = await fetch('/api/admin/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: profileName.trim() || currentUser?.name || 'Administrador',
          email: profileEmail.trim() || currentUser?.email || '',
          currentPassword,
          newPassword,
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        showToast('error', data.error || 'Não foi possível alterar a senha.')
        return
      }

      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setShowCurrentPwd(false)
      setShowNewPwd(false)
      setShowConfirmPwd(false)
      showToast('success', 'Senha alterada com segurança!')
    } catch {
      showToast('error', 'Erro de conexão ao alterar senha.')
    } finally {
      setSavingPassword(false)
    }
  }

  const openCreateModal = () => {
    setModalMode('create')
    setEditingUser(null)
    setFormName('')
    setFormEmail('')
    setFormRole('ADMIN')
    setFormPassword(generateSecurePassword())
    setShowFormPwd(true)
    setCopiedCreds(false)
    setModalError('')
    setModalOpen(true)
  }

  const openEditModal = (user: AdminUser) => {
    setModalMode('edit')
    setEditingUser(user)
    setFormName(user.name || '')
    setFormEmail(user.email)
    setFormRole(user.role === 'EDITOR' ? 'EDITOR' : 'ADMIN')
    setFormPassword('')
    setShowFormPwd(false)
    setCopiedCreds(false)
    setModalError('')
    setModalOpen(true)
  }

  const handleCopyCredentials = async () => {
    const emailText = formEmail.trim().toLowerCase() || '(preencha o e-mail)'
    const passwordText = formPassword || '(senha mantida sem alteração)'
    const text = `Acesso Painel Lavras Notícias\nURL: ${window.location.origin}/admin/login\nE-mail: ${emailText}\nSenha: ${passwordText}`
    try {
      await navigator.clipboard.writeText(text)
      setCopiedCreds(true)
      setTimeout(() => setCopiedCreds(false), 2500)
    } catch {
      setModalError('Não foi possível copiar automaticamente. Selecione e copie manualmente.')
    }
  }

  const handleSubmitModal = async (e: React.FormEvent) => {
    e.preventDefault()
    setModalError('')

    const trimmedName = formName.trim()
    const trimmedEmail = formEmail.trim().toLowerCase()

    if (trimmedName.length < 2) {
      setModalError('Informe um nome com pelo menos 2 caracteres.')
      return
    }
    if (!trimmedEmail) {
      setModalError('Informe um endereço de e-mail válido.')
      return
    }
    if (modalMode === 'create' && formPassword.length < 6) {
      setModalError('A senha inicial deve ter no mínimo 6 caracteres.')
      return
    }
    if (modalMode === 'edit' && formPassword.length > 0 && formPassword.length < 6) {
      setModalError('A nova senha deve ter no mínimo 6 caracteres.')
      return
    }

    setSubmittingModal(true)
    try {
      const endpoint =
        modalMode === 'create'
          ? '/api/admin/users'
          : `/api/admin/users/${editingUser?.id}`
      const method = modalMode === 'create' ? 'POST' : 'PUT'

      const payload: Record<string, string> = {
        name: trimmedName,
        email: trimmedEmail,
        role: formRole,
      }
      if (formPassword.length > 0) {
        payload.password = formPassword
      }

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const data = await res.json()
      if (!res.ok) {
        setModalError(data.error || 'Não foi possível salvar os dados do usuário.')
        return
      }

      if (modalMode === 'create') {
        setUsers((prev) => [...prev, data.user])
        showToast('success', `Usuário "${data.user.name}" cadastrado com sucesso!`)
      } else {
        setUsers((prev) =>
          prev.map((u) => (u.id === data.user.id ? data.user : u))
        )
        if (data.user.id === currentUserId) {
          setProfileName(data.user.name || '')
          setProfileEmail(data.user.email || '')
          window.dispatchEvent(new CustomEvent('admin-profile-updated', { detail: data.user }))
          router.refresh()
        }
        showToast('success', `Dados de "${data.user.name}" atualizados com sucesso!`)
      }

      setModalOpen(false)
    } catch {
      setModalError('Erro de conexão ao salvar usuário.')
    } finally {
      setSubmittingModal(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeletingUser(true)
    setFeedback(null)

    try {
      const res = await fetch(`/api/admin/users/${deleteTarget.id}`, {
        method: 'DELETE',
      })
      const data = await res.json()

      if (!res.ok) {
        showToast('error', data.error || 'Não foi possível excluir este usuário.')
        setDeleteTarget(null)
        return
      }

      setUsers((prev) => prev.filter((u) => u.id !== deleteTarget.id))
      showToast('success', `Usuário "${deleteTarget.name || deleteTarget.email}" excluído.`)
      setDeleteTarget(null)
    } catch {
      showToast('error', 'Erro de conexão ao excluir usuário.')
      setDeleteTarget(null)
    } finally {
      setDeletingUser(false)
    }
  }

  const isGenericName = (currentUser?.name || '').trim() === 'Administrador'
  const isAdmin = currentUserRole === 'ADMIN'

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[380px] gap-3 text-slate-500">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <p className="text-sm font-medium">Carregando usuários e perfil...</p>
      </div>
    )
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-archivo-black text-2xl sm:text-3xl text-slate-900 tracking-tight flex items-center gap-2.5">
            <UserCog className="w-7 h-7 text-primary shrink-0" />
            Usuários &amp; Perfil
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Personalize seu nome de exibição, atualize sua senha e gerencie os acessos da equipe editorial.
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 bg-primary hover:bg-primary/90 text-white font-semibold px-4 py-2.5 rounded-xl shadow-sm transition cursor-pointer text-sm shrink-0"
          >
            <Plus className="w-4 h-4" />
            Novo Usuário
          </button>
        )}
      </div>

      {/* Aviso de personalização inicial para contas genéricas */}
      {isGenericName && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3 text-amber-950">
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-semibold">
              Bem-vindo(a)! Seu usuário ainda está com o nome genérico &ldquo;Administrador&rdquo;.
            </p>
            <p className="text-amber-800 mt-0.5">
              Troque pelo seu nome completo abaixo na aba <strong>Meu Perfil</strong> para personalizar o painel e assinar suas matérias automaticamente.
            </p>
          </div>
        </div>
      )}

      {/* Alerta de feedback */}
      {feedback && (
        <div
          className={`rounded-xl p-4 border flex items-start justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <div className="flex items-start gap-2.5 text-sm font-medium">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-400 hover:text-slate-700 cursor-pointer p-0.5"
            aria-label="Fechar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Abas */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('profile')}
          className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 transition cursor-pointer ${
            activeTab === 'profile'
              ? 'border-primary text-primary'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <UserIcon className="w-4 h-4" />
          Meu Perfil
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('team')}
          className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 transition cursor-pointer ${
            activeTab === 'team'
              ? 'border-primary text-primary'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Users className="w-4 h-4" />
          Equipe e Usuários
          <span className="ml-1 bg-slate-100 text-slate-700 text-xs font-bold px-2 py-0.5 rounded-full">
            {users.length}
          </span>
        </button>
      </div>

      {/* CONTEÚDO: MEU PERFIL */}
      {activeTab === 'profile' && currentUser && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Cartão resumo do perfil */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-slate-900 text-white flex items-center justify-center font-archivo-black text-xl tracking-wide shrink-0">
                  {getInitials(currentUser.name, currentUser.email)}
                </div>
                <div className="min-w-0">
                  <h2 className="font-archivo-black text-lg text-slate-900 truncate">
                    {currentUser.name || 'Administrador'}
                  </h2>
                  <p className="text-sm text-slate-500 truncate">{currentUser.email}</p>
                  <span
                    className={`inline-flex items-center gap-1 mt-1.5 text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                      currentUser.role === 'ADMIN'
                        ? 'bg-red-50 text-primary border border-red-200'
                        : 'bg-blue-50 text-blue-700 border border-blue-200'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {getRoleLabel(currentUser.role)}
                  </span>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-4 space-y-2.5 text-sm">
                <div className="flex items-center justify-between text-slate-600">
                  <span className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-slate-400" />
                    Matérias vinculadas
                  </span>
                  <span className="font-semibold text-slate-900">
                    {currentUser._count?.posts ?? 0}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span>Conta criada em</span>
                  <span className="font-medium text-slate-800">
                    {formatBrDate(currentUser.createdAt, { dateStyle: 'short' })}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-slate-50 rounded-lg p-3.5 text-xs text-slate-600 leading-relaxed">
              💡 Ao atualizar seu nome aqui, ele passa a aparecer imediatamente na barra superior do painel e como padrão nas novas matérias criadas por você.
            </div>
          </div>

          {/* Formulários */}
          <div className="lg:col-span-2 space-y-6">
            {/* Dados Pessoais */}
            <form
              onSubmit={handleSaveProfile}
              className="bg-white rounded-xl border border-slate-200 p-6 space-y-5"
            >
              <div>
                <h3 className="font-archivo-black text-lg text-slate-900">
                  Informações Pessoais
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Troque seu nome de exibição ou e-mail usado para entrar no painel.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Nome de Exibição
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      placeholder="Ex: Marta ou João Pedro"
                      className="w-full pl-9 pr-3.5 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-primary outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    E-mail de Acesso
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={profileEmail}
                      onChange={(e) => setProfileEmail(e.target.value)}
                      placeholder="nome@lavrasnoticias.com"
                      className="w-full pl-9 pr-3.5 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-primary outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold px-5 py-2.5 rounded-lg transition cursor-pointer"
                >
                  {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
                  Salvar Perfil
                </button>
              </div>
            </form>

            {/* Segurança / Alterar Senha */}
            <form
              onSubmit={handleChangePassword}
              className="bg-white rounded-xl border border-slate-200 p-6 space-y-5"
            >
              <div>
                <h3 className="font-archivo-black text-lg text-slate-900 flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-primary" />
                  Alterar Minha Senha
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Use uma senha forte com pelo menos 6 caracteres para proteger sua conta.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Senha Atual
                  </label>
                  <div className="relative">
                    <input
                      type={showCurrentPwd ? 'text' : 'password'}
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="••••••"
                      className="w-full pl-3.5 pr-10 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-primary outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPwd((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer p-1"
                      aria-label="Mostrar senha atual"
                    >
                      {showCurrentPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Nova Senha
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPwd ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Mín. 6 caracteres"
                      className="w-full pl-3.5 pr-10 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-primary outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPwd((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer p-1"
                      aria-label="Mostrar nova senha"
                    >
                      {showNewPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Confirmar Nova Senha
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPwd ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repita a nova senha"
                      className="w-full pl-3.5 pr-10 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-primary outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPwd((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer p-1"
                      aria-label="Mostrar confirmação de senha"
                    >
                      {showConfirmPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="inline-flex items-center justify-center gap-2 bg-primary hover:bg-primary/90 disabled:opacity-60 text-white text-sm font-semibold px-5 py-2.5 rounded-lg transition cursor-pointer"
                >
                  {savingPassword && <Loader2 className="w-4 h-4 animate-spin" />}
                  Atualizar Senha
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CONTEÚDO: EQUIPE E USUÁRIOS */}
      {activeTab === 'team' && (
        <div className="space-y-6">
          {/* KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Total de Usuários
                </p>
                <p className="font-archivo-black text-2xl text-slate-900 mt-1">
                  {users.length}
                </p>
              </div>
              <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Administradores
                </p>
                <p className="font-archivo-black text-2xl text-slate-900 mt-1">
                  {adminCount}
                </p>
              </div>
              <div className="w-11 h-11 rounded-xl bg-red-50 text-primary flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Editores / Redação
                </p>
                <p className="font-archivo-black text-2xl text-slate-900 mt-1">
                  {editorCount}
                </p>
              </div>
              <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <Shield className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* Barra de busca */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar usuário por nome, e-mail ou perfil..."
                className="w-full pl-9 pr-3.5 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-primary outline-none"
              />
            </div>

            {!isAdmin && (
              <p className="text-xs text-slate-500">
                Visualização somente leitura. Apenas Administradores podem criar ou remover contas.
              </p>
            )}
          </div>

          {/* Tabela Desktop */}
          <div className="hidden md:block bg-white rounded-xl border border-slate-200 overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-5 font-semibold">Usuário</th>
                  <th className="py-3.5 px-4 font-semibold">E-mail</th>
                  <th className="py-3.5 px-4 font-semibold">Perfil</th>
                  <th className="py-3.5 px-4 font-semibold text-center">Matérias</th>
                  <th className="py-3.5 px-4 font-semibold">Criado em</th>
                  <th className="py-3.5 px-5 font-semibold text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      Nenhum usuário encontrado para &ldquo;{searchQuery}&rdquo;.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((user) => {
                    const isSelf = user.id === currentUserId
                    const isOnlyAdmin = user.role === 'ADMIN' && adminCount <= 1
                    const canEdit = isAdmin || isSelf
                    const canDelete = isAdmin && !isSelf && !isOnlyAdmin

                    return (
                      <tr key={user.id} className="hover:bg-slate-50/80 transition">
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                              {getInitials(user.name, user.email)}
                            </div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-slate-900">
                                {user.name || 'Administrador'}
                              </span>
                              {isSelf && (
                                <span className="text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full">
                                  Você
                                </span>
                              )}
                              {user.name === 'Administrador' && (
                                <span className="text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 rounded-full">
                                  Nome genérico
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-slate-600">{user.email}</td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                              user.role === 'ADMIN'
                                ? 'bg-red-50 text-primary border border-red-200'
                                : 'bg-blue-50 text-blue-700 border border-blue-200'
                            }`}
                          >
                            {getRoleLabel(user.role)}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center font-medium text-slate-700">
                          {user._count?.posts ?? 0}
                        </td>
                        <td className="py-3.5 px-4 text-slate-500">
                          {formatBrDate(user.createdAt, { dateStyle: 'short' })}
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => openEditModal(user)}
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg transition cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                Editar
                              </button>
                            )}
                            {isAdmin && (
                              <button
                                type="button"
                                disabled={!canDelete}
                                onClick={() => setDeleteTarget(user)}
                                title={
                                  isSelf
                                    ? 'Você não pode excluir sua própria conta'
                                    : isOnlyAdmin
                                      ? 'É necessário manter ao menos um administrador'
                                      : 'Excluir usuário'
                                }
                                className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 disabled:opacity-40 disabled:cursor-not-allowed px-2.5 py-1.5 rounded-lg transition cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Cards Mobile */}
          <div className="md:hidden space-y-3">
            {filteredUsers.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                Nenhum usuário encontrado para &ldquo;{searchQuery}&rdquo;.
              </div>
            ) : (
              filteredUsers.map((user) => {
                const isSelf = user.id === currentUserId
                const isOnlyAdmin = user.role === 'ADMIN' && adminCount <= 1
                const canEdit = isAdmin || isSelf
                const canDelete = isAdmin && !isSelf && !isOnlyAdmin

                return (
                  <div
                    key={user.id}
                    className="bg-white rounded-xl border border-slate-200 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                          {getInitials(user.name, user.email)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="font-semibold text-slate-900 text-sm truncate">
                              {user.name || 'Administrador'}
                            </p>
                            {isSelf && (
                              <span className="text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full">
                                Você
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 truncate">{user.email}</p>
                        </div>
                      </div>

                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                          user.role === 'ADMIN'
                            ? 'bg-red-50 text-primary border border-red-200'
                            : 'bg-blue-50 text-blue-700 border border-blue-200'
                        }`}
                      >
                        {getRoleLabel(user.role)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-500 border-t border-slate-100 pt-2.5">
                      <span>{user._count?.posts ?? 0} matérias</span>
                      <span>
                        Desde {formatBrDate(user.createdAt, { dateStyle: 'short' })}
                      </span>
                    </div>

                    {(canEdit || canDelete) && (
                      <div className="flex items-center gap-2 pt-1">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEditModal(user)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 py-2 rounded-lg transition cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Editar
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(user)}
                            className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 px-3 py-2 rounded-lg transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Excluir
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
        </div>
      )}

      {/* MODAL CRIAR / EDITAR USUÁRIO */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-archivo-black text-lg text-slate-900">
                {modalMode === 'create' ? 'Novo Usuário da Equipe' : 'Editar Usuário'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer p-1"
                aria-label="Fechar janela"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitModal} className="p-6 space-y-4">
              {modalError && (
                <div className="bg-red-50 border border-red-200 text-red-800 text-sm rounded-lg p-3 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{modalError}</span>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Nome de Exibição
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Ex: Marta ou Administrador"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-primary outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  E-mail de Acesso
                </label>
                <input
                  type="email"
                  required
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="nome@lavrasnoticias.com"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-primary outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Perfil de Acesso
                </label>
                <select
                  value={formRole}
                  disabled={!isAdmin}
                  onChange={(e) =>
                    setFormRole(e.target.value === 'EDITOR' ? 'EDITOR' : 'ADMIN')
                  }
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-primary outline-none bg-white disabled:bg-slate-100"
                >
                  <option value="ADMIN">
                    Administrador (acesso completo ao portal e equipe)
                  </option>
                  <option value="EDITOR">
                    Editor (cria e publica notícias e pautas)
                  </option>
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-sm font-medium text-slate-700">
                    {modalMode === 'create'
                      ? 'Senha Inicial'
                      : 'Nova Senha (opcional)'}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setFormPassword(generateSecurePassword())
                      setShowFormPwd(true)
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Gerar senha
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showFormPwd ? 'text' : 'password'}
                    required={modalMode === 'create'}
                    minLength={formPassword.length > 0 ? 6 : undefined}
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                    placeholder={
                      modalMode === 'create'
                        ? 'Mínimo 6 caracteres'
                        : 'Deixe em branco para manter a senha atual'
                    }
                    className="w-full pl-3.5 pr-10 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-primary outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowFormPwd((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer p-1"
                    aria-label="Mostrar senha"
                  >
                    {showFormPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {formPassword && (
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 flex items-center justify-between gap-3">
                  <span className="text-xs text-slate-600">
                    Envie estas credenciais com segurança para o usuário acessar pela primeira vez.
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyCredentials}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 px-3 py-1.5 rounded-lg transition cursor-pointer shrink-0"
                  >
                    {copiedCreds ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        Copiado!
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copiar credenciais
                      </>
                    )}
                  </button>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 text-sm font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submittingModal}
                  className="inline-flex items-center justify-center gap-2 bg-primary hover:bg-primary/90 disabled:opacity-60 text-white text-sm font-semibold px-5 py-2.5 rounded-lg transition cursor-pointer"
                >
                  {submittingModal && <Loader2 className="w-4 h-4 animate-spin" />}
                  {modalMode === 'create' ? 'Criar Usuário' : 'Salvar Alterações'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CONFIRMAÇÃO DE EXCLUSÃO */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-archivo-black text-lg text-slate-900">
                  Excluir usuário?
                </h3>
                <p className="text-sm text-slate-600 mt-1">
                  Tem certeza que deseja remover o acesso de{' '}
                  <strong>{deleteTarget.name || deleteTarget.email}</strong> (
                  {deleteTarget.email})? As matérias já publicadas serão mantidas normalmente no portal.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deletingUser}
                className="px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deletingUser}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg transition cursor-pointer"
              >
                {deletingUser && <Loader2 className="w-4 h-4 animate-spin" />}
                Confirmar Exclusão
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default function AdminUsersPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col items-center justify-center min-h-[380px] gap-3 text-slate-500">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <p className="text-sm font-medium">Carregando painel de usuários...</p>
        </div>
      }
    >
      <UsersManagementContent />
    </Suspense>
  )
}
