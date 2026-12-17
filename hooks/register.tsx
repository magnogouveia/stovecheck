import { atom, read, update } from 'claude-code'
import type { Elements, EngineInterface, Register, UiPressArgument } from 'claude-code'

import type { Mode, Service, View } from '../types'
import { parseMode, pickLanguage, TEXTS } from './i18n'
import type { Texts } from './i18n'
import {
  aliasKey,
  applyAliases,
  buildServices,
  displayLabel,
  findCandidates,
  findLaunch,
  isOwnedProcess,
  isPlainCommand,
  mergeMine,
  parseContainers,
  parseDetails,
  parseSnapshot,
  pickOthers,
  processKey,
} from './services'
import type { Details, ShellCall } from './services'

const PANE_ID = 'stovecheck'
const TITLE = 'Stovecheck'
const PANE_COLUMNS = 48
const SCAN_MS = 5000
const START_MS = 30_000
const BACKGROUND_MS = 60_000
const DOCKER_EVERY = 3
const DOCKER_GRACE_MS = 60_000
const EMPTY: View = { mine: [], others: [], available: [] }

const SNAPSHOT = `export LC_ALL=C PATH="/bin:/usr/bin:/sbin:/usr/sbin:$PATH"
echo "@self $PPID"
echo @lsof
if [ -d /proc/self ] && command -v ss >/dev/null; then
  ss -Hltnp 2>/dev/null | awk '{
    at = $4
    while (match($0, /pid=[0-9]+/)) {
      print "p" substr($0, RSTART + 4, RLENGTH - 4)
      print "n" at
      $0 = substr($0, RSTART + RLENGTH)
    }
  }'
else
  lsof -nP -iTCP -sTCP:LISTEN -Fpcn 2>/dev/null
fi
echo @ps
ps axww -o pid= -o ppid= -o lstart= -o etime= -o command=`

const DETAILS = `export LC_ALL=C
if [ -d /proc/self ]; then
  echo @cwd
  for p in "$@"; do echo "p$p"; echo "n$(readlink "/proc/$p/cwd" 2>/dev/null)"; done
  echo @env
  for p in "$@"; do
    v=$({ tr '\\0' '\\n' <"/proc/$p/environ"; } 2>/dev/null | grep -m1 -E '^CLAUDE_CODE_SESSION_ID=[0-9a-fA-F-]+$')
    if [ -n "$v" ]; then echo "$p $v"; fi
  done
  exit 0
fi
echo @cwd
/usr/sbin/lsof -a -d cwd -Fn -p "$(IFS=,; echo "$*")" 2>/dev/null
echo @env
for p in "$@"; do
  v=$(/bin/ps eww -o command= -p "$p" | /usr/bin/tr ' ' '\\n' | /usr/bin/grep -m1 -E '^CLAUDE_CODE_SESSION_ID=[0-9a-fA-F-]+$')
  if [ -n "$v" ]; then echo "$p $v"; fi
done`

const CONTAINERS = `PATH="$PATH:/usr/local/bin:/opt/homebrew/bin"
ids=$(docker ps -q 2>/dev/null) || exit 1
[ -z "$ids" ] && exit 0
docker inspect --format '{{.Id}}{{"\\t"}}{{.Name}}{{"\\t"}}{{.Config.Image}}{{"\\t"}}{{.State.StartedAt}}{{"\\t"}}{{json .NetworkSettings.Ports}}' $ids`

const view = atom({ plugin: 'stovecheck', key: 'view' } as const, EMPTY, { shape: 'view-2' })
const isEditing = atom({ plugin: 'stovecheck', key: 'isEditing' } as const, false)
const renaming = atom({ plugin: 'stovecheck', key: 'renaming' } as const, '')
const stopping = atom({ plugin: 'stovecheck', key: 'stopping' } as const, '')
const confirming = atom({ plugin: 'stovecheck', key: 'confirming' } as const, '')
const starting = atom({ plugin: 'stovecheck', key: 'starting' } as const, [])
const mode = atom({ plugin: 'stovecheck', key: 'mode' } as const, 'side')
const language = atom({ plugin: 'stovecheck', key: 'language' } as const, 'en-US')

