'use client'

import { usePathname, useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  LayoutDashboard,
  FileText,
  PlusCircle,
  FolderTree,
  Briefcase,
  Calendar,
  Inbox,
  Megaphone,
  LogOut,
  ExternalLink,
  Menu,
  X,
  Newspaper,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Users,
  UserCircle,
} from 'lucide-react'
import { useState, useEffect } from 'react'

const NAV_ITEMS = [
  { label: 'Visão Geral', href: '/admin', icon: LayoutDashboard },
  { label: 'Todos os Artigos', href: '/admin/posts', icon: FileText },
  { label: 'Novo Artigo', href: '/admin/posts/novo', icon: PlusCircle },
  { label: 'Categorias', href: '/admin/categories', icon: FolderTree },
  { label: 'Vagas de Emprego', href: '/admin/jobs', icon: Briefcase },
  { label: 'Agenda do Bairro', href: '/admin/events', icon: Calendar },
  { label: 'Sugestões dos Leitores', href: '/admin/leads', icon: Inbox },
  { label: 'Publicidade / Banners', href: '/admin/ads', icon: Megaphone },
  { label: 'Analytics', href: '/admin/analytics', icon: BarChart3 },
  { label: 'Usuários & Perfil', href: '/admin/users', icon: Users },
]

interface CurrentAdminUser {
  id: string
  email: string
  name: string | null
  role: string
}

