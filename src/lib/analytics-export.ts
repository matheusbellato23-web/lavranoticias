import { toPng } from 'html-to-image'
import { jsPDF } from 'jspdf'

async function waitForAssetsReady(element: HTMLElement): Promise<void> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready
    } catch {
      // Segue mesmo se font loading falhar
    }
  }

  const images = Array.from(element.querySelectorAll('img'))
  await Promise.all(
    images.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete) {
            resolve()
            return
          }
          const done = () => resolve()
          img.addEventListener('load', done, { once: true })
          img.addEventListener('error', done, { once: true })
          setTimeout(done, 2500)
        })
    )
  )
}

async function captureElementPngDataUrl(element: HTMLElement): Promise<{
  dataUrl: string
  width: number
  height: number
}> {
  await waitForAssetsReady(element)

  const dataUrl = await toPng(element, {
    pixelRatio: 2,
    backgroundColor: '#ffffff',
    cacheBust: true,
    filter: (node) => {
      if (node instanceof HTMLElement && node.classList.contains('no-export')) {
        return false
      }
      return true
    },
  })

  const dims = await new Promise<{ width: number; height: number }>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve({ width: img.naturalWidth || img.width, height: img.naturalHeight || img.height })
    img.onerror = () => reject(new Error('Falha ao processar imagem capturada.'))
    img.src = dataUrl
  })

  return { dataUrl, ...dims }
}

export async function exportElementToPng(
  element: HTMLElement,
  fileBaseName: string
): Promise<void> {
  const { dataUrl } = await captureElementPngDataUrl(element)
  const link = document.createElement('a')
  link.download = `${fileBaseName}.png`
  link.href = dataUrl
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

export async function exportElementToPdf(
  element: HTMLElement,
  fileBaseName: string
): Promise<void> {
  const { dataUrl, width, height } = await captureElementPngDataUrl(element)

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  })

  const pageWidth = pdf.internal.pageSize.getWidth() // 210mm
  const pageHeight = pdf.internal.pageSize.getHeight() // 297mm
  const margin = 10
  const contentWidth = pageWidth - margin * 2 // 190mm
  const usableHeight = pageHeight - margin * 2 // 277mm

  const renderedHeight = (height * contentWidth) / Math.max(1, width)
  let remainingHeight = renderedHeight
  let positionY = margin

  pdf.addImage(dataUrl, 'PNG', margin, positionY, contentWidth, renderedHeight, undefined, 'FAST')
  remainingHeight -= usableHeight

  while (remainingHeight > 0.5) {
    positionY -= usableHeight
    pdf.addPage()
    pdf.addImage(dataUrl, 'PNG', margin, positionY, contentWidth, renderedHeight, undefined, 'FAST')
    remainingHeight -= usableHeight
  }

  pdf.save(`${fileBaseName}.pdf`)
}

export interface CapturedReportImage {
  dataUrl: string
  width: number
  height: number
  capturedAt: string
}

interface RegionCaptureWindow extends Window {
  CropTarget?: {
    fromElement: (element: Element) => Promise<unknown>
  }
}

interface RegionCaptureTrack extends MediaStreamTrack {
  cropTo?: (target: unknown) => Promise<void>
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function nextAnimationFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()))
}

/**
 * Captura a visualização real renderizada dentro de um container (incluindo iframes cross-origin)
 * utilizando Screen Capture API da guia atual e Region Capture quando disponível.
 */