const readTexts = async ($: EngineInterface): Promise<Texts> => TEXTS[await read($, language)]

type Picked = Record<string, Service>
type Aliases = Record<string, string>
type Owned = Record<string, string>
type Containers = ReturnType<typeof parseContainers>

const details = new Map<string, Details>()
const dockerCalls: { from: number; to: number }[] = []
const shellCalls: ShellCall[] = []
let waits: { key: string; label: string; until: number; log: string }[] = []
let containers: Containers = []
let scans = 0
let running: Promise<void> | undefined
let isStale = false
let isInteractive = false

const updateStore = async <T extends object>(
  $: EngineInterface,
  key: string,
  change: (value: T) => T,
): Promise<void> => {
  for (let tries = 0; tries < 5; tries++) {
    const held = await $.store.get(key, { isVersioned: true })
    const { isSet } = await $.store.set(key, change((held.value ?? {}) as T), {
      ifVersion: held.version,
    })
    if (isSet) return
  }
}

const readContainers = async ($: EngineInterface, now: number): Promise<Containers> => {
  try {
    const { exitCode, stdout } = await $.process.run(['/bin/sh', '-c', CONTAINERS], {
      timeoutMs: 3000,
    })
    return exitCode === 0 ? parseContainers(stdout, now) : []
  } catch {
    return []
  }
}

const readDetails = async (
  $: EngineInterface,
  candidates: ReturnType<typeof findCandidates>,
): Promise<Map<number, Details>> => {
  const fresh = candidates.filter(one => !details.has(processKey(one)))
  if (fresh.length) {
    const { stdout } = await $.process.run([
      '/bin/sh', '-c', DETAILS, 'sh', ...fresh.map(one => String(one.pid)),
    ])
    const found = parseDetails(stdout)
    for (const one of fresh) details.set(processKey(one), found.get(one.pid) ?? {})
  }
  return new Map(candidates.map(one => [one.pid, details.get(processKey(one)) ?? {}]))
}

const settleWaits = async ($: EngineInterface, mine: Service[], now: number): Promise<void> => {
  const t = await readTexts($)
  for (const wait of waits) {
    const isUp = mine.some(one => one.key === wait.key && one.isUp)
    if (!isUp && now < wait.until) continue
    waits = waits.filter(other => other !== wait)
    await update($, starting, all => all.filter(key => key !== wait.key))
    $.ui.toast(isUp ? t.started(wait.label) : t.notStarted(wait.label, wait.log))
  }
}

