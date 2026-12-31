export type Task = 'config' | 'rules' | 'test' | 'metrics' | 'query' | 'tsdb' | 'ready'
export type Runner = 'binary' | 'docker' | 'container'

export interface Input {
  task: Task
  runner: Runner
  /** File path, address or query target, depending on the task. */
  target: string
  query?: string
  tag?: string
  container?: string
}

export const defaults: Record<Task, string> = {
  config: 'prometheus.yml',
  rules: 'rules/node.yml',
  test: 'tests/node_test.yml',
  metrics: 'http://localhost:9100/metrics',
  query: 'http://localhost:9090',
  tsdb: 'data/',
  ready: 'http://localhost:9090',
}

/** Quotes a value for sh only when it needs it, so the common case stays readable. */
export function quote(value: string): string {
  return /^[\w@%+=:,./-]+$/.test(value) ? value : `'${value.replace(/'/g, `'\\''`)}'`
}

/** A leading dash would be read as a flag. */
function path(value: string): string {
  return quote(value.startsWith('-') ? `./${value}` : value)
}

export function build(input: Input): { command: string; notes: string[] } {
  const { task, runner } = input
  const target = input.target.trim() || defaults[task]
  const image = `prom/prometheus:${(input.tag ?? '').trim().replace(/[^\w.-]/g, '') || 'v3.16.0'}`
  const container = quote((input.container ?? '').trim() || 'prometheus')
  const notes: string[] = []
  const isFile = task === 'config' || task === 'rules' || task === 'test'

  let args = ''
  if (task === 'config') args = `check config ${path(target)}`
  if (task === 'rules') args = `check rules ${path(target)}`
  if (task === 'test') args = `test rules ${path(target)}`
  if (task === 'metrics') args = 'check metrics'
  if (task === 'query') args = `query instant ${quote(target)} ${quote((input.query ?? '').trim() || 'up == 0')}`
  if (task === 'ready') args = `check ready --url=${quote(target)}`
  if (task === 'tsdb') args = `tsdb analyze ${path(target)}`

  if (task === 'config') notes.push('Follows rule_files and checks every rule file it finds.')
  if (task === 'test') notes.push('rule_files inside the test file are read relative to the test file.')
  if (task === 'metrics') notes.push('Reads the metrics from standard input, so curl fetches them first.')

  if (runner === 'binary') {
    if (task === 'metrics') return { command: `curl -s ${quote(target)} | promtool ${args}`, notes }
    return { command: `promtool ${args}`, notes }
  }

  if (runner === 'docker') {
    if (task === 'metrics') {
      return { command: `curl -s ${quote(target)} | docker run --rm -i --entrypoint promtool ${image} ${args}`, notes }
    }
    if (isFile) {
      if (target.startsWith('/')) {
        const dir = target.slice(0, target.lastIndexOf('/')) || '/'
        const file = target.slice(target.lastIndexOf('/') + 1)
        notes.push('Only the folder of this file is mounted. Files it points to outside that folder are not found.')
        const command = args.replace(path(target), () => path(file))
        return { command: `docker run --rm -v ${quote(dir)}:/etc/prometheus:ro -w /etc/prometheus --entrypoint promtool ${image} ${command}`, notes }
      }
      if (target.startsWith('../')) notes.push('Run it from the parent folder instead: a path starting with ../ is outside the mounted folder.')
      notes.push('Run it from the folder that holds prometheus.yml. That folder is mounted at /etc/prometheus.')
      return { command: `docker run --rm -v "$PWD:/etc/prometheus:ro" -w /etc/prometheus --entrypoint promtool ${image} ${args}`, notes }
    }
    notes.push('This one needs a running server, so it runs inside the server\'s container.')
  }

  if (task === 'metrics') return { command: `curl -s ${quote(target)} | docker exec -i ${container} promtool ${args}`, notes }
  if (task === 'tsdb') return { command: `docker exec ${container} promtool tsdb analyze /prometheus`, notes: [...notes, '/prometheus is the data folder in the official image.'] }
  if (isFile) {
    notes.push('The path is the one inside the container, where the config is usually in /etc/prometheus.')
    if (!target.startsWith('/')) args = args.replace(path(target), () => path(`/etc/prometheus/${target.replace(/^\.\//, '')}`))
  }
  if (task === 'query' || task === 'ready') notes.push('localhost here is the container itself, so port 9090 is right even if another port is published.')
  return { command: `docker exec ${container} promtool ${args}`, notes }
}
