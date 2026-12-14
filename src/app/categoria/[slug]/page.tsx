import { prisma } from '@/lib/prisma'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import Topbar from '@/components/layout/Topbar'
import Navbar from '@/components/layout/Navbar'
import Footer from '@/components/layout/Footer'
import AdBanner from '@/components/ui/AdBanner'
import { SITE_URL, SITE_NAME, DEFAULT_OG_IMAGE } from '@/lib/constants'
import { formatBrDate } from '@/lib/date'
import { getPublicPostWhere } from '@/lib/posts'
import type { Metadata } from 'next'

export const dynamic = 'force-dynamic'

const POSTS_PER_PAGE = 12

interface CategoryPageProps {
  params: {
    slug: string
  }
  searchParams?: {
    page?: string
  }
}

function parsePageParam(raw?: string): number {
  if (!raw) return 1
  const parsed = Number.parseInt(raw, 10)
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1
}

function buildPaginationItems(currentPage: number, totalPages: number): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1)
  }

  const pages = new Set<number>([1, totalPages, currentPage - 1, currentPage, currentPage + 1])
  const sorted = Array.from(pages)
    .filter((p) => p >= 1 && p <= totalPages)
    .sort((a, b) => a - b)

  const result: Array<number | 'ellipsis'> = []
  for (let i = 0; i < sorted.length; i++) {
    const page = sorted[i]
    if (i > 0 && page - sorted[i - 1] > 1) {
      result.push('ellipsis')
    }
    result.push(page)
  }
  return result
}

const SLUG_ALIASES: Record<string, string> = {
  bairro: 'lavras',
  lavras: 'bairro',
  geral: 'sp-e-brasil',
  'sp-e-brasil': 'geral',
  'sao-paulo-e-brasil': 'sp-e-brasil',
  seguranca: 'seguranca-e-defesa-civil',
  'seguranca-e-defesa-civil': 'seguranca',
  transito: 'guarulhos-e-alto-tiete',
  'guarulhos-e-alto-tiete': 'transito',
  obras: 'obras-e-zeladoria',
  'obras-e-zeladoria': 'obras',
  transporte: 'turismo-e-gastronomia',
  limpeza: 'meio-ambiente',
  'meio-ambiente': 'limpeza',
  comercio: 'social',
  social: 'comercio',
  eventos: 'lazer-e-eventos',
  'lazer-e-eventos': 'eventos',
  cultura: 'arte-e-cultura',
  'arte-e-cultura': 'cultura',
  reclamacoes: 'denuncias',
  denuncias: 'reclamacoes',
  historias: 'mundo',
  mundo: 'historias',
}

async function findCategoryBySlug(slug: string) {
  const candidate = SLUG_ALIASES[slug]
  return prisma.category.findFirst({
    where: {
      OR: [
        { slug },
        ...(candidate ? [{ slug: candidate }] : []),
      ],
    },
  })
}

export async function generateMetadata({ params, searchParams }: CategoryPageProps): Promise<Metadata> {
  const category = await findCategoryBySlug(params.slug)

  if (!category) {
    return { title: 'Categoria não encontrada — Lavras Notícias' }
  }

  const page = parsePageParam(searchParams?.page)
  const desc = `Notícias de ${category.name} no ${SITE_NAME}, portal comunitário do bairro Lavras em Guarulhos (SP).`
  const ogImg = `${SITE_URL}${DEFAULT_OG_IMAGE}`
  const pageTitle =
    page > 1 ? `${category.name} — Página ${page} — ${SITE_NAME}` : `${category.name} — ${SITE_NAME}`
  const canonicalPath =
    page > 1 ? `/categoria/${params.slug}?page=${page}` : `/categoria/${params.slug}`

  return {
    title: pageTitle,
    description: desc,
    keywords: [category.name, 'Lavras', 'Guarulhos', 'Notícias', SITE_NAME],
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      title: pageTitle,
      description: desc,
      url: `${SITE_URL}${canonicalPath}`,
      siteName: SITE_NAME,
      locale: 'pt_BR',
      type: 'website',
      images: [{ url: ogImg, alt: pageTitle }],
    },
    twitter: {
      card: 'summary_large_image',
      title: pageTitle,
      description: desc,
      images: [ogImg],
    },
  }
}