export async function captureEmbeddedAreaScreenshot(
  containerEl: HTMLElement
): Promise<CapturedReportImage> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getDisplayMedia !== 'function'
  ) {
    throw new Error('UNSUPPORTED_CAPTURE')
  }

  containerEl.scrollIntoView({ behavior: 'instant' as ScrollBehavior, block: 'start' })
  await sleep(120)

  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: { displaySurface: 'browser' } as MediaTrackConstraints,
    audio: false,
    preferCurrentTab: true,
    selfBrowserSurface: 'include',
  } as DisplayMediaStreamOptions)

  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.style.position = 'fixed'
  video.style.left = '-99999px'
  video.style.top = '0'
  video.style.width = '1px'
  video.style.height = '1px'
  document.body.appendChild(video)

  try {
    const [videoTrack] = stream.getVideoTracks()
    let usedCropTarget = false

    const win = window as RegionCaptureWindow
    const track = videoTrack as RegionCaptureTrack | undefined
    if (win.CropTarget?.fromElement && track?.cropTo) {
      try {
        const cropTarget = await win.CropTarget.fromElement(containerEl)
        await track.cropTo(cropTarget)
        usedCropTarget = true
      } catch {
        // Fallback para recorte via boundingClientRect se cropTo falhar
        usedCropTarget = false
      }
    }

    video.srcObject = stream
    await new Promise<void>((resolve, reject) => {
      const onLoaded = () => resolve()
      const onError = () => reject(new Error('Falha ao inicializar fluxo de captura de tela.'))
      video.addEventListener('loadedmetadata', onLoaded, { once: true })
      video.addEventListener('error', onError, { once: true })
      setTimeout(() => resolve(), 1500)
    })

    await video.play()
    if (usedCropTarget) {
      await sleep(180)
    }
    await nextAnimationFrame()
    await nextAnimationFrame()

    const vidW = video.videoWidth || window.innerWidth
    const vidH = video.videoHeight || window.innerHeight

    let sx = 0
    let sy = 0
    let sw = vidW
    let sh = vidH

    if (!usedCropTarget) {
      const rect = containerEl.getBoundingClientRect()
      const scaleX = vidW / Math.max(1, window.innerWidth)
      const scaleY = vidH / Math.max(1, window.innerHeight)

      const rawX = Math.max(0, Math.round(rect.left * scaleX))
      const rawY = Math.max(0, Math.round(rect.top * scaleY))
      const rawRight = Math.min(vidW, Math.round(rect.right * scaleX))
      const rawBottom = Math.min(vidH, Math.round(rect.bottom * scaleY))

      if (rawRight - rawX > 40 && rawBottom - rawY > 40) {
        sx = rawX
        sy = rawY
        sw = rawRight - rawX
        sh = rawBottom - rawY
      }
    }

    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, sw)
    canvas.height = Math.max(1, sh)

    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Contexto gráfico 2D indisponível para captura.')
    }

    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height)

    return {
      dataUrl: canvas.toDataURL('image/png'),
      width: canvas.width,
      height: canvas.height,
      capturedAt: new Date().toISOString(),
    }
  } finally {
    video.pause()
    video.srcObject = null
    if (video.parentNode) {
      video.parentNode.removeChild(video)
    }
    stream.getTracks().forEach((track) => track.stop())
  }
}

export function downloadCapturedImageAsPng(
  capture: CapturedReportImage,
  fileBaseName: string
): void {
  const link = document.createElement('a')
  link.download = `${fileBaseName}.png`
  link.href = capture.dataUrl
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

export function downloadCapturedImageAsPdf(
  capture: CapturedReportImage,
  fileBaseName: string,
  meta?: {
    title?: string
    domain?: string
    capturedAtLabel?: string
  }
): void {
  const orientation: 'landscape' | 'portrait' =
    capture.width > capture.height * 1.1 ? 'landscape' : 'portrait'

  const pdf = new jsPDF({
    orientation,
    unit: 'mm',
    format: 'a4',
    compress: true,
  })

  const pageWidth = pdf.internal.pageSize.getWidth()
  const pageHeight = pdf.internal.pageSize.getHeight()
  const margin = 10
  const headerHeight = 14
  const contentWidth = pageWidth - margin * 2
  const maxImageHeight = pageHeight - margin * 2 - headerHeight

  const title = meta?.title || 'Lavras Notícias — Google Analytics 4'
  const domainText = meta?.domain || 'lavrasnoticias.com'
  const capturedLabel =
    meta?.capturedAtLabel ||
    new Date(capture.capturedAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })

  pdf.setTextColor(15, 23, 42)
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(11)
  pdf.text(title, margin, margin + 4.5)

  pdf.setTextColor(100, 116, 139)
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(8.5)
  pdf.text(`${domainText}  •  Capturado em ${capturedLabel}`, margin, margin + 9.5)

  pdf.setDrawColor(226, 232, 240)
  pdf.line(margin, margin + 11.5, pageWidth - margin, margin + 11.5)

  const imgRatio = capture.width / Math.max(1, capture.height)
  let drawWidth = contentWidth
  let drawHeight = drawWidth / imgRatio

  if (drawHeight > maxImageHeight) {
    drawHeight = maxImageHeight
    drawWidth = drawHeight * imgRatio
  }

  const offsetX = margin + (contentWidth - drawWidth) / 2
  const offsetY = margin + headerHeight

  pdf.addImage(capture.dataUrl, 'PNG', offsetX, offsetY, drawWidth, drawHeight, undefined, 'FAST')
  pdf.save(`${fileBaseName}.pdf`)
}
