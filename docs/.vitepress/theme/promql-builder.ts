export type Kind = 'counter' | 'gauge' | 'histogram'
export interface Query {
  title: string
  query: string
  note: string
}
export interface Input {
  metric: string
  kind: Kind
  by: string
  filter: string
  window: string
}

/** Prometheus names its series by convention, so the ending says most of the time what a metric is. */
export function guessKind(metric: string): Kind {
  const name = metric.replace(/\{.*$/s, '').trim()
  if (/_bucket$/.test(name)) return 'histogram'
  if (/(_total|_count|_sum)$/.test(name)) return 'counter'
  return 'gauge'
}

export const NAME = /^[a-zA-Z_:][a-zA-Z0-9_:]*$/
const LABEL = /^[a-zA-Z_][a-zA-Z0-9_]*$/
const MATCHER = /^[a-zA-Z_][a-zA-Z0-9_]*(=|!=|=~|!~)"(?:[^"\\]|\\.)*"$/

/** Splits `a="1", b=~"2"` on the commas between matchers, not on commas inside the quotes. */
const split = (filter: string) => (filter.match(/(?:[^",]|"(?:[^"\\]|\\.)*")+/g) ?? []).map((part) => part.trim()).filter(Boolean)

export function problems({ metric, by, filter }: Input): string[] {
  const out: string[] = []
  if (!NAME.test(metric)) out.push('A metric name has letters, digits, _ and : only.')
  if (by && !by.split(',').every((l) => LABEL.test(l.trim()))) out.push('Write label names with commas between them, such as job, instance.')
  if (filter && !split(filter).every((m) => MATCHER.test(m))) out.push('A filter looks like job="api". The value needs double quotes.')
  return out
}

export function buildQueries(input: Input): Query[] {
  const { metric, kind, window } = input
  const labels = input.by
    .split(',')
    .map((l) => l.trim())
    .filter(Boolean)
  const matchers = split(input.filter)
  const series = (name: string, extra = '') => {
    const all = [...matchers, extra].filter(Boolean).join(',')
    return all ? `${name}{${all}}` : name
  }
  const agg = (op: string, inner: string, more: string[] = []) => {
    const group = [...more, ...labels]
    return group.length ? `${op} by (${group.join(', ')}) (${inner})` : `${op}(${inner})`
  }
  const per = labels.length ? `, one line per ${labels.join(' and ')}` : ''

  if (kind === 'counter')
    return [
      { title: 'Per second', query: agg('sum', `rate(${series(metric)}[${window}])`), note: `How fast it grows right now${per}. This is the one for graphs and alerts.` },
      { title: 'Total in the last day', query: agg('sum', `increase(${series(metric)}[1d])`), note: 'The result can have decimals, because Prometheus fills in the edges of the window.' },
      { title: 'The five busiest', query: `topk(5, rate(${series(metric)}[${window}]))`, note: 'Shows single series, so you see which label is behind a peak.' },
      { title: 'Nothing happened', query: `${agg('sum', `rate(${series(metric)}[15m])`)} == 0`, note: 'For an alert on something that should never stop.' },
    ]
  if (kind === 'histogram') {
    const base = metric.replace(/_bucket$/, '')
    const rate = (suffix: string) => `rate(${series(base + suffix)}[${window}])`
    return [
      { title: '95th percentile', query: `histogram_quantile(0.95, ${agg('sum', rate('_bucket'), ['le'])})`, note: 'Ninety-five of a hundred were at or under this value. The label le has to stay in the sum.' },
      { title: 'Average', query: `${agg('sum', rate('_sum'))} / ${agg('sum', rate('_count'))}`, note: 'The average hides slow outliers, so look at the percentile too.' },
      { title: 'How many per second', query: agg('sum', rate('_count')), note: 'Every histogram counts its events as well.' },
    ]
  }
  return [
    { title: 'Now', query: agg('avg', series(metric)), note: `The average of all series${per}. Use sum, max or min if that fits your metric better.` },
    { title: 'Average over an hour', query: `avg_over_time(${series(metric)}[1h])`, note: 'Smooths a jumpy line. max_over_time gives the peak instead.' },
    { title: 'Change since yesterday', query: `${series(metric)} - ${series(metric)} offset 1d`, note: 'A gauge can go down, so do not use rate() on it.' },
    { title: 'Where it will be in four hours', query: `predict_linear(${series(metric)}[1h], 4 * 3600)`, note: 'Draws a straight line through the last hour. Good for disks that fill up.' },
  ]
}
