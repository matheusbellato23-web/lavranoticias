import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentAdmin, hashPassword } from '@/lib/auth'

export const dynamic = 'force-dynamic'

const USER_SAFE_SELECT = {
  id: true,
  email: true,
  name: true,
  role: true,
  createdAt: true,
  updatedAt: true,
  _count: {
    select: { posts: true },
  },
} as const

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const VALID_ROLES = new Set(['ADMIN', 'EDITOR'])

export async function GET() {
  try {
    const admin = await getCurrentAdmin()
    if (!admin) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const users = await prisma.user.findMany({
      orderBy: { createdAt: 'asc' },
      select: USER_SAFE_SELECT,
    })

    return NextResponse.json({
      users,
      currentUserId: admin.userId,
      currentUserRole: admin.role,
    })
  } catch (error) {
    console.error('Erro ao listar usuários:', error)
    return NextResponse.json({ error: 'Erro interno ao listar usuários' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const admin = await getCurrentAdmin()
    if (!admin) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    if (admin.role !== 'ADMIN') {
      return NextResponse.json(
        { error: 'Apenas administradores podem criar novos usuários.' },
        { status: 403 }
      )
    }

    const body = await req.json()
    const normalizedName = typeof body.name === 'string' ? body.name.trim() : ''
    const normalizedEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const password = typeof body.password === 'string' ? body.password : ''
    const requestedRole = typeof body.role === 'string' ? body.role.trim().toUpperCase() : 'ADMIN'

    if (normalizedName.length < 2 || normalizedName.length > 80) {
      return NextResponse.json(
        { error: 'O nome deve ter entre 2 e 80 caracteres.' },
        { status: 400 }
      )
    }

    if (!EMAIL_REGEX.test(normalizedEmail)) {
      return NextResponse.json({ error: 'Informe um endereço de e-mail válido.' }, { status: 400 })
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: 'A senha inicial deve ter no mínimo 6 caracteres.' },
        { status: 400 }
      )
    }

    if (!VALID_ROLES.has(requestedRole)) {
      return NextResponse.json({ error: 'Perfil de acesso inválido.' }, { status: 400 })
    }

    const existing = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    })

    if (existing) {
      return NextResponse.json(
        { error: 'Já existe um usuário cadastrado com este e-mail.' },
        { status: 409 }
      )
    }

    const hashedPassword = await hashPassword(password)
    const user = await prisma.user.create({
      data: {
        name: normalizedName,
        email: normalizedEmail,
        password: hashedPassword,
        role: requestedRole,
      },
      select: USER_SAFE_SELECT,
    })

    return NextResponse.json(
      { user, message: 'Usuário criado com sucesso!' },
      { status: 201 }
    )
  } catch (error) {
    console.error('Erro ao criar usuário:', error)
    return NextResponse.json({ error: 'Erro interno ao criar usuário' }, { status: 500 })
  }
}
