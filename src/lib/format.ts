const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

export function formatDay(day: string | null | undefined): string {
  if (!day) return '—'
  const date = new Date(`${day.slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return day
  return DATE_FORMAT.format(date)
}

export function niceMax(value: number): number {
  if (value <= 10) return 10
  if (value <= 50) return Math.ceil(value / 10) * 10
  if (value <= 100) return Math.ceil(value / 20) * 20
  if (value <= 400) return Math.ceil(value / 100) * 100
  const step = 10 ** Math.floor(Math.log10(value))
  return Math.ceil(value / step) * step
}
