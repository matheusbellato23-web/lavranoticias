import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { getCurrentAdmin } from '@/lib/auth'
import { getSiteSeoSettings, normalizeLookerStudioEmbedUrl } from '@/lib/seo'
import { isValidGaMeasurementId, isValidGtmId } from '@/lib/analytics-events'

function extractGoogleVerificationToken(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  // If user pasted the full <meta name="google-site-verification" content="..." /> tag, extract content
  const match = trimmed.match(/content=["']([^"']+)["']/i)
  return match ? match[1].trim() : trimmed
}

export async function GET() {
  const admin = await getCurrentAdmin()
  if (!admin) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  const settings = await getSiteSeoSettings()
  return NextResponse.json(settings)
}

export async function PUT(request: Request) {
  const admin = await getCurrentAdmin()
  if (!admin) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  try {
    const body = await request.json()
    const gaMeasurementId = String(body.gaMeasurementId || '').trim().toUpperCase()
    const gtmId = String(body.gtmId || '').trim().toUpperCase()
    const googleSiteVerification = extractGoogleVerificationToken(
      String(body.googleSiteVerification || '')
    )
    const defaultDescription = String(body.defaultDescription || '').trim()
    const defaultOgImage = String(body.defaultOgImage || '').trim()
    const gaPropertyId = String(body.gaPropertyId || '').trim()
    const reportRecipientEmail = String(body.reportRecipientEmail || '').trim()
    const reportFrequency =
      String(body.reportFrequency || '').trim().toLowerCase() === 'biweekly'
        ? 'biweekly'
        : 'monthly'
    const reportEnabled = Boolean(body.reportEnabled)
    const lookerStudioEmbedUrl = normalizeLookerStudioEmbedUrl(
      String(body.lookerStudioEmbedUrl || '')
    )

    if (
      lookerStudioEmbedUrl &&
      !lookerStudioEmbedUrl.startsWith('https://lookerstudio.google.com/embed/')
    ) {
      return NextResponse.json(
        {
          error:
            'URL do Looker Studio inválida. Use o link de incorporação começando com https://lookerstudio.google.com/embed/.',
        },
        { status: 400 }
      )
    }

    if (gaMeasurementId && !isValidGaMeasurementId(gaMeasurementId)) {
      return NextResponse.json(
        { error: 'ID do Google Analytics inválido. Use o formato G-XXXXXXXXXX.' },
        { status: 400 }
      )
    }

    if (gtmId && !isValidGtmId(gtmId)) {
      return NextResponse.json(
        { error: 'ID do Google Tag Manager inválido. Use o formato GTM-XXXXXXX.' },
        { status: 400 }
      )
    }

    if (gaPropertyId && !/^\d+$/.test(gaPropertyId)) {
      return NextResponse.json(
        { error: 'Property ID do GA4 deve conter apenas números (ex: 123456789).' },
        { status: 400 }
      )
    }

    const pairs: { key: string; value: string }[] = [
      { key: 'ga_measurement_id', value: gaMeasurementId },
      { key: 'gtm_id', value: gtmId },
      { key: 'google_site_verification', value: googleSiteVerification },
      { key: 'seo_default_description', value: defaultDescription },
      { key: 'seo_default_og_image', value: defaultOgImage },
      { key: 'ga_property_id', value: gaPropertyId },
      { key: 'analytics_report_email', value: reportRecipientEmail },
      { key: 'analytics_report_frequency', value: reportFrequency },
      { key: 'analytics_report_enabled', value: String(reportEnabled) },
      { key: 'looker_studio_embed_url', value: lookerStudioEmbedUrl },
    ]

    for (const pair of pairs) {
      await prisma.siteSetting.upsert({
        where: { key: pair.key },
        update: { value: pair.value },
        create: { key: pair.key, value: pair.value },
      })
    }

    revalidatePath('/', 'layout')

    const updated = await getSiteSeoSettings()
    return NextResponse.json({
      success: true,
      settings: updated,
    })
  } catch (error) {
    console.error('Update SEO settings error:', error)
    return NextResponse.json({ error: 'Erro ao salvar configurações' }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const admin = await getCurrentAdmin()
  if (!admin) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  if (admin.role !== 'ADMIN') {
    return NextResponse.json(
      { error: 'Apenas administradores podem alterar a URL do relatório incorporado.' },
      { status: 403 }
    )
  }

  try {
    const body = await request.json()
    const lookerStudioEmbedUrl = normalizeLookerStudioEmbedUrl(
      String(body.lookerStudioEmbedUrl || '')
    )

    if (
      lookerStudioEmbedUrl &&
      !lookerStudioEmbedUrl.startsWith('https://lookerstudio.google.com/embed/')
    ) {
      return NextResponse.json(
        {
          error:
            'URL do Looker Studio inválida. Informe o link de incorporação (https://lookerstudio.google.com/embed/...) ou de visualização do relatório.',
        },
        { status: 400 }
      )
    }

    await prisma.siteSetting.upsert({
      where: { key: 'looker_studio_embed_url' },
      update: { value: lookerStudioEmbedUrl },
      create: { key: 'looker_studio_embed_url', value: lookerStudioEmbedUrl },
    })

    revalidatePath('/', 'layout')

    const updated = await getSiteSeoSettings()
    return NextResponse.json({
      success: true,
      settings: updated,
    })
  } catch (error) {
    console.error('Patch Looker Studio embed URL error:', error)
    return NextResponse.json(
      { error: 'Erro ao atualizar a URL de incorporação do Looker Studio' },
      { status: 500 }
    )
  }
}