const scanOnce = async ($: EngineInterface): Promise<void> => {
  const now = await $.clock.now()
  const session = await $.session.id()
  const { stdout } = await $.process.run(['/bin/sh', '-c', SNAPSHOT], { timeoutMs: 10_000 })
  const snap = parseSnapshot(stdout)
  if (snap.procs.size === 0) return
  const candidates = findCandidates(snap)
  const about = await readDetails($, candidates)
  const isDockerActive = dockerCalls.some(call => now <= call.to)
  if (scans++ % DOCKER_EVERY === 0 || isDockerActive) containers = await readContainers($, now)

  const owned = ((await $.store.get('owned')) ?? {}) as Owned
  const ownKeys = new Set(Object.keys(owned).filter(key => owned[key] === session))
  const minePids = new Set<number>()
  const claims: string[] = []
  const before = await read($, view)
  const processes = buildServices(candidates, about)
  const waiting = before.mine.filter(one => waits.some(wait => wait.key === one.key))
  const commands = new Set(waiting.flatMap(one => one.launch?.command ?? []))
  const expected = new Set(
    before.mine
      .filter(one => !one.isUp && (waiting.includes(one) || commands.has(one.launch?.command ?? '')))
      .map(one => one.key),
  )
  for (const [at, one] of candidates.entries()) {
    const isExpected = expected.has(processes[at]?.key ?? '')
    const env = about.get(one.pid)?.session
    if (!isExpected && !isOwnedProcess(snap, one, session, env, ownKeys)) continue
    minePids.add(one.pid)
    claims.push(processKey(one))
  }
  for (const { service, startedAt } of containers) {
    const isClaimed = dockerCalls.some(call => startedAt >= call.from && startedAt <= call.to)
    const isOurs = isClaimed || expected.has(service.key) || ownKeys.has(service.id)
    if (isOurs) claims.push(service.id)
  }
  if (claims.some(key => !ownKeys.has(key))) {
    const alive = new Set([
      ...[...snap.procs.values()].map(processKey),
      ...containers.map(one => one.service.id),
    ])
    await updateStore<Owned>($, 'owned', all => ({
      ...Object.fromEntries(Object.entries(all).filter(([key]) => alive.has(key))),
      ...Object.fromEntries(claims.map(key => [key, session])),
    }))
  }

  const services = [
    ...processes,
    ...containers.map(one => one.service),
  ]
  const isMine = (one: Service) =>
    'pid' in one.target ? minePids.has(one.target.pid) : claims.includes(one.id)
  const available = services.filter(one => !isMine(one))
  const picked = ((await $.store.get('picked')) ?? {}) as Picked
  const aliases = ((await $.store.get('aliases')) ?? {}) as Aliases
  const cwd = await $.session.cwd()
  const withLaunch = (one: Service): Service => {
    const known = before.mine.find(old => old.id === one.id)
    const candidate = candidates.find(other => one.id === `${one.key}@${other.pid}`)
    const launch =
      known?.launch ??
      (candidate && findLaunch(snap, candidate, shellCalls, now, cwd)) ??
      before.mine.find(old => old.key === one.key)?.launch
    return launch ? { ...one, launch } : one
  }
  const mine = mergeMine(before.mine, services.filter(isMine).map(withLaunch))
  const after: View = {
    mine: applyAliases(mine, aliases),
    available: applyAliases(available, aliases),
    others: applyAliases(pickOthers(picked, available, mine), aliases),
  }
  if (JSON.stringify(after) !== JSON.stringify(before)) await update($, view, () => after)
  if (waits.length) await settleWaits($, after.mine, now)
}

const scan = ($: EngineInterface): Promise<void> => {
  if (running) {
    isStale = true
    return running
  }
  running = (async () => {
    try {
      do {
        isStale = false
        await scanOnce($)
      } while (isStale)
    } catch (error) {
      $.ui.log(`scan failed: ${String(error)}`, { to: 'debug' })
    } finally {
      running = undefined
    }
  })()
  return running
}

const ICON = {
  open: '↗',
  copy: '⧉',
  stop: '■',
  remove: '✕',
  start: '▶',
  edit: '✎',
  done: '✓',
  bottom: '↓',
  expand: '↑',
  hide: '–',
  rename: '✎',
} as const

type Action = {
  key: string
  icon: keyof typeof ICON
  onPress: (press: UiPressArgument) => Promise<unknown>
}

const drawActions = (
  { Box, Button, Text }: Pick<Elements['terminal'], 'Box' | 'Button' | 'Text'>,
  t: Texts,
  group: string,
  actions: readonly Action[],
) => (
  <Box flexDirection="row" flexShrink={0} gap={1}>
    <Box>
      {actions.map(({ icon }) => (
        <Box
          position="absolute"
          right={0}
          width={t.hints[icon].length + 2}
          height={1}
          display="none"
          backgroundColor="userMessageBackground"
          hover={{ scope: `${group} ${icon}`, display: 'flex' }}
        >
          <Text> {t.hints[icon]} </Text>
        </Box>
      ))}
    </Box>
    {actions.map(({ key, icon, onPress }) => (
      <Button
        key={key}
        label={ICON[icon]}
        plain
        hover={{ scope: `${group} ${icon}`, inverse: false, color: 'claude' }}
        onPress={onPress}
      />
    ))}
  </Box>
)

const cut = (text: string, room: number): string =>
  text.length <= room ? text : `${text.slice(0, Math.max(1, room - 1))}…`

const address = (one: Service): string => `localhost:${one.port}`

const where = (t: Texts, one: Service): string => {
  if (one.port === null) return one.kind === 'docker' ? t.noPort : t.worker
  return `:${one.port}${one.extraPorts ? ` +${one.extraPorts}` : ''}`
}

