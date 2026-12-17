import type { Launch, Service } from '../types'

type Proc = {
  pid: number
  ppid: number
  start: string
  seconds: number
  command: string
}
export type Snapshot = {
  self: number
  procs: Map<number, Proc>
  ports: Map<number, number[]>
}
export type Candidate = Proc & { kind: string; ports: number[] }
export type Details = { cwd?: string; session?: string }

const SHELL = /^-?(\S*\/)?(zsh|bash|sh|dash|fish)( |$)/
const CLAUDE = /^(\S*\/)?claude( |$)/
const HIDDEN = /^(\/System\/|(\/usr)?\/lib\/systemd\/|\/usr\/libexec\/|\/usr\/sbin\/|\/Library\/|\/Applications\/)|\.app\/Contents\//
const RUNTIME = /^(\S*\/)?(node|yarn|npm|pnpm|bun|ruby|bundle|tailwindcss|esbuild)( |$)/
const NOT_WEB = new Set([
  'postgres', 'redis', 'mysql', 'mongodb', 'memcached', 'sidekiq', 'solid queue', 'css watch', 'js watch',
])
const SETTLED_SECONDS = 30

export const processKey = (one: { pid: number; start: string }): string =>
  `${one.pid}@${one.start}`

const parseElapsed = (text: string): number => {
  const [clock = '', days = '0'] = text.split('-').reverse()
  return clock.split(':').reduce((sum, part) => sum * 60 + Number(part), 0) + Number(days) * 86400
}

