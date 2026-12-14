export type PostEditorialStatus = 'published' | 'scheduled' | 'draft'

/**
 * Determina o estado editorial real de uma matéria combinando o flag `published` e a data `publishedAt`.
 */
export function getPostEditorialStatus(
  post: { published: boolean; publishedAt: Date | string },
  now: Date = new Date()
): PostEditorialStatus {
  if (!post.published) return 'draft'
  const pubTime = new Date(post.publishedAt).getTime()
  if (Number.isNaN(pubTime)) return 'published'
  return pubTime > now.getTime() ? 'scheduled' : 'published'
}

/**
 * Verifica se uma matéria já pode ser exibida publicamente aos leitores.
 */
export function isPostPubliclyVisible(
  post: { published: boolean; publishedAt: Date | string },
  now: Date = new Date()
): boolean {
  return getPostEditorialStatus(post, now) === 'published'
}

/**
 * Filtro Prisma reutilizável para garantir que apenas matérias já publicadas
 * com data/hora vencida (<= agora) apareçam no portal público.
 */
export function getPublicPostWhere(now: Date = new Date()) {
  return {
    published: true,
    publishedAt: { lte: now },
  }
}
