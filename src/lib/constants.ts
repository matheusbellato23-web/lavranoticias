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
  { name: 'Lavras', slug: 'lavras' },
  { name: 'SP e Brasil', slug: 'sp-e-brasil' },
  { name: 'Segurança e Defesa Civil', slug: 'seguranca-e-defesa-civil' },
  { name: 'Guarulhos e Alto Tietê', slug: 'guarulhos-e-alto-tiete' },
  { name: 'Obras e Zeladoria', slug: 'obras-e-zeladoria' },
  { name: 'Saúde', slug: 'saude' },
  { name: 'Educação', slug: 'educacao' },
  { name: 'Turismo e Gastronomia', slug: 'turismo-e-gastronomia' },
  { name: 'Meio Ambiente', slug: 'meio-ambiente' },
  { name: 'Social', slug: 'social' },
  { name: 'Lazer e Eventos', slug: 'lazer-e-eventos' },
  { name: 'Esporte', slug: 'esporte' },
  { name: 'Arte e Cultura', slug: 'arte-e-cultura' },
  { name: 'Denúncias', slug: 'denuncias' },
  { name: 'Mundo', slug: 'mundo' },
]

export const EMERGENCY_NUMBERS = [
  { label: 'Polícia Militar', num: '190' },
  { label: 'Guarda Civil Municipal (GCM)', num: '153' },
  { label: 'SAMU (Socorro Urgente)', num: '192' },
  { label: 'Corpo de Bombeiros', num: '193' },
  { label: 'Prefeitura de Guarulhos (Zeladoria)', num: '156' },
]
