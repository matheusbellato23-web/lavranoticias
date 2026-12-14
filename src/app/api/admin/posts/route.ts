import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { getCurrentAdmin } from '@/lib/auth'
import { resolvePostCategories } from '@/lib/resolvePostCategories'
import { fromBrazilDateTimeLocal } from '@/lib/date'

export async function GET(request: Request) {
  const admin = await getCurrentAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  const categoryId = searchParams.get('categoryId')
  const search = searchParams.get('search')

  const where: any = {}
  if (categoryId) {
    where.OR = [
      { categoryId },
      { categories: { some: { id: categoryId } } },
    ]
  }
  if (search) {
    const searchCond = [
      { title: { contains: search } },
      { excerpt: { contains: search } },
    ]
    if (where.OR) {
      where.AND = [{ OR: where.OR }, { OR: searchCond }]
      delete where.OR
    } else {
      where.OR = searchCond
    }
  }

  const posts = await prisma.post.findMany({
    where,
    include: { category: true, categories: true },
    orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
  })

  return NextResponse.json(posts)
}

export async function POST(request: Request) {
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
    } = body

    if (!title || !content) {
      return NextResponse.json({ error: 'Título e conteúdo são obrigatórios' }, { status: 400 })
    }

    const now = new Date()
    const parsedPublishedAt = fromBrazilDateTimeLocal(publishedAt)
    if (publishedAt !== undefined && String(publishedAt).trim() !== '' && !parsedPublishedAt) {
      return NextResponse.json({ error: 'Data e hora informadas são inválidas.' }, { status: 400 })
    }

    let effectivePublished = Boolean(published)
    let effectivePublishedAt = parsedPublishedAt || now

    if (scheduleMode === 'draft') {
      effectivePublished = false
    } else if (scheduleMode === 'schedule') {
      if (!parsedPublishedAt || parsedPublishedAt.getTime() <= now.getTime()) {
        return NextResponse.json(
          { error: 'Para agendar a publicação, informe uma data e hora futura (Horário de Brasília).' },
          { status: 400 }
        )
      }
      effectivePublished = true
      effectivePublishedAt = parsedPublishedAt
    } else if (scheduleMode === 'now') {
      effectivePublished = true
    }

    // Generate or sanitize slug
    const sanitizedSlug = (slug || title)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)+/g, '')
    const finalSlug = sanitizedSlug || `noticia-${Date.now()}`

    // Resolve real user in DB (guards against stale JWT userId after DB resets/migrations)
    const dbUser =
      (admin.userId
        ? await prisma.user.findUnique({ where: { id: admin.userId }, select: { id: true } })
        : null) ||
      (admin.email
        ? await prisma.user.findUnique({ where: { email: admin.email }, select: { id: true } })
        : null)

    const { primaryCategoryId, categories: validCategories } = await resolvePostCategories(
      categoryIds,
      categoryId
    )

    const isFeatured = Boolean(featured)
    const isLiveNow = effectivePublished && effectivePublishedAt.getTime() <= now.getTime()
    if (isFeatured && isLiveNow) {
      await prisma.post.updateMany({
        where: { featured: true, publishedAt: { lte: now } },
        data: { featured: false },
      })
    }

    const post = await prisma.post.create({
      data: {
        title: String(title).trim(),
        slug: finalSlug,
        excerpt: excerpt || null,
        content,
        coverImage: coverImage || null,
        authorName: authorName || admin.name || 'Redação Lavras Notícia',
        categoryId: primaryCategoryId,
        categories:
          validCategories.length > 0
            ? { connect: validCategories.map((c) => ({ id: c.id })) }
            : undefined,
        featured: isFeatured,
        published: effectivePublished,
        publishedAt: effectivePublishedAt,
        userId: dbUser?.id ?? null,
      },
      include: { category: true, categories: true },
    })

    revalidatePath('/')
    revalidatePath('/categoria/todas-as-noticias')
    for (const c of validCategories) {
      revalidatePath(`/categoria/${c.slug}`)
    }
    revalidatePath('/sitemap.xml')
    revalidatePath('/sitemap-news.xml')

    return NextResponse.json({ success: true, post })
  } catch (error: any) {
    console.error('Post creation error:', error)
    if (error.code === 'P2002') {
      return NextResponse.json(
        { error: 'Já existe um artigo com este slug (título similar). Altere o slug.' },
        { status: 409 }
      )
    }
    return NextResponse.json(
      { error: `Erro ao salvar artigo${error?.code ? ` (${error.code})` : ''}` },
      { status: 500 }
    )
  }
}
