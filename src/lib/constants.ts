export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://lavrasnoticias.com'
export const SITE_NAME = 'Lavras Notícias'
export const SITE_TAGLINE = 'Informações de Confiança'
export const SITE_DESCRIPTION =
  'Jornal digital comunitário e independente de Lavras e região — Guarulhos, São Paulo. Notícias locais, trânsito, obras, prefeitura, utilidade pública, agenda, vagas de emprego e informações de confiança.'
export const DEFAULT_OG_IMAGE = '/assets/hero-bairro.jpg'
export const INSTAGRAM_URL = 'https://www.instagram.com/lavras_noticias/'

export interface CategoryDef {
  name: string
  slug: string
}

export const CATEGORIES_LIST: CategoryDef[] = [
  { name: 'Todas as Notícias', slug: 'todas-as-noticias' },
  { name: 'Bairro (Lavras)', slug: 'bairro' },
  { name: 'Geral (São Paulo e Brasil)', slug: 'geral' },
  { name: 'Defesa Civil e Segurança', slug: 'seguranca' },
  { name: 'Trânsito (Guarulhos e Alto Tietê)', slug: 'transito' },
  { name: 'Obras e Zeladoria', slug: 'obras' },
  { name: 'Transporte', slug: 'transporte' },
  { name: 'Turismo e Gastronomia', slug: 'turismo-e-gastronomia' },
  { name: 'Vagas de Emprego e Concursos', slug: 'vagas-de-emprego-e-concursos' },
  { name: 'Saúde', slug: 'saude' },
  { name: 'Educação', slug: 'educacao' },
  { name: 'Limpeza', slug: 'limpeza' },
  { name: 'Iluminação', slug: 'iluminacao' },
  { name: 'Prefeitura', slug: 'prefeitura' },
  { name: 'Comércio', slug: 'comercio' },
  { name: 'Eventos', slug: 'eventos' },
  { name: 'Esporte', slug: 'esporte' },
  { name: 'Cultura', slug: 'cultura' },
  { name: 'Reclamações', slug: 'reclamacoes' },
  { name: 'Histórias', slug: 'historias' },
]

export const EMERGENCY_NUMBERS = [
  { label: 'Polícia Militar', num: '190' },
  { label: 'Guarda Civil Municipal (GCM)', num: '153' },
  { label: 'SAMU (Socorro Urgente)', num: '192' },
  { label: 'Corpo de Bombeiros', num: '193' },
  { label: 'Prefeitura de Guarulhos (Zeladoria)', num: '156' },
]
