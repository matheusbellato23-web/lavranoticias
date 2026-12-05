import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import {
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
const VALID_ROLES = new Set(['ADMIN', 'EDITOR'])

export async function PUT(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const admin = await getCurrentAdmin()
    if (!admin) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const targetId = params.id
    const isSelf = admin.userId === targetId
    const isAdmin = admin.role === 'ADMIN'

    if (!isSelf && !isAdmin) {
      return NextResponse.json(
        { error: 'Você não tem permissão para editar outros usuários.' },
        { status: 403 }
      )
    }

    const targetUser = await prisma.user.findUnique({
      where: { id: targetId },
    })

    if (!targetUser) {
      return NextResponse.json({ error: 'Usuário não encontrado' }, { status: 404 })
    }

    const body = await req.json()
    const normalizedName =
      body.name !== undefined
        ? (typeof body.name === 'string' ? body.name.trim() : '')
        : (targetUser.name || '')
    const normalizedEmail =
      body.email !== undefined
        ? (typeof body.email === 'string' ? body.email.trim().toLowerCase() : '')
        : targetUser.email.toLowerCase()
    const newPassword = typeof body.password === 'string' ? body.password : ''
    const requestedRole =
      body.role !== undefined
        ? (typeof body.role === 'string' ? body.role.trim().toUpperCase() : '')
        : targetUser.role

    if (normalizedName.length < 2 || normalizedName.length > 80) {
      return NextResponse.json(
        { error: 'O nome deve ter entre 2 e 80 caracteres.' },
        { status: 400 }
      )
    }

    if (!EMAIL_REGEX.test(normalizedEmail)) {
      return NextResponse.json({ error: 'Informe um endereço de e-mail válido.' }, { status: 400 })
    }

    if (!VALID_ROLES.has(requestedRole)) {
      return NextResponse.json({ error: 'Perfil de acesso inválido.' }, { status: 400 })
    }

    if (requestedRole !== targetUser.role && !isAdmin) {
      return NextResponse.json(
        { error: 'Apenas administradores podem alterar o perfil de acesso.' },
        { status: 403 }
      )
    }

    if (targetUser.role === 'ADMIN' && requestedRole !== 'ADMIN') {
      const adminCount = await prisma.user.count({ where: { role: 'ADMIN' } })
      if (adminCount <= 1) {
        return NextResponse.json(
          { error: 'Não é possível remover o privilégio do único administrador ativo.' },
          { status: 400 }
        )
      }
    }

    if (normalizedEmail !== targetUser.email.toLowerCase()) {
      const emailConflict = await prisma.user.findFirst({
        where: {
          email: normalizedEmail,
          id: { not: targetId },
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
      role: string
      password?: string
    } = {
      name: normalizedName,
      email: normalizedEmail,
      role: requestedRole,
    }

    if (newPassword.length > 0) {
      if (newPassword.length < 6) {
        return NextResponse.json(
          { error: 'A nova senha deve ter no mínimo 6 caracteres.' },
          { status: 400 }
        )
      }
      updateData.password = await hashPassword(newPassword)
    }

    const updatedUser = await prisma.user.update({
      where: { id: targetId },
      data: updateData,
      select: USER_SAFE_SELECT,
    })

    const response = NextResponse.json({
      user: updatedUser,
      message: 'Usuário atualizado com sucesso!',
    })

    if (isSelf) {
      const token = await createSessionToken({
        userId: updatedUser.id,
        email: updatedUser.email,
        name: updatedUser.name || 'Administrador',
        role: updatedUser.role,
      })
      setAdminSessionCookie(response, token)
    }

    return response
  } catch (error) {
    console.error('Erro ao atualizar usuário:', error)
    return NextResponse.json({ error: 'Erro interno ao atualizar usuário' }, { status: 500 })
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const admin = await getCurrentAdmin()
    if (!admin) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    if (admin.role !== 'ADMIN') {
      return NextResponse.json(
        { error: 'Apenas administradores podem excluir usuários.' },
        { status: 403 }
      )
    }

    const targetId = params.id

    if (admin.userId === targetId) {
      return NextResponse.json(
        { error: 'Você não pode excluir sua própria conta enquanto estiver conectado.' },
        { status: 400 }
      )
    }

    const targetUser = await prisma.user.findUnique({
      where: { id: targetId },
      select: { id: true, role: true },
    })

    if (!targetUser) {
      return NextResponse.json({ error: 'Usuário não encontrado' }, { status: 404 })
    }

    if (targetUser.role === 'ADMIN') {
      const adminCount = await prisma.user.count({ where: { role: 'ADMIN' } })
      if (adminCount <= 1) {
        return NextResponse.json(
          { error: 'Não é possível excluir o único administrador ativo do portal.' },
          { status: 400 }
        )
      }
    }

    await prisma.user.delete({
      where: { id: targetId },
    })

    return NextResponse.json({
      success: true,
      message: 'Usuário excluído com sucesso.',
    })
  } catch (error) {
    console.error('Erro ao excluir usuário:', error)
    return NextResponse.json({ error: 'Erro interno ao excluir usuário' }, { status: 500 })
  }
}
