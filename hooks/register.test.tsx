import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

const PANE = {
  plugin: 'stovecheck',
  component: 'Pane',
  requestId: 'stovecheck',
  surface: 'terminal',
  props: {
    title: 'Stovecheck',
    isFocused: false,
    bodyColumns: 48,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

const START = 'Thu Dec 17 12:05:01 2026'
const SNAPSHOT = `@self 100
@lsof
p102
cPython
n127.0.0.1:8123
p200
cpostgres
n127.0.0.1:5432
@ps
100 1 Thu Dec 17 12:00:00 2026 10:00 claude
101 100 Thu Dec 17 12:05:00 2026 05:00 /bin/zsh -c eval 'python3 -m http.server'
102 101 ${START} 04:59 python3 -m http.server 8123
200 1 Thu Dec 17 09:50:12 2026 03:20:10 /x/bin/postgres -D /x/pg -p 5432
`

type On = Parameters<TestBody>[1]

type Platform = 'macos' | 'linux' | 'wsl'

const world = (
  on: On,
  startNow: string,
  language = 'Pt-br',
  stored: Record<string, unknown> = {},
  platform: Platform = 'macos',
) => {
  const runs: string[] = []
  const clock = mock.clock(on)
  mock.store(on, stored)
  mock.env(on, { LANG: 'en_US.UTF-8', SHELL: '/bin/zsh' })
  on('settings.read', () => ({ value: { language } }))
  let snapshot = SNAPSHOT
  on('command.register', () => ({ value: { command: 'stovecheck' } }))
  on('ui.open', () => {
    runs.push('open')
    return { value: { isPlaced: true } }
  })
  on('ui.focus', { plugin: '*' }, () => ({}))
  on('ui.close', () => {
    runs.push('close')
    return { value: undefined }
  })
  on('ui.toast', () => ({ value: undefined }))
  on('session.id', () => ({ value: 'sess-a' }))
  on('session.cwd', () => ({ value: '/x' }))
  on('session.info', () => ({ value: { transcriptPath: '', scratchpadDir: '/tmp/s', platform } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('process.run', (_, e) => {
    const line = e.argv.join(' ')
    runs.push(line)
    const stdout = line.includes('@lsof')
      ? snapshot
      : line.startsWith('/bin/ps')
        ? `${startNow}\n`
        : ''
    const exitCode = line.includes('docker ps') ? 1 : 0
    return {
      value: { exitCode, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false },
    }
  })
  return { runs, clock, setSnapshot: (text: string) => void (snapshot = text) }
}

test('splits off the services of this session, and editing follows another one', async ($, on) => {
  const { clock, setSnapshot } = world(on, START)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.settle()

  const ui = await $.ui.mount(PANE)
  expect(await ui.find({ key: 'stop python3:8123@102' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /postgres/ })).toBeUndefined()

  await ui.press({ key: 'edit' })
  await ui.press({ key: 'pick postgres:5432' })
  await ui.press({ key: 'edit' })
  expect(await ui.find({ type: 'Text', text: /postgres/ })).toBeDefined()
  expect(await ui.find({ key: 'copy postgres:5432@200' })).toBeDefined()
  expect(await ui.find({ key: 'stop postgres:5432@200' })).toBeUndefined()
  expect(await ui.find({ key: 'open postgres:5432@200' })).toBeUndefined()

  setSnapshot(SNAPSHOT.replace(/p200\ncpostgres\nn127.0.0.1:5432\n/, '').replace(/200 1 .*\n/, ''))
  await clock.advance(5000)
  expect(await ui.find({ type: 'Text', text: /○/ })).toBeDefined()
  await ui.unmount()
})

for (const [name, answer, startNow, isKilled] of [
  ['stop asks first and sends SIGTERM', 'yes', START, true],
  ['stop sends no signal when the PID belongs to another process', 'yes', 'Thu Dec 17 13:00:00 2026', false],
  ['cancel sends no signal', 'no', START, false],
] as const) {
  test(name, async ($, on) => {
    const { clock, runs } = world(on, startNow)
    await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
    await clock.settle()
    const ui = await $.ui.mount(PANE)
    await ui.press({ key: 'stop python3:8123@102' })
    expect(runs.some(line => line.startsWith('/bin/kill'))).toBe(false)
    await ui.press({ key: `${answer} python3:8123@102` })
    expect(runs.includes('/bin/kill -TERM 102')).toBe(isKilled)
    expect(runs.some(line => line.startsWith('/bin/kill'))).toBe(isKilled)
    await ui.unmount()
  })
}

test('open and copy use the local address', async ($, on) => {
  const { clock, runs } = world(on, START)
  const copied: string[] = []
  on('ui.copy', (_, e) => {
    copied.push(e.text)
    return { value: { isCopied: true } }
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'open python3:8123@102' })
  await ui.press({ key: 'copy python3:8123@102' })
  expect(runs).toContain('/usr/bin/open http://localhost:8123')
  expect(copied).toEqual(['localhost:8123'])
  await ui.unmount()
})

for (const [platform, opener] of [
  ['linux', 'xdg-open'],
  ['wsl', 'explorer.exe'],
] as const) {
  test(`open uses ${opener} on ${platform}`, async ($, on) => {
    const { clock, runs } = world(on, START, 'Pt-br', {}, platform)
    await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
    await clock.settle()
    const ui = await $.ui.mount(PANE)
    await ui.press({ key: 'open python3:8123@102' })
    expect(runs.some(line => line.endsWith(`sh ${opener} http://localhost:8123`))).toBe(true)
    await ui.unmount()
  })
}

const BAND = {
  plugin: 'stovecheck',
  component: 'AbovePrompt',
  requestId: 'band',
  surface: 'terminal',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 120,
    scroll: { offset: 0, bodyRows: 10 },
    view: {},
  },
} as const

test('switches between side, bottom and hidden, and keeps the choice', async ($, on) => {
  const { clock, runs } = world(on, START)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.settle()
  expect(runs.filter(one => one === 'open').length).toBe(1)

  const pane = await $.ui.mount(PANE)
  await pane.press({ key: 'mode bottom' })
  expect(runs.at(-1)).toBe('close')
  const band = await $.ui.mount(BAND)
  expect(await band.find({ type: 'Text', text: /🐍 python3 :8123/ })).toBeDefined()
  expect(await band.find({ type: 'Text', text: /^── Stovecheck ─{106}$/ })).toBeDefined()

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.settle()
  expect(runs.filter(one => one === 'open').length).toBe(1)

  await band.press({ key: 'expand' })
  expect(runs.filter(one => one === 'open').length).toBe(2)
  expect(await band.find({ key: 'expand' })).toBeUndefined()

  await pane.press({ key: 'mode hidden' })
  expect(runs.at(-1)).toBe('close')
  expect(await band.find({ key: 'expand' })).toBeUndefined()
  await pane.unmount()
  await band.unmount()
})

const typeCommand = {
  command: 'stovecheck',
  args: '',
  origin: { kind: 'composer' },
  presentation: { isFullscreen: true, columns: 120 },
} as const

for (const [start, position, stored, opens, hasBand] of [
  ['last', 'side', 'bottom', 0, true],
  ['last', 'bottom', undefined, 0, true],
  ['last', 'bottom', 'side', 1, false],
  ['open', 'side', 'hidden', 1, false],
  ['open', 'bottom', 'side', 0, true],
  ['closed', 'side', 'side', 0, false],
  ['closed', 'bottom', 'bottom', 0, false],
] as const) {
  const name = `start ${start} at ${position}, with ${stored ?? 'no mode'} stored`
  test(name, { options: { start, position } }, async ($, on) => {
    const saved: string[] = []
    on('store.*', (_, e, next) => {
      if (next.is('store.set', e)) saved.push(e.key)
      return next(e)
    })
    const { clock, runs } = world(on, START, 'Pt-br', stored ? { mode: stored } : {})
    await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
    await clock.settle()
    const band = await $.ui.mount(BAND)
    expect(runs.filter(one => one === 'open').length).toBe(opens)
    expect((await band.find({ key: 'expand' })) !== undefined).toBe(hasBand)
    expect(saved).toEqual(['owned'])
    await band.unmount()
  })
}

for (const [position, opens, hasBand] of [
  ['side', 1, false],
  ['bottom', 0, true],
] as const) {
  test(`/stovecheck opens at ${position} after a closed start`, { options: { start: 'closed', position } }, async ($, on) => {
    const { clock, runs } = world(on, START)
    await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
    await clock.settle()
    await $.command.run(typeCommand)
    const band = await $.ui.mount(BAND)
    expect(runs.filter(one => one === 'open').length).toBe(opens)
    expect((await band.find({ key: 'expand' })) !== undefined).toBe(hasBand)
    await band.unmount()
  })
}

for (const [language, title, mine, hint, question] of [
  ['Pt-br', /^Stovecheck$/, /DESTA SESSION/, /parar serviço/, /Parar\?/],
  ['english', /^Stovecheck$/, /THIS SESSION/, /stop service/, /Stop\?/],
  ['español', /^Stovecheck$/, /DE ESTA SESSION/, /detener servicio/, /¿Detener\?/],
] as const) {
  test(`the panel in ${language}`, async ($, on) => {
    const { clock } = world(on, START, language)
    await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
    await clock.settle()
    const ui = await $.ui.mount(PANE)
    await ui.press({ key: 'stop python3:8123@102' })
    for (const text of [title, mine, hint, question]) {
      expect(await ui.find({ type: 'Text', text })).toBeDefined()
    }
    await ui.unmount()
  })
}

test('a nickname replaces the name, and empty text undoes it', async ($, on) => {
  const { clock } = world(on, START)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'edit' })
  await ui.press({ key: 'pick postgres:5432' })

  await ui.press({ key: 'rename postgres:5432|postgres' })
  await ui.input({ key: 'nickname postgres:5432|postgres', text: '  main   database ' })
  expect(await ui.find({ key: 'nickname postgres:5432|postgres' })).toBeUndefined()
  await ui.press({ key: 'rename python3:8123|python3' })
  await ui.input({ key: 'nickname python3:8123|python3', text: 'site' })
  await ui.press({ key: 'edit' })
  expect(await ui.find({ type: 'Text', text: /main database/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /site/ })).toBeDefined()

  await ui.press({ key: 'edit' })
  await ui.press({ key: 'rename postgres:5432|postgres' })
  await ui.input({ key: 'nickname postgres:5432|postgres', text: '' })
  await ui.press({ key: 'edit' })
  expect(await ui.find({ type: 'Text', text: /main database/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /postgres/ })).toBeDefined()
  await ui.unmount()
})

const DOWN = SNAPSHOT.replace(/p102\ncPython\nn127.0.0.1:8123\n/, '').replace(/10[12] 10[01] .*\n/g, '')
const launched = (command: string) =>
  SNAPSHOT.replace("eval 'python3 -m http.server'", `source x && eval '${command}' < /dev/null && pwd -P >| /tmp/c-cwd`)

test('▶ starts a plain command at once, and the service belongs to the session again', async ($, on) => {
  const { clock, runs, setSnapshot } = world(on, START)
  setSnapshot(launched('python3 -m http.server 8123'))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  setSnapshot(DOWN)
  await clock.advance(5000)
  expect(await ui.find({ type: 'Text', text: /caiu/ })).toBeUndefined()
  await ui.press({ key: 'start python3:8123@102' })
  expect(runs.some(line => line.endsWith('sh /x /bin/zsh python3 -m http.server 8123 /tmp/s/python3-8123.log'))).toBe(true)
  expect(await ui.find({ key: 'start python3:8123@102' })).toBeUndefined()

  setSnapshot(DOWN.replace('@ps', 'p300\ncPython\nn127.0.0.1:8123\n@ps') + `300 1 ${START} 00:02 python3 -m http.server 8123\n`)
  await clock.advance(5000)
  expect(await ui.find({ key: 'stop python3:8123@300' })).toBeDefined()
  await ui.unmount()
})

test('▶ shows the command and asks first when it does more than one thing', async ($, on) => {
  const { clock, runs, setSnapshot } = world(on, START)
  setSnapshot(launched('rm -rf cache; python3 -m http.server 8123'))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  setSnapshot(DOWN)
  await clock.advance(5000)
  await ui.press({ key: 'start python3:8123@102' })
  expect(runs.some(line => line.includes('nohup'))).toBe(false)
  expect(await ui.find({ type: 'Text', text: /rm -rf cache/ })).toBeDefined()
  await ui.press({ key: 'yes start python3:8123@102' })
  expect(runs.some(line => line.includes('nohup'))).toBe(true)
  await clock.advance(36_000)
  expect(await ui.find({ key: 'start python3:8123@102' })).toBeDefined()
  await ui.unmount()
})

test('▶ does not claim a service that another command had started', async ($, on) => {
  const { clock, setSnapshot } = world(on, START)
  const two = launched('python3 -m http.server 8123')
    .replace('@ps', 'p112\ncnode\nn127.0.0.1:4000\n@ps')
    .concat(`111 100 ${START} 05:00 /bin/zsh -c source x && eval 'node app.js' < /dev/null && pwd -P >| /tmp/d-cwd\n112 111 ${START} 04:59 node app.js\n`)
  setSnapshot(two)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  expect(await ui.find({ key: 'stop node:4000@112' })).toBeDefined()
  setSnapshot(DOWN)
  await clock.advance(5000)
  await ui.press({ key: 'start python3:8123@102' })

  setSnapshot(DOWN.replace('@ps', 'p400\ncnode\nn127.0.0.1:4000\n@ps') + `400 1 ${START} 00:02 node other.js\n`)
  await clock.advance(5000)
  expect(await ui.find({ key: 'stop node:4000@400' })).toBeUndefined()
  await ui.unmount()
})

test('a session without a person at the prompt is not scanned', async ($, on) => {
  const { clock, runs } = world(on, START)
  await $.session.start({ cwd: '/', surface: null, isInteractive: false })
  await clock.advance(20_000)
  expect(runs).toEqual([])
})

test('the list that /stovecheck prints is for display only', async ($, on) => {
  const { clock } = world(on, START)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const answer = await $.command.run(typeCommand)
  expect(answer.text).toMatch(/python3/)
  expect(answer.isTextDisplayOnly).toBe(true)
})
