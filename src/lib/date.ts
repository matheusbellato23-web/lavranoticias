export const BRAZIL_TIMEZONE = 'America/Sao_Paulo'

/**
 * Formata uma data no fuso horário oficial de Brasília (America/Sao_Paulo),
 * evitando que horários noturnos (ex.: 21h+ BRT / 00h+ UTC) exibam o dia seguinte no servidor.
 */
export function formatBrDate(
  dateInput: Date | string,
  options: Intl.DateTimeFormatOptions = {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }
): string {
  const d = new Date(dateInput)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('pt-BR', {
    ...options,
    timeZone: BRAZIL_TIMEZONE,
  })
}

/**
 * Formata uma data no padrão "DD/MM/AAAA às HH:mm" no fuso horário de Brasília.
 */
export function formatBrDateTime(dateInput: Date | string): string {
  const d = new Date(dateInput)
  if (Number.isNaN(d.getTime())) return ''
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: BRAZIL_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d)

  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00'
  return `${get('day')}/${get('month')}/${get('year')} às ${get('hour')}:${get('minute')}`
}

/**
 * Converte uma data para o formato YYYY-MM-DDTHH:mm no fuso horário America/Sao_Paulo
 * para uso em campos <input type="datetime-local" />.
 */
export function toBrazilDateTimeLocal(dateInput: Date | string = new Date()): string {
  const d = new Date(dateInput)
  if (Number.isNaN(d.getTime())) return ''
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: BRAZIL_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d)

  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00'
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`
}

/**
 * Converte uma string YYYY-MM-DDTHH:mm ou YYYY-MM-DDTHH:mm:ss (horário de Brasília) para Date UTC.
 */
export function fromBrazilDateTimeLocal(raw?: string | null): Date | null {
  if (!raw || typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed) return null

  let iso = trimmed
  if (!/[zZ]|[+-]\d{2}:\d{2}$/.test(trimmed)) {
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
      iso = `${trimmed}:00-03:00`
    } else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(trimmed)) {
      iso = `${trimmed}-03:00`
    } else {
      iso = `${trimmed}-03:00`
    }
  }

  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d
}