const formatUptime = (seconds: number): string => {
  if (seconds < 60) return '<1m'
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`
  return `${Math.floor(seconds / 86400)}d`
}

export const parseSnapshot = (text: string): Snapshot => {
  const procs = new Map<number, Proc>()
  const ports = new Map<number, number[]>()
  let self = 0
  let section = ''
  let pid = 0
  let last: Proc | undefined
  for (const line of text.split('\n')) {
    if (section !== 'ps' && line.startsWith('@')) {
      const [name = '', value] = line.slice(1).split(' ')
      section = name
      if (name === 'self') self = Number(value)
      continue
    }
    if (section === 'lsof') {
      if (line.startsWith('p')) pid = Number(line.slice(1))
      const port = line.startsWith('n') ? /:(\d+)$/.exec(line)?.[1] : undefined
      if (port) {
        const list = ports.get(pid) ?? []
        if (!list.includes(Number(port))) ports.set(pid, [...list, Number(port)])
      }
    }
    if (section === 'ps') {
      const row = /^\s*(\d+)\s+(\d+)\s+(\w+\s+\w+\s+\d+\s+[\d:]+\s+\d+)\s+([\d:-]+)\s+(.*)$/.exec(line)
      if (!row) {
        if (last) last.command += `\n${line}`
        continue
      }
      const [, id, parent, start = '', elapsed = '', command = ''] = row
      last = {
        pid: Number(id),
        ppid: Number(parent),
        start: start.replace(/\s+/g, ' '),
        seconds: parseElapsed(elapsed),
        command: command.trimEnd(),
      }
      procs.set(last.pid, last)
    }
  }
  return { self, procs, ports }
}

const executable = (command: string): string =>
  (command.split(' ')[0] ?? '').split('/').pop() ?? ''

const workerKind = (command: string): string | undefined => {
  if (/^sidekiq \d/.test(command)) return 'sidekiq'
  if (/^solid-queue-/.test(command)) return 'solid queue'
  if (!RUNTIME.test(command)) return undefined
  if (/(^|[ /])sidekiq( |$)/.test(command)) return 'sidekiq'
  if (/(^|[ /])bin\/jobs( |$)/.test(command)) return 'solid queue'
  if (!/--watch( |=|$)|tailwindcss:watch|watch:css/.test(command)) return undefined
  return /css|tailwind/.test(command) ? 'css watch' : 'js watch'
}

const KNOWN: [RegExp, string][] = [
  [/^puma[: ]|\bpuma( |$)|\brails (s|server)( |$)/, 'puma'],
  [/passenger/i, 'passenger'],
  [/^next-server|\/next (dev|start)/, 'next'],
  [/(^|\/)postgres(:| |$)/, 'postgres'],
  [/(^|\/)redis-server/, 'redis'],
  [/(^|\/)mysqld/, 'mysql'],
  [/(^|\/)mongod( |$)/, 'mongodb'],
  [/(^|\/)memcached/, 'memcached'],
  [/(^|\/)nginx(:| |$)/, 'nginx'],
  [/\/vite(\.js)?( |$)/, 'vite'],
  [/^\S*\/Python( |$)/, 'python'],
]

const listenerKind = (command: string): string | undefined => {
  const known = KNOWN.find(([pattern]) => pattern.test(command))
  if (known) return known[1]
  if (CLAUDE.test(command) || HIDDEN.test(command)) return undefined
  return executable(command).replace(/:$/, '').toLowerCase() || undefined
}

const ancestors = (snap: Snapshot, pid: number): Proc[] => {
  const chain: Proc[] = []
  let one = snap.procs.get(snap.procs.get(pid)?.ppid ?? 0)
  while (one && one.pid > 1 && !chain.includes(one)) {
    chain.push(one)
    one = snap.procs.get(one.ppid)
  }
  return chain
}

export const findCandidates = (snap: Snapshot): Candidate[] => {
  const all = new Map<number, Candidate>()
  for (const proc of snap.procs.values()) {
    const ports = snap.ports.get(proc.pid) ?? []
    if (SHELL.test(proc.command)) continue
    const kind = ports.length ? listenerKind(proc.command) : workerKind(proc.command)
    if (kind) all.set(proc.pid, { ...proc, kind, ports })
  }
  const masters = new Map<number, Candidate>()
  for (const one of all.values()) {
    const top = ancestors(snap, one.pid).filter(up => all.get(up.pid)?.kind === one.kind).pop()
    const master = all.get(top?.pid ?? one.pid) ?? one
    const merged = masters.get(master.pid)?.ports ?? master.ports
    const ports = [...new Set([...merged, ...one.ports])].sort((a, b) => a - b)
    masters.set(master.pid, { ...master, ports })
  }
  return [...masters.values()]
}

export const isOwnedProcess = (
  snap: Snapshot,
  one: Candidate,
  session: string,
  envSession: string | undefined,
  owned: ReadonlySet<string>,
): boolean => {
  const chain = ancestors(snap, one.pid)
  const at = chain.findIndex(up => up.pid === snap.self)
  if (at >= 0) return at > 0 && SHELL.test(chain[at - 1]?.command ?? '')
  return envSession === session || owned.has(processKey(one))
}

export const parseDetails = (text: string): Map<number, Details> => {
  const found = new Map<number, Details>()
  let isEnv = false
  let pid = 0
  for (const line of text.split('\n')) {
    if (line.startsWith('@')) isEnv = line === '@env'
    else if (isEnv) {
      const [id, value = ''] = line.split(' CLAUDE_CODE_SESSION_ID=')
      if (value) found.set(Number(id), { ...found.get(Number(id)), session: value })
    } else if (line.startsWith('p')) pid = Number(line.slice(1))
    else if (line.startsWith('n/')) found.set(pid, { ...found.get(pid), cwd: line.slice(1) })
  }
  return found
}

const folderName = (cwd: string | undefined): string => {
  const parts = (cwd ?? '').split('/').filter(Boolean)
  const last = parts.pop() ?? ''
  return /^(pg|pgdata|data|postgres)$/.test(last) ? (parts.pop() ?? last) : last
}

export const buildServices = (
  candidates: readonly Candidate[],
  details: ReadonlyMap<number, Details>,
): Service[] =>
  candidates.map(one => {
    const cwd = details.get(one.pid)?.cwd
    const folder = folderName(cwd)
    const port = one.ports[0] ?? null
    const key = `${one.kind}:${port ?? cwd ?? ''}`
    const label = folder ? `${folder} · ${one.kind}` : one.kind
    return {
      id: `${key}@${one.pid}`,
      key,
      label,
      defaultLabel: label,
      kind: one.kind,
      port,
      extraPorts: Math.max(0, one.ports.length - 1),
      isWeb: port !== null && !NOT_WEB.has(one.kind),
      isUp: true,
      uptime: formatUptime(one.seconds),
      isSettled: one.seconds >= SETTLED_SECONDS,
      target: { pid: one.pid, start: one.start },
    }
  })

export const parseContainers = (
  text: string,
  now: number,
): { startedAt: number; service: Service }[] =>
  text.split('\n').flatMap(line => {
    const [id, rawName = '', image = '', started = '', rawPorts = '{}'] = line.split('\t')
    if (!id || !rawName) return []
    const name = rawName.replace(/^\//, '')
    const bindings = Object.values(
      (JSON.parse(rawPorts) ?? {}) as Record<string, { HostPort: string }[] | null>,
    )
    const ports = [...new Set(bindings.flatMap(list => (list ?? []).map(one => Number(one.HostPort))))]
      .filter(port => port > 0)
      .sort((a, b) => a - b)
    const startedAt = Date.parse(started.replace(/(\.\d{3})\d*Z$/, '$1Z'))
    const seconds = Math.floor((now - startedAt) / 1000)
    return [{
      startedAt,
      service: {
        id: `docker:${id}`,
        key: `docker:${name}`,
        label: `${name} · docker`,
        defaultLabel: `${name} · docker`,
        kind: 'docker',
        port: ports[0] ?? null,
        extraPorts: Math.max(0, ports.length - 1),
        isWeb: ports.length > 0 && !/postgres|postgis|pgvector|redis|valkey|mysql|mariadb|mongo|memcached/.test(image),
        isUp: true,
        uptime: formatUptime(seconds),
        isSettled: seconds >= SETTLED_SECONDS,
        target: { container: id },
      },
    }]
  })

const asDown = (one: Service): Service => ({ ...one, isUp: false, uptime: '' })

export const mergeMine = (before: readonly Service[], now: readonly Service[]): Service[] => {
  const keys = new Set(now.map(one => one.key))
  return [...now, ...before.filter(one => !keys.has(one.key) && (one.isSettled || !one.isUp)).map(asDown)]
}

export const pickOthers = (
  picked: Readonly<Record<string, Service>>,
  available: readonly Service[],
  mine: readonly Service[],
): Service[] => {
  const own = new Set(mine.filter(one => one.isUp).map(one => one.key))
  return Object.entries(picked)
    .filter(([key]) => !own.has(key))
    .map(([key, saved]) => available.find(one => one.key === key) ?? asDown(saved))
}

export const aliasKey = (one: Service): string => `${one.key}|${one.defaultLabel ?? one.label}`

export const applyAliases = (
  list: readonly Service[],
  aliases: Readonly<Record<string, string>>,
): Service[] =>
  list.map(one => {
    const defaultLabel = one.defaultLabel ?? one.label
    return { ...one, defaultLabel, label: aliases[aliasKey(one)] ?? defaultLabel }
  })

const ICONS: Readonly<Record<string, string>> = {
  python: '🐍',
  puma: '💎',
  ruby: '💎',
  postgres: '🐘',
  mysql: '🐬',
  mongodb: '🍃',
  docker: '🐳',
  vite: '⚡',
  bun: '🥟',
  deno: '🦕',
  java: '☕',
}

export const displayLabel = (one: Service): string => {
  const icon = ICONS[one.kind.replace(/^python[\d.]+$/, 'python')]
  if (!icon) return one.label
  const suffix = ` · ${one.kind}`
  const isDefault = one.label === one.defaultLabel && one.label.endsWith(suffix)
  return `${icon} ${isDefault ? one.label.slice(0, -suffix.length) : one.label}`
}

const MAX_COMMAND = 500

export const launchCommand = (snap: Snapshot, pid: number): string | undefined => {
  const chain = ancestors(snap, pid)
  const at = chain.findIndex(up => up.pid === snap.self)
  const shell = chain[at - 1]?.command ?? ''
  const quoted = /&& eval '([^]*)'[^']*&& pwd -P >\| \S+\s*$/.exec(shell)?.[1]
  return quoted?.replaceAll(`'"'"'`, "'").replaceAll("'\\''", "'")
}

export type ShellCall = Launch & { from: number; to: number }

export const findLaunch = (
  snap: Snapshot,
  one: Candidate,
  calls: readonly ShellCall[],
  now: number,
  cwd: string,
): Launch | undefined => {
  const command = launchCommand(snap, one.pid)
  const startedAt = now - one.seconds * 1000
  const near = calls.filter(call => startedAt >= call.from - 2000 && startedAt <= call.to + 2000)
  const found =
    command === undefined
      ? near.length === 1 ? near[0] : undefined
      : (calls.findLast(call => call.command === command) ?? { command, cwd })
  if (!found || found.command.length > MAX_COMMAND) return undefined
  return { command: found.command.trim(), cwd: found.cwd }
}

export const isPlainCommand = (command: string): boolean =>
  !/[;&|`\n]|\$\(/.test(
    command.replace(/^cd [^;&|`$\n]+ && /, '').replace(/\d?>&\d/g, '').replace(/\s*&\s*$/, ''),
  )