const OPEN = `command -v "$1" >/dev/null || exit 1
nohup "$1" "$2" >/dev/null 2>&1 </dev/null &`

const openInBrowser = async ($: EngineInterface, one: Service): Promise<void> => {
  const url = `http://${address(one)}`
  const { platform } = await $.session.info()
  const isLinux = platform === 'linux' || platform === 'wsl'
  const opener = platform === 'wsl' ? 'explorer.exe' : 'xdg-open'
  const { exitCode } = await $.process.run(
    isLinux ? ['/bin/sh', '-c', OPEN, 'sh', opener, url] : ['/usr/bin/open', url],
  )
  if (exitCode !== 0) $.ui.toast((await readTexts($)).notOpened(address(one)))
}

const stop = async ($: EngineInterface, id: string): Promise<void> => {
  const t = await readTexts($)
  await update($, stopping, () => '')
  const one = (await read($, view)).mine.find(service => service.id === id && service.isUp)
  if (!one) return

  if ('container' in one.target) {
    const { exitCode } = await $.process.run(
      ['/bin/sh', '-c', 'PATH="$PATH:/usr/local/bin:/opt/homebrew/bin"; docker stop "$1"', 'sh', one.target.container],
      { timeoutMs: 60_000 },
    )
    $.ui.toast(exitCode === 0 ? t.stopped(one.label) : t.notStopped(one.label))
    containers = await readContainers($, await $.clock.now())
  } else {
    const { pid, start } = one.target
    const { stdout } = await $.process.run(['/bin/ps', '-o', 'lstart=', '-p', String(pid)], {
      env: { LC_ALL: 'C' },
    })
    if (stdout.trim().replace(/\s+/g, ' ') !== start) {
      $.ui.toast(t.processChanged(one.label))
    } else {
      const signal = one.kind === 'postgres' ? '-INT' : '-TERM'
      const { exitCode } = await $.process.run(['/bin/kill', signal, String(pid)])
      $.ui.toast(exitCode === 0 ? t.signalSent(one.label) : t.notStopped(one.label))
    }
  }
  await scan($)
}

const START = `cd "$1" || exit 1
if [ -d /proc/self ] && command -v setsid >/dev/null; then
  setsid nohup "$2" -c "$3" >"$4" 2>&1 </dev/null &
  exit 0
fi
set -m
/usr/bin/nohup "$2" -c "$3" >"$4" 2>&1 </dev/null &`

const start = async ($: EngineInterface, id: string): Promise<void> => {
  await update($, confirming, () => '')
  const one = (await read($, view)).mine.find(service => service.id === id && !service.isUp)
  if (!one || waits.some(wait => wait.key === one.key)) return
  const { scratchpadDir = '/tmp' } = await $.session.info()
  const log = `${scratchpadDir}/${one.key.replace(/[^\w.-]+/g, '-')}.log`
  const until = (await $.clock.now()) + START_MS
  waits = [...waits, { key: one.key, label: one.label, until, log }]
  await update($, starting, all => [...all, one.key])

  if ('container' in one.target) {
    await $.process.run(
      ['/bin/sh', '-c', 'PATH="$PATH:/usr/local/bin:/opt/homebrew/bin"; docker start "$1" >"$2" 2>&1', 'sh', one.target.container, log],
    )
    scans = 0
  } else if (one.launch) {
    const shell = (await $.env.get('SHELL')) || '/bin/sh'
    const { command, cwd } = one.launch
    await $.process.run(['/bin/sh', '-c', START, 'sh', cwd, shell, command, log], {
      env: { CLAUDE_CODE_SESSION_ID: await $.session.id() },
    })
  }
  $.clock.after(1500, () => void scan($))
}

const askStart = ($: EngineInterface, one: Service): Promise<unknown> =>
  one.launch && !isPlainCommand(one.launch.command)
    ? update($, confirming, now => (now === one.id ? '' : one.id))
    : start($, one.id)

const withoutLaunch = ({ launch: _, ...one }: Service): Service => one