export default function AdminLayoutClient({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [currentUser, setCurrentUser] = useState<CurrentAdminUser | null>(null)
  const [dismissedNameBanner, setDismissedNameBanner] = useState(false)
  const isLoginPage = pathname === '/admin/login'

  useEffect(() => {
    try {
      const saved = localStorage.getItem('admin_sidebar_collapsed')
      if (saved !== null) {
        setCollapsed(saved === 'true')
      }
    } catch {}
  }, [])

  useEffect(() => {
    if (isLoginPage) return

    let active = true
    const loadCurrentProfile = async () => {
      try {
        const res = await fetch('/api/admin/profile', { cache: 'no-store' })
        if (res.status === 401) {
          if (active) {
            router.push('/admin/login')
          }
          return
        }
        if (!res.ok) return
        const data = await res.json()
        if (active && data.user) {
          setCurrentUser(data.user)
        }
      } catch {
        // Ignora erro transitório de rede durante navegação
      }
    }

    loadCurrentProfile()

    const handleProfileUpdated = (event: Event) => {
      const customEvent = event as CustomEvent<CurrentAdminUser>
      if (customEvent.detail) {
        setCurrentUser(customEvent.detail)
      } else {
        loadCurrentProfile()
      }
    }

    window.addEventListener('admin-profile-updated', handleProfileUpdated)
    return () => {
      active = false
      window.removeEventListener('admin-profile-updated', handleProfileUpdated)
    }
  }, [isLoginPage, router])

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev
      try {
        localStorage.setItem('admin_sidebar_collapsed', String(next))
      } catch {}
      return next
    })
  }

  const handleLogout = async () => {
    try {
      await fetch('/api/admin/logout', { method: 'POST' })
      router.push('/admin/login')
      router.refresh()
    } catch (e) {
      router.push('/admin/login')
    }
  }

  if (isLoginPage) {
    return <>{children}</>
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col md:flex-row overflow-x-hidden">
      {/* Mobile Header */}
      <header className="md:hidden h-14 bg-slate-900 text-white px-4 flex items-center justify-between sticky top-0 z-40 shadow-sm shrink-0">
        <div className="flex items-center gap-2">
          <span className="font-archivo-black text-base text-white">LAVRAS</span>
          <span className="font-archivo-black text-base text-primary">ADMIN</span>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/admin/users?tab=profile"
            onClick={() => setMobileOpen(false)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 max-w-[140px]"
            title="Meu Perfil"
          >
            <UserCircle size={15} className="text-primary shrink-0" />
            <span className="truncate">{currentUser?.name || 'Perfil'}</span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label={mobileOpen ? 'Fechar menu' : 'Abrir menu'}
            className="p-2 -mr-1 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"
          >
            {mobileOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </header>

      {/* Backdrop Mobile */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 bg-black/50 z-40 md:hidden"
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 bg-slate-900 text-slate-300 flex flex-col justify-between transition-all duration-300 md:static md:z-auto ${
          collapsed ? 'md:w-16' : 'md:w-64'
        } ${
          mobileOpen ? 'translate-x-0 w-72 max-w-[85vw] shadow-2xl' : '-translate-x-full md:translate-x-0'
        }`}
      >
        <div className="overflow-y-auto">
          {/* Brand */}
          <div
            className={`p-4 border-b border-slate-800 flex items-center ${
              collapsed ? 'justify-center' : 'justify-between'
            }`}
          >
            <Link
              href="/admin"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2.5"
              title="Lavras Notícias — Painel"
            >
              <div className="w-8 h-8 rounded-full bg-primary text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-sm">
                LN
              </div>
              {!collapsed && (
                <div className="overflow-hidden">
                  <div className="flex items-baseline leading-none">
                    <span className="font-archivo-black text-base text-white">LAVRAS</span>
                    <span className="font-archivo-black text-base text-primary ml-1">PAINEL</span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-archivo truncate block">
                    Gestor Editorial
                  </span>
                </div>
              )}
            </Link>

            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="md:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              aria-label="Fechar menu"
            >
              <X size={18} />
            </button>
          </div>

          {/* Nav List */}
          <nav className="p-2 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon
              const isActive = pathname === item.href
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  title={collapsed ? item.label : undefined}
                  className={`flex items-center rounded-lg text-xs font-archivo font-semibold transition-colors ${
                    collapsed
                      ? 'justify-center p-2.5'
                      : 'gap-3 px-3 py-2.5'
                  } ${
                    isActive
                      ? 'bg-primary text-white shadow-sm'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <Icon size={18} className="shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </Link>
              )
            })}
          </nav>
        </div>

        {/* Footer Sidebar Actions */}
        <div className="p-2 border-t border-slate-800 space-y-1">
          {currentUser && (
            <Link
              href="/admin/users?tab=profile"
              onClick={() => setMobileOpen(false)}
              title={collapsed ? `${currentUser.name || 'Administrador'} — Meu Perfil` : undefined}
              className={`flex items-center rounded-lg text-xs text-slate-200 hover:bg-slate-800 hover:text-white transition-colors mb-1 ${
                collapsed ? 'justify-center p-2' : 'gap-2.5 px-3 py-2'
              }`}
            >
              <UserCircle size={18} className="text-primary shrink-0" />
              {!collapsed && (
                <div className="min-w-0">
                  <p className="font-semibold truncate">{currentUser.name || 'Administrador'}</p>
                  <p className="text-[10px] text-slate-400 truncate">Meu Perfil</p>
                </div>
              )}
            </Link>
          )}

          <Link
            href="/"
            target="_blank"
            title={collapsed ? 'Ver Site Público' : undefined}
            className={`flex items-center rounded text-xs text-slate-400 hover:bg-slate-800 hover:text-white transition-colors ${
              collapsed ? 'justify-center p-2' : 'justify-between px-3 py-2'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Newspaper size={16} className="shrink-0" />
              {!collapsed && <span>Ver Site Público</span>}
            </span>
            {!collapsed && <ExternalLink size={12} />}
          </Link>

          <button
            onClick={handleLogout}
            title={collapsed ? 'Encerrar Sessão' : undefined}
            className={`w-full flex items-center rounded text-xs text-rose-400 hover:bg-rose-950/30 hover:text-rose-300 transition-colors ${
              collapsed ? 'justify-center p-2' : 'gap-2.5 px-3 py-2 text-left'
            }`}
          >
            <LogOut size={16} className="shrink-0" />
            {!collapsed && <span>Encerrar Sessão</span>}
          </button>

          {/* Botão Recolher / Expandir Menu (estilo clássico WordPress) */}
          <button
            onClick={toggleCollapsed}
            title={collapsed ? 'Expandir menu' : 'Recolher menu'}
            className={`hidden md:flex w-full items-center rounded text-xs text-slate-400 hover:bg-slate-800 hover:text-white transition-colors border-t border-slate-800/80 pt-2 ${
              collapsed ? 'justify-center p-2' : 'gap-2 px-3 py-2 text-left'
            }`}
          >
            {collapsed ? (
              <ChevronRight size={16} className="shrink-0 text-slate-300" />
            ) : (
              <>
                <ChevronLeft size={16} className="shrink-0 text-slate-300" />
                <span className="text-[11px] font-medium">Recolher menu</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 overflow-y-auto overflow-x-hidden">
        {/* Top Navbar */}
        <div className="hidden md:flex items-center justify-between bg-white border-b border-slate-200 px-8 py-3.5 sticky top-0 z-30 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Painel de Notícias e Publicações
            </span>
            <span className="text-slate-300">|</span>
            <span className="text-xs text-slate-700 font-bold">
              Lavras · Guarulhos/SP
            </span>
          </div>

          <div className="flex items-center gap-4">
            {currentUser && (
              <Link
                href="/admin/users?tab=profile"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-primary bg-slate-100 hover:bg-slate-200/70 px-3 py-1.5 rounded-full transition-colors"
                title="Acessar e editar meu perfil"
              >
                <UserCircle size={15} className="text-primary shrink-0" />
                <span className="max-w-[160px] truncate">
                  {currentUser.name || 'Administrador'}
                </span>
              </Link>
            )}

            <Link
              href="/"
              target="_blank"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-royal hover:underline"
            >
              <span>Abrir Portal</span>
              <ExternalLink size={12} />
            </Link>

            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-rose-600 transition-colors"
            >
              <LogOut size={14} />
              <span>Sair</span>
            </button>
          </div>
        </div>

        {/* Page Inner Content */}
        <div className="p-3 sm:p-6 md:p-8 flex-1">
          {currentUser?.name?.trim() === 'Administrador' &&
            pathname !== '/admin/users' &&
            !dismissedNameBanner && (
              <div className="max-w-6xl mx-auto mb-5 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-sm text-amber-950 shadow-xs">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <UserCircle size={18} className="text-amber-600 shrink-0" />
                  <span>
                    Você está usando o nome genérico <strong>Administrador</strong>. Que tal personalizar com o seu nome?
                  </span>
                  <Link
                    href="/admin/users?tab=profile"
                    className="font-bold text-primary hover:underline"
                  >
                    Alterar meu nome agora →
                  </Link>
                </div>
                <button
                  type="button"
                  onClick={() => setDismissedNameBanner(true)}
                  className="text-amber-700 hover:text-amber-950 p-1 rounded cursor-pointer shrink-0"
                  aria-label="Dispensar aviso"
                >
                  <X size={16} />
                </button>
              </div>
            )}
          {children}
        </div>
      </main>
    </div>
  )
}
