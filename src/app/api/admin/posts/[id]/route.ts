import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { getCurrentAdmin } from '@/lib/auth'
import { resolvePostCategories } from '@/lib/resolvePostCategories'
import { fromBrazilDateTimeLocal } from '@/lib/date'

export async function GET(request: Request, { params }: { params: { id: string } }) {
  const admin = await getCurrentAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }

  const post = await prisma.post.findUnique({
    where: { id: params.id },
    include: { category: true, categories: true },
  })

  if (!post) {
    return NextResponse.json({ error: 'Artigo não encontrado' }, { status: 404 })
  }

  return NextResponse.json(post)
}

export async function PUT(request: Request, { params }: { params: { id: string } }) {
  const admin = await getCurrentAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }

  try {
    const body = await request.json()
    const {
      title,
      slug,
      excerpt,
      content,
      coverImage,
      authorName,
      categoryId,
      categoryIds,
      featured,
      published,
      publishedAt,
      scheduleMode,
      publishNow,
    } = body

    const existing = await prisma.post.findUnique({ where: { id: params.id } })
    if (!existing) {
      return NextResponse.json({ error: 'Artigo não encontrado' }, { status: 404 })
    }

    const now = new Date()
    const parsedPublishedAt = fromBrazilDateTimeLocal(publishedAt)
    if (publishedAt !== undefined && String(publishedAt).trim() !== '' && !parsedPublishedAt) {
      return NextResponse.json({ error: 'Data e hora informadas são inválidas.' }, { status: 400 })
    }

    const data: any = {}
    if (title !== undefined) data.title = title
    if (slug !== undefined) {
      data.slug = slug
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)+/g, '')
    }
    if (excerpt !== undefined) data.excerpt = excerpt
    if (content !== undefined) data.content = content
    if (coverImage !== undefined) data.coverImage = coverImage
    if (authorName !== undefined) data.authorName = authorName
    let touchedCategorySlugs: string[] = []
    if (categoryIds !== undefined || categoryId !== undefined) {
      const { primaryCategoryId, categories: validCategories } = await resolvePostCategories(
        categoryIds,
        categoryId
      )
      data.categoryId = primaryCategoryId
      data.categories = { set: validCategories.map((c) => ({ id: c.id })) }
      touchedCategorySlugs = validCategories.map((c) => c.slug)
    }
    if (featured !== undefined) {
      data.featured = Boolean(featured)
    }

    if (publishNow === true) {
      data.published = true
      data.publishedAt = now
    } else if (scheduleMode === 'schedule') {
      const targetScheduledDate = parsedPublishedAt || existing.publishedAt
      if (!targetScheduledDate || new Date(targetScheduledDate).getTime() <= now.getTime()) {
        return NextResponse.json(
          { error: 'Para agendar a publicação, informe uma data e hora futura (Horário de Brasília).' },
          { status: 400 }
        )
      }
      data.published = true
      data.publishedAt = targetScheduledDate
    } else {
      if (parsedPublishedAt) {
        data.publishedAt = parsedPublishedAt
      }
      if (scheduleMode === 'draft') {
        data.published = false
      } else if (scheduleMode === 'now') {
        data.published = true
        if (!parsedPublishedAt && existing.publishedAt.getTime() > now.getTime()) {
          data.publishedAt = now
        }
      } else if (published !== undefined) {
        data.published = Boolean(published)
        if (published && !existing.published && !parsedPublishedAt) {
          data.publishedAt = now
        }
      }
    }

    const effectivePublished =
      data.published !== undefined ? Boolean(data.published) : existing.published
    const effectivePublishedAt = (data.publishedAt as Date | undefined) || existing.publishedAt
    const effectiveFeatured =
      data.featured !== undefined ? Boolean(data.featured) : existing.featured

    if (
      effectiveFeatured &&
      effectivePublished &&
      new Date(effectivePublishedAt).getTime() <= now.getTime()
    ) {
      await prisma.post.updateMany({
        where: {
          featured: true,
          publishedAt: { lte: now },
          NOT: { id: params.id },
        },
        data: { featured: false },
      })
    }

    const updated = await prisma.post.update({
      where: { id: params.id },
      data,
      include: { category: true, categories: true },
    })

    revalidatePath('/')
    revalidatePath(`/noticia/${updated.slug}`)
    revalidatePath('/categoria/todas-as-noticias')
    for (const s of touchedCategorySlugs) {
      revalidatePath(`/categoria/${s}`)
    }
    revalidatePath('/sitemap.xml')
    revalidatePath('/sitemap-news.xml')

    return NextResponse.json({ success: true, post: updated })
  } catch (error: any) {
    console.error('Update error:', error)
    if (error.code === 'P2002') {
      return NextResponse.json({ error: 'Já existe outro artigo com este slug.' }, { status: 409 })
    }
    return NextResponse.json(
      { error: `Erro ao atualizar artigo${error?.code ? ` (${error.code})` : ''}` },
      { status: 500 }
    )
  }
}

export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  const admin = await getCurrentAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }

  try {
    await prisma.post.delete({
      where: { id: params.id },
    })
    return NextResponse.json({ success: true })
  } catch (error) {
    return NextResponse.json({ error: 'Erro ao excluir artigo' }, { status: 500 })
  }
}