const toggle = async ($: EngineInterface, one: Service): Promise<void> => {
  await updateStore<Picked>($, 'picked', all => {
    const { [one.key]: had, ...rest } = all
    return had ? rest : { ...all, [one.key]: withoutLaunch(one) }
  })
  await scan($)
}

const openPane = async ($: EngineInterface, focus?: true): Promise<void> => {
  await $.ui.open({ id: PANE_ID, title: TITLE, columns: PANE_COLUMNS, ...(focus && { focus }) })
}

const rename = async ($: EngineInterface, one: Service, text: string): Promise<void> => {
  const name = text.trim().replace(/\s+/g, ' ').slice(0, 60)
  await updateStore<Aliases>($, 'aliases', all => {
    const { [aliasKey(one)]: _, ...rest } = all
    return name && name !== one.defaultLabel ? { ...rest, [aliasKey(one)]: name } : rest
  })
  await update($, renaming, () => '')
  await scan($)
}

const toggleRename = async ($: EngineInterface, one: Service): Promise<void> => {
  const key = aliasKey(one)
  const open = await update($, renaming, now => (now === key ? '' : key))
  if (!open) return
  await openPane($, true)
  await $.ui.focus({ requestId: PANE_ID, key: `nickname ${key}` })
}

const showMode = async ($: EngineInterface, next: Mode): Promise<void> => {
  await update($, mode, () => next)
  if (next === 'side') {
    await openPane($)
  }
  else await $.ui.close({ id: PANE_ID })
}

const chooseMode = async ($: EngineInterface, next: Mode): Promise<void> => {
  await $.store.set('mode', next)
  await showMode($, next)
  if (next === 'hidden') $.ui.toast((await readTexts($)).hidden)
}

const describeService = (t: Texts, one: Service): string =>
  `${one.isUp ? '●' : '○'} ${displayLabel(one)}  ${where(t, one)}  ${one.isUp ? one.uptime : t.down}`

const detectLanguage = async ($: EngineInterface, option: unknown): Promise<Texts> => {
  const setting = await $.settings.read({ key: 'language' })
  const system = (await $.env.get('LC_ALL')) || (await $.env.get('LANG'))
  const found = pickLanguage(option, setting, system)
  await update($, language, () => found)
  return TEXTS[found]
}

const pickStartMode = (option: unknown, stored: unknown, position: Mode): Mode => {
  if (option === 'closed') return 'hidden'
  return option === 'open' ? position : parseMode(stored, position)
}

