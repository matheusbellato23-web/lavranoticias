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