export default async function CategoryPage({ params, searchParams }: CategoryPageProps) {
  const category = await findCategoryBySlug(params.slug)

  if (!category) {
    notFound()
  }

  const publicWhere = getPublicPostWhere()
  const where =
    category.slug === 'todas-as-noticias'
      ? publicWhere
      : {
          ...publicWhere,
          OR: [
            { categoryId: category.id },
            { categories: { some: { id: category.id } } },
          ],
        }

  const totalPosts = await prisma.post.count({ where })
  const totalPages = Math.max(1, Math.ceil(totalPosts / POSTS_PER_PAGE))
  const currentPage = Math.min(parsePageParam(searchParams?.page), totalPages)
  const skip = (currentPage - 1) * POSTS_PER_PAGE

  const posts = await prisma.post.findMany({
    where,
    orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
    skip,
    take: POSTS_PER_PAGE,
  })

  const startIndex = totalPosts === 0 ? 0 : skip + 1
  const endIndex = Math.min(skip + posts.length, totalPosts)
  const paginationItems = buildPaginationItems(currentPage, totalPages)
  const buildPageHref = (p: number) =>
    p <= 1 ? `/categoria/${category.slug}` : `/categoria/${category.slug}?page=${p}`

  const categoryJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        name: `${category.name} — ${SITE_NAME}`,
        description: `Notícias de ${category.name} no bairro Lavras em Guarulhos.`,
        url: `${SITE_URL}/categoria/${category.slug}`,
        inLanguage: 'pt-BR',
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
          {
            '@type': 'ListItem',
            position: 2,
            name: category.name,
            item: `${SITE_URL}/categoria/${category.slug}`,
          },
        ],
      },
    ],
  }

  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(categoryJsonLd).replace(/</g, '\\u003c'),
        }}
      />
      <Topbar />
      <header className="border-b-4 border-foreground bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-4 sm:py-5">
          <Link
            href="/"
            aria-label="Lavras Notícias — página inicial"
            className="flex items-center gap-3"
          >
            <img
              src="/assets/logo-lavras-v2.png"
              alt="Logo Lavras Notícias"
              className="h-12 sm:h-14 w-auto"
            />
            <span className="font-display text-xl sm:text-3xl uppercase text-foreground">
              Lavras <span className="text-accent">Notícias</span>
            </span>
          </Link>
        </div>
        <Navbar />
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:py-8">
        <Link
          href="/"
          className="text-sm font-semibold text-accent hover:underline inline-block"
        >
          ← Voltar à capa
        </Link>
        <h1 className="mt-5 sm:mt-6 border-b-2 border-foreground pb-3 sm:pb-4 font-display text-2xl sm:text-3xl uppercase break-words md:text-4xl text-foreground">
          {category.name}
        </h1>
        <div className="mt-2 mb-5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            {totalPosts === 0
              ? 'Nenhuma notícia publicada ainda nesta editoria'
              : `Exibindo ${startIndex}–${endIndex} de ${totalPosts} ${
                  totalPosts === 1 ? 'notícia' : 'notícias'
                }`}
            {totalPages > 1 ? ` · Página ${currentPage} de ${totalPages}` : ''}
          </span>
        </div>

        {/* Publicidade Rotativa (970x250 / 728x90 / 300x250) acima do grid com fotos */}
        <AdBanner position="top" format="rotativo" />

        {posts.length === 0 ? (
          <div className="min-h-64 border-b border-border py-16">
            <p className="font-serif text-xl text-muted-foreground">
              Nenhuma notícia publicada nesta categoria.
            </p>
          </div>
        ) : (
          <>
            <div className="grid gap-x-8 gap-y-10 py-8 md:grid-cols-2 lg:grid-cols-3">
              {posts.map((post) => (
                <article key={post.slug} className="min-w-0 border-b border-border pb-6">
                  <Link href={`/noticia/${post.slug}`}>
                    {post.coverImage && (
                      <img
                        src={post.coverImage}
                        alt={post.title}
                        className="mb-4 aspect-video w-full rounded object-cover"
                        loading="lazy"
                      />
                    )}
                    <h2 className="font-serif text-2xl font-bold leading-snug hover:text-primary transition-colors text-foreground">
                      {post.title}
                    </h2>
                  </Link>
                  {post.excerpt && (
                    <p className="mt-3 text-sm text-muted-foreground line-clamp-3 leading-relaxed">
                      {post.excerpt}
                    </p>
                  )}
                  <p className="mt-3 text-xs text-muted-foreground">
                    {formatBrDate(post.publishedAt, {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}
                  </p>
                </article>
              ))}
            </div>

            {totalPages > 1 && (
              <nav
                aria-label="Paginação de notícias"
                className="mt-4 mb-6 flex flex-col items-center gap-3 border-t border-border pt-6"
              >
                <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
                  {currentPage > 1 ? (
                    <Link
                      href={buildPageHref(currentPage - 1)}
                      className="rounded-lg border border-border bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-foreground hover:border-primary hover:text-primary transition-colors"
                    >
                      ← Anterior
                    </Link>
                  ) : (
                    <span className="rounded-lg border border-border/60 bg-slate-50 px-3 py-2 text-xs sm:text-sm font-semibold text-muted-foreground/50 cursor-not-allowed">
                      ← Anterior
                    </span>
                  )}

                  {paginationItems.map((item, idx) =>
                    item === 'ellipsis' ? (
                      <span
                        key={`ellipsis-${idx}`}
                        className="px-2 py-2 text-xs sm:text-sm text-muted-foreground select-none"
                      >
                        ...
                      </span>
                    ) : item === currentPage ? (
                      <span
                        key={item}
                        aria-current="page"
                        className="rounded-lg bg-primary px-3.5 py-2 text-xs sm:text-sm font-bold text-white shadow-xs"
                      >
                        {item}
                      </span>
                    ) : (
                      <Link
                        key={item}
                        href={buildPageHref(item)}
                        className="rounded-lg border border-border bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-foreground hover:border-primary hover:text-primary transition-colors"
                      >
                        {item}
                      </Link>
                    )
                  )}

                  {currentPage < totalPages ? (
                    <Link
                      href={buildPageHref(currentPage + 1)}
                      className="rounded-lg border border-border bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-foreground hover:border-primary hover:text-primary transition-colors"
                    >
                      Próxima →
                    </Link>
                  ) : (
                    <span className="rounded-lg border border-border/60 bg-slate-50 px-3 py-2 text-xs sm:text-sm font-semibold text-muted-foreground/50 cursor-not-allowed">
                      Próxima →
                    </span>
                  )}
                </div>

                <p className="text-xs text-muted-foreground">
                  Mostrando página {currentPage} de {totalPages} ({totalPosts}{' '}
                  {totalPosts === 1 ? 'publicação no histórico' : 'publicações no histórico'})
                </p>
              </nav>
            )}
          </>
        )}
      </main>

      <Footer />
    </div>
  )
}
