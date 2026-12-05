import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import {
  comparePassword,
  createSessionToken,
  getCurrentAdmin,
  hashPassword,
  setAdminSessionCookie,
} from '@/lib/auth'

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

export async function GET() {
  try {
    const admin = await getCurrentAdmin()
    if (!admin) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const user = await prisma.user.findUnique({
      where: { id: admin.userId },
      select: USER_SAFE_SELECT,
    })

    if (!user) {
      return NextResponse.json({ error: 'Usuário não encontrado' }, { status: 404 })
    }

    return NextResponse.json({ user })
  } catch (error) {
    console.error('Erro ao carregar perfil:', error)
    return NextResponse.json({ error: 'Erro interno ao carregar perfil' }, { status: 500 })
  }
}

export async function PUT(req: Request) {
  try {
    const admin = await getCurrentAdmin()
    if (!admin) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await req.json()
    const normalizedName = typeof body.name === 'string' ? body.name.trim() : ''
    const normalizedEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : ''
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : ''

    if (normalizedName.length < 2 || normalizedName.length > 80) {
      return NextResponse.json(
        { error: 'O nome de exibição deve ter entre 2 e 80 caracteres.' },
        { status: 400 }
      )
    }

    if (!EMAIL_REGEX.test(normalizedEmail)) {
      return NextResponse.json({ error: 'Informe um endereço de e-mail válido.' }, { status: 400 })
    }

    const existingUser = await prisma.user.findUnique({
      where: { id: admin.userId },
    })

    if (!existingUser) {
      return NextResponse.json({ error: 'Usuário não encontrado' }, { status: 404 })
    }

    if (normalizedEmail !== existingUser.email.toLowerCase()) {
      const emailConflict = await prisma.user.findFirst({
        where: {
          email: normalizedEmail,
          id: { not: existingUser.id },
        },
        select: { id: true },
      })

      if (emailConflict) {
        return NextResponse.json(
          { error: 'Já existe outro usuário cadastrado com este e-mail.' },
          { status: 409 }
        )
      }
    }

    const updateData: {
      name: string
      email: string
      password?: string
    } = {
      name: normalizedName,
      email: normalizedEmail,
    }

    if (newPassword.length > 0) {
      if (!currentPassword) {
        return NextResponse.json(
          { error: 'Informe sua senha atual para definir uma nova senha.' },
          { status: 400 }
        )
      }

      const passwordMatches = await comparePassword(currentPassword, existingUser.password)
      if (!passwordMatches) {
        return NextResponse.json({ error: 'A senha atual informada está incorreta.' }, { status: 400 })
      }

      if (newPassword.length < 6) {
        return NextResponse.json(
          { error: 'A nova senha deve ter no mínimo 6 caracteres.' },
          { status: 400 }
        )
      }

      updateData.password = await hashPassword(newPassword)
    } else if (currentPassword.length > 0) {
      return NextResponse.json(
        { error: 'Informe a nova senha desejada para concluir a alteração.' },
        { status: 400 }
      )
    }

    const updatedUser = await prisma.user.update({
      where: { id: existingUser.id },
      data: updateData,
      select: USER_SAFE_SELECT,
    })

    const token = await createSessionToken({
      userId: updatedUser.id,
      email: updatedUser.email,
      name: updatedUser.name || 'Administrador',
      role: updatedUser.role,
    })

    const response = NextResponse.json({
      user: updatedUser,
      message: 'Perfil atualizado com sucesso!',
    })
    setAdminSessionCookie(response, token)
    return response
  } catch (error) {
    console.error('Erro ao atualizar perfil:', error)
    return NextResponse.json({ error: 'Erro interno ao atualizar perfil' }, { status: 500 })
  }
}