export const register: Register = (on, options) => {
  const position = parseMode(options.position, 'side')

  on('session.start', async ($, e, next) => {
    const t = await detectLanguage($, options.language)
    await $.command.register({
      name: 'stovecheck',
      description: t.command,
      argumentHint: `[${Object.values(t.modes).join('|')}]`,
    })
    isInteractive = e.isInteractive
    if (isInteractive) {
      void scan($)
      $.clock.every(SCAN_MS, () => void scan($))
      void showMode($, pickStartMode(options.start, await $.store.get('mode'), position))
    }

    return next(e)
  })

  on('command.run', { command: 'stovecheck' }, async ($, e) => {
    await scan($)
    if (isInteractive) await chooseMode($, parseMode(e.args.trim(), position))
    const t = await readTexts($)
    const { mine, others } = await read($, view)
    const list = (all: Service[]) => all.map(one => describeService(t, one)).join('\n') || t.none

    return {
      text: `${t.mine}\n${list(mine)}\n\n${t.others}\n${list(others)}`,
      isTextDisplayOnly: true,
    }
  })

  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    const shellCall = { command: e.command, cwd: await $.session.cwd(), from: await $.clock.now(), to: Infinity }
    shellCalls.push(shellCall)
    if (shellCalls.length > 50) shellCalls.shift()
    const call = /\b(docker|docker-compose|podman)\b/.test(e.command)
      ? { from: await $.clock.now(), to: Infinity }
      : undefined
    if (call) dockerCalls.push(call)
    try {
      return await next(e)
    } finally {
      shellCall.to = (await $.clock.now()) + (e.run_in_background ? BACKGROUND_MS : 0)
      if (call) call.to = (await $.clock.now()) + DOCKER_GRACE_MS
      if (isInteractive) void scan($)
    }
  })

  on('ui.render', { component: 'Pane', requestId: PANE_ID }, async ($, e) => {
    const table = $.ui.resolve(e)
    const t = await readTexts($)
    const { Box, Button, Input, Text } = table
    const { mine, others, available } = await read($, view)
    const isEdit = await read($, isEditing)
    const asked = await read($, stopping)
    const named = await read($, renaming)
    const unsure = await read($, confirming)
    const pending = await read($, starting)
    const isWide = e.props.bodyColumns >= 46

    const renameAction = (one: Service): Action => ({
      key: `rename ${aliasKey(one)}`,
      icon: 'rename',
      onPress: () => toggleRename($, one),
    })

    const renameField = (one: Service) =>
      isEdit &&
      named === aliasKey(one) && (
        <Box paddingLeft={2}>
          <Input
            key={`nickname ${aliasKey(one)}`}
            value={one.label === one.defaultLabel ? '' : one.label}
            placeholder={one.defaultLabel}
            submitLabel={t.save}
            autoFocus
            onSubmit={text => rename($, one, text)}
          />
        </Box>
      )

    const actionsOf = (one: Service, isOwn: boolean): Action[] => {
      if (isEdit) return [renameAction(one)]
      if (!one.isUp) {
        const remove = () =>
          update($, view, now => ({
            ...now,
            mine: now.mine.filter(other => other.key !== one.key || other.isUp),
          }))
        if (!isOwn || pending.includes(one.key)) return []
        const canStart = one.launch !== undefined || 'container' in one.target
        return [
          ...(canStart
            ? [{ key: `start ${one.id}`, icon: 'start' as const, onPress: () => askStart($, one) }]
            : []),
          { key: `remove ${one.id}`, icon: 'remove', onPress: remove },
        ]
      }
      const actions: Action[] = []
      if (one.isWeb) {
        actions.push({
          key: `open ${one.id}`,
          icon: 'open',
          onPress: () => openInBrowser($, one),
        })
      }
      if (one.port !== null) {
        actions.push({
          key: `copy ${one.id}`,
          icon: 'copy',
          onPress: async press => {
            const { isCopied } = await $.ui.copy({ text: address(one), surface: press.surface })
            $.ui.toast(isCopied ? t.copied(address(one)) : t.notCopied)
          },
        })
      }
      if (isOwn) {
        actions.push({
          key: `stop ${one.id}`,
          icon: 'stop',
          onPress: () => update($, stopping, () => one.id),
        })
      }
      return actions
    }

    const dotColor = (one: Service) =>
      one.isUp ? 'success' : pending.includes(one.key) ? 'warning' : 'error'

    const row = (one: Service, isOwn: boolean, at: number) => (
      <Box flexDirection="column">
        <Box flexDirection="row" justifyContent="space-between" gap={1}>
          <Text wrap="truncate" dimColor={!one.isUp}>
            <Text color={dotColor(one)}>{one.isUp ? '●' : '○'}</Text> {displayLabel(one)}
          </Text>
          <Box flexDirection="row" flexShrink={0}>
            <Text dimColor>
              {where(t, one)}
              {one.isUp && isWide ? ` ${one.uptime}` : ''}
            </Text>
            {drawActions(table, t, `${isOwn ? 'meu' : 'outro'} ${at}`, actionsOf(one, isOwn))}
          </Box>
        </Box>
        {renameField(one)}
        {!isEdit && isOwn && !one.isUp && unsure === one.id && (
          <Box flexDirection="column" paddingLeft={2}>
            <Text color="warning">{t.confirmStart}</Text>
            <Text dimColor>{one.launch?.command ?? ''}</Text>
            <Box flexDirection="row" gap={1}>
              <Button key={`yes start ${one.id}`} label={t.yes} onPress={() => start($, one.id)} />
              <Button
                key={`no start ${one.id}`}
                label={t.no}
                onPress={() => update($, confirming, () => '')}
              />
            </Box>
          </Box>
        )}
        {!isEdit && isOwn && one.isUp && asked === one.id && (
          <Box flexDirection="row" gap={1} paddingLeft={2}>
            <Text color="warning">{t.confirmStop}</Text>
            <Button key={`yes ${one.id}`} label={t.yes} onPress={() => stop($, one.id)} />
            <Button key={`no ${one.id}`} label={t.no} onPress={() => update($, stopping, () => '')} />
          </Box>
        )}
      </Box>
    )

    const pickedKeys = new Set(others.map(one => one.key))
    const choices = [...others.filter(one => !one.isUp), ...available].filter(
      (one, at, all) => all.findIndex(other => other.key === one.key) === at,
    )

    return (
      <Box flexDirection="column">
        <Box flexDirection="row" justifyContent="space-between" marginBottom={1}>
          <Text bold color="claude">
            {TITLE}
          </Text>
          {drawActions(table, t, 'pane', [
            { key: 'mode bottom', icon: 'bottom', onPress: () => chooseMode($, 'bottom') },
            { key: 'mode hidden', icon: 'hide', onPress: () => chooseMode($, 'hidden') },
          ])}
        </Box>
        <Text bold>{t.mine.toUpperCase()}</Text>
        {mine.length === 0 && <Text dimColor>{t.noneYet}</Text>}
        {mine.map((one, at) => row(one, true, at))}
        <Box flexDirection="row" justifyContent="space-between" marginTop={1}>
          <Text bold>{t.others.toUpperCase()}</Text>
          {drawActions(table, t, 'outros', [
            {
              key: 'edit',
              icon: isEdit ? 'done' : 'edit',
              onPress: async () => {
                await update($, renaming, () => '')
                await update($, isEditing, now => !now)
              },
            },
          ])}
        </Box>
        {!isEdit && others.length === 0 && (
          <Text dimColor>{t.pickHint(ICON.edit)}</Text>
        )}
        {!isEdit && others.map((one, at) => row(one, false, at))}
        {isEdit && choices.length === 0 && <Text dimColor>{t.noOther}</Text>}
        {isEdit &&
          choices.map((one, at) => {
            const place = where(t, one)
            return (
              <Box flexDirection="column">
                <Box flexDirection="row" justifyContent="space-between" gap={1}>
                  <Button key={`pick ${one.key}`} plain onPress={() => toggle($, one)}>
                    {pickedKeys.has(one.key) ? '[x]' : '[ ]'}{' '}
                    {cut(displayLabel(one), e.props.bodyColumns - place.length - 9)} <Text dimColor>{place}</Text>
                  </Button>
                  {drawActions(table, t, `escolha ${at}`, [renameAction(one)])}
                </Box>
                {renameField(one)}
              </Box>
            )
          })}
      </Box>
    )
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey || (await read($, mode)) !== 'bottom') return next(e)
    const table = $.ui.resolve(e)
    const t = await readTexts($)
    const { Box, Text } = table
    const { mine, others } = await read($, view)
    const all = [...mine, ...others]

    return (
      <Box flexDirection="column">
        <Text color="promptBorder" wrap="truncate">
          {'── '}
          <Text bold color="claude">
            {TITLE}
          </Text>
          {` ${'─'.repeat(Math.max(0, e.props.bodyColumns - TITLE.length - 4))}`}
        </Text>
        <Box flexDirection="row" gap={1}>
          <Box flexShrink={1}>
            <Text wrap="truncate">
              {all.length === 0 && <Text dimColor>{t.noService}</Text>}
              {all.map(one => (
                <Text dimColor={!one.isUp}>
                  <Text color={one.isUp ? 'success' : 'error'}>{one.isUp ? '●' : '○'}</Text>{' '}
                  {displayLabel(one)} <Text dimColor>{where(t, one)}</Text>
                  {'   '}
                </Text>
              ))}
            </Text>
          </Box>
          {drawActions(table, t, 'band', [
            { key: 'expand', icon: 'expand', onPress: () => chooseMode($, 'side') },
            { key: 'hide band', icon: 'hide', onPress: () => chooseMode($, 'hidden') },
          ])}
        </Box>
      </Box>
    )
  })
}
