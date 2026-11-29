import { prisma } from '@/lib/prisma'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import Topbar from '@/components/layout/Topbar'
import Navbar from '@/components/layout/Navbar'
import Footer from '@/components/layout/Footer'
import AdBanner from '@/components/ui/AdBanner'
import { SITE_URL, SITE_NAME, DEFAULT_OG_IMAGE } from '@/lib/constants'
import type { Metadata } from 'next'

export const dynamic = 'force-dynamic'

interface CategoryPageProps {
  params: {
    slug: string
  }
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

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const category = await findCategoryBySlug(params.slug)

  if (!category) {
    return { title: 'Categoria não encontrada — Lavras Notícias' }
  }

  const desc = `Notícias de ${category.name} no ${SITE_NAME}, portal comunitário do bairro Lavras em Guarulhos (SP).`
  const ogImg = `${SITE_URL}${DEFAULT_OG_IMAGE}`
  return {
    title: `${category.name} — ${SITE_NAME}`,
    description: desc,
    keywords: [category.name, 'Lavras', 'Guarulhos', 'Notícias', SITE_NAME],
    alternates: {
      canonical: `/categoria/${params.slug}`,
    },
    openGraph: {
      title: `${category.name} — ${SITE_NAME}`,
      description: desc,
      url: `${SITE_URL}/categoria/${params.slug}`,
      siteName: SITE_NAME,
      locale: 'pt_BR',
      type: 'website',
      images: [{ url: ogImg, alt: `${category.name} — ${SITE_NAME}` }],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${category.name} — ${SITE_NAME}`,
      description: desc,
      images: [ogImg],
    },
  }
}

export default async function CategoryPage({ params }: CategoryPageProps) {
  const category = await findCategoryBySlug(params.slug)

  if (!category) {
    notFound()
  }

  const posts = await prisma.post.findMany({
    where:
      category.slug === 'todas-as-noticias'
        ? { published: true }
        : {
            published: true,
            OR: [
              { categoryId: category.id },
              { categories: { some: { id: category.id } } },
            ],
          },
    orderBy: { publishedAt: 'desc' },
  })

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
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-5">
          <Link
            href="/"
            aria-label="Lavras Notícias — página inicial"
            className="flex items-center gap-3"
          >
            <img
              src="/assets/logo-lavras-v2.png"
              alt="Logo Lavras Notícias"
              className="h-14 w-auto"
            />
            <span className="font-display text-2xl uppercase sm:text-3xl text-foreground">
              Lavras <span className="text-accent">Notícias</span>
            </span>
          </Link>
        </div>
        <Navbar />
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
        <Link
          href="/"
          className="text-sm font-semibold text-accent hover:underline inline-block"
        >
          ← Voltar à capa
        </Link>
        <h1 className="mt-6 border-b-2 border-foreground pb-4 font-display text-3xl uppercase break-words md:text-4xl text-foreground">
          {category.name}
        </h1>

        {/* Publicidade Rotativa (970x250 / 728x90 / 300x250) acima do grid com fotos */}
        <AdBanner position="top" format="rotativo" />

        {posts.length === 0 ? (
          <div className="min-h-64 border-b border-border py-16">
            <p className="font-serif text-xl text-muted-foreground">
              Nenhuma notícia publicada nesta categoria.
            </p>
          </div>
        ) : (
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
                  {new Date(post.publishedAt).toLocaleDateString('pt-BR', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </p>
              </article>
            ))}
          </div>
        )}
      </main>

      <Footer />
    </div>
  )
}
