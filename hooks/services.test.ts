import { describe, expect, test } from 'claude-code/testing'

import {
  aliasKey,
  applyAliases,
  buildServices,
  displayLabel,
  findCandidates,
  isOwnedProcess,
  isPlainCommand,
  launchCommand,
  mergeMine,
  parseContainers,
  parseDetails,
  parseSnapshot,
  pickOthers,
} from './services'

const SNAPSHOT = `@self 16791
@lsof
p624
crapportd
f12
n*:65474
p16791
c2.1.351
f24
n127.0.0.1:59240
p24094
cpostgres
f7
n[::1]:5432
f8
n127.0.0.1:5432
p78561
cpostgres
f5
n127.0.0.1:55440
p84998
cruby
f11
n127.0.0.1:3015
f12
n[::1]:3015
p85086
cruby
f11
n127.0.0.1:3015
p87563
cnode
f13
n127.0.0.1:3100
p90001
cnode
f13
n127.0.0.1:9100
p90003
cPython
f3
n127.0.0.1:8123
@ps
  624     1 Mon Dec  7 10:00:00 2026 10-02:00:00 /usr/libexec/rapportd
16791 16129 Thu Dec 17 12:00:00 2026    10:00 claude
20708 20107 Wed Dec 16 17:00:00 2026    20:00:00 claude
24094     1 Thu Dec 17 09:50:12 2026    03:20:10 /Volumes/Disk/Applications/Postgres.app/Contents/Versions/17/bin/postgres -D /x/var-17-5432 -p 5432
78561     1 Thu Dec 17 12:40:46 2026       29:10 /Applications/Postgres.app/Contents/Versions/17/bin/postgres -D /x/reports/pg -p 55440
84992 20708 Wed Dec 16 17:45:30 2026    19:00:00 /bin/zsh -c source /x/snapshot.sh && eval 'bin/rails s'
84998 84992 Wed Dec 16 17:45:31 2026    19:00:00 puma 7.2.0 (tcp://localhost:3015) [feat-login]
85086 84998 Wed Dec 16 17:45:40 2026    19:00:00 puma: cluster worker 0: 84998 [feat-login]
87561 87522 Thu Dec 17 09:03:16 2026    04:00:00 node /x/node_modules/.bin/next dev
87563 87561 Thu Dec 17 09:03:17 2026    04:00:00 next-server (v16.4.6)
90001 16791 Thu Dec 17 12:00:05 2026       09:00 node /x/mcp-server.js
90002 16791 Thu Dec 17 12:05:00 2026       05:00 /bin/zsh -c eval 'python3 -m http.server 8123'
90003 90002 Thu Dec 17 12:05:01 2026       04:59 /opt/homebrew/Python.framework/Versions/3.15/Resources/Python.app/Contents/MacOS/Python -m http.server 8123
90004 90002 Thu Dec 17 12:05:01 2026       04:59 sidekiq 7.3.0 storefront [0 of 5 busy]
90005 90002 Thu Dec 17 12:05:01 2026       04:59 node /x/yarn build:css --watch
90006 90005 Thu Dec 17 12:05:02 2026       04:58 node /x/tailwindcss -i a.css --watch
90007 90002 Thu Dec 17 12:05:02 2026       04:58 tail -f log/sidekiq.log
90008 90002 Thu Dec 17 12:05:02 2026       04:58 /bin/zsh -c yarn build --watch
`
const snap = parseSnapshot(SNAPSHOT)
const found = findCandidates(snap)
const byPid = (pid: number) => found.find(one => one.pid === pid)

describe('candidates', () => {
  test('joins the puma workers into the master', () => {
    expect(byPid(84998)?.ports).toEqual([3015])
    expect(byPid(84998)?.kind).toBe('puma')
    expect(byPid(85086)).toBeUndefined()
  })

  test('leaves out claude and the macOS processes', () => {
    expect(byPid(16791)).toBeUndefined()
    expect(byPid(624)).toBeUndefined()
  })

  test('shows the Homebrew Python, which runs from an .app', () => {
    expect(byPid(90003)?.kind).toBe('python')
  })

  test('recognises workers without a port, but not shells or tail', () => {
    expect(byPid(90004)?.kind).toBe('sidekiq')
    expect(byPid(90005)?.kind).toBe('css watch')
    expect(byPid(90006)).toBeUndefined()
    expect(byPid(90007)).toBeUndefined()
    expect(byPid(90008)).toBeUndefined()
  })
})

describe('ownership', () => {
  const mine = (pid: number, env?: string, owned: string[] = []) =>
    isOwnedProcess(snap, byPid(pid)!, 'sess-a', env, new Set(owned))

  test('a descendant through a shell belongs to the session', () => {
    expect(mine(90003)).toBe(true)
  })

  test('an MCP server, a direct child of claude, does not', () => {
    expect(mine(90001, 'sess-a')).toBe(false)
  })

  test('a process detached from its parent is known by its environment', () => {
    expect(mine(78561, 'sess-a')).toBe(true)
    expect(mine(78561, 'sess-b')).toBe(false)
  })

  test('a service from another session or from outside does not belong', () => {
    expect(mine(84998)).toBe(false)
    expect(mine(87563)).toBe(false)
  })

  test('a record holds only for the same PID and start time', () => {
    const start = byPid(24094)!.start
    expect(mine(24094, undefined, [`24094@${start}`])).toBe(true)
    expect(mine(24094, undefined, ['24094@Mon Dec 7 00:00:00 2026'])).toBe(false)
  })
})

describe('services', () => {
  const details = parseDetails(`@cwd
p84998
fcwd
n/x/storefront/.worktrees/feat-login
p78561
fcwd
n/x/reports/pg
p24094
fcwd
n/
@env
78561 CLAUDE_CODE_SESSION_ID=00000000-0000-4000-8000-000000000001
`)
  const services = buildServices(found, details)
  const service = (pid: number) =>
    services.find(one => 'pid' in one.target && one.target.pid === pid)!

  test('names by folder and kind', () => {
    expect(service(84998).label).toBe('feat-login · puma')
    expect(service(78561).label).toBe('reports · postgres')
    expect(service(24094).label).toBe('postgres')
    expect(details.get(78561)?.session).toBe('00000000-0000-4000-8000-000000000001')
  })

  test('an icon replaces the kind, and a kind without one keeps its name', () => {
    const named = (kind: string, label: string, defaultLabel = label) =>
      displayLabel({ ...service(84998), kind, label, defaultLabel })
    expect(displayLabel(service(84998))).toBe('💎 feat-login')
    expect(displayLabel(service(24094))).toBe('🐘 postgres')
    expect(named('python3.15', 'demo · python3.15')).toBe('🐍 demo')
    expect(named('puma', 'api', 'shop · puma')).toBe('💎 api')
    expect(named('redis', 'cache · redis')).toBe('cache · redis')
  })

  test('the key does not depend on the PID', () => {
    expect(service(24094).key).toBe('postgres:5432')
    expect(service(24094).isWeb).toBe(false)
    expect(service(84998).isWeb).toBe(true)
    expect(service(84998).uptime).toBe('19h')
  })

  test('a nickname does not pass to another project on the same port', () => {
    const one = service(84998)
    const aliases = { [aliasKey(one)]: 'api' }
    expect(applyAliases([one], aliases)[0]?.label).toBe('api')
    const other = { ...one, label: 'shop · puma', defaultLabel: 'shop · puma' }
    expect(applyAliases([other], aliases)[0]?.label).toBe('shop · puma')
  })

  test('a session service that goes down stays visible; a brief one goes away', () => {
    const before = [service(84998), { ...service(90003), isSettled: false }]
    const after = mergeMine(before, [])
    expect(after.map(one => [one.key, one.isUp])).toEqual([['puma:3015', false]])
    expect(mergeMine(after, [service(84998)]).map(one => one.isUp)).toEqual([true])
  })

  test('others follow the choice and show what is down', () => {
    const picked = { 'postgres:5432': service(24094), 'redis:6379': { ...service(24094), key: 'redis:6379', label: 'redis' } }
    const others = pickOthers(picked, services, [])
    expect(others.map(one => [one.label, one.isUp])).toEqual([['postgres', true], ['redis', false]])
    expect(pickOthers(picked, services, [service(24094)]).map(one => one.label)).toEqual(['redis'])
  })
})

test('container: published port, name and start time', () => {
  const [one, two] = parseContainers(
    'abc123\t/shop-rabbit-1\trabbitmq:3-management\t2026-12-17T12:50:12.123456789Z\t{"15672/tcp":[{"HostIp":"0.0.0.0","HostPort":"15672"}],"5672/tcp":[{"HostIp":"0.0.0.0","HostPort":"5673"}]}\n' +
      'def456\t/job\tbusybox\t2026-12-17T12:50:12Z\t{}\n',
    Date.parse('2026-12-17T13:50:12Z'),
  )
  expect(one?.service).toMatchObject({ key: 'docker:shop-rabbit-1', port: 5673, extraPorts: 1, uptime: '59m' })
  expect(one?.startedAt).toBe(Date.parse('2026-12-17T12:50:12.123Z'))
  expect(two?.service.port).toBe(null)
})

test('recovers the original shell command, with quotes and line breaks', () => {
  const real = parseSnapshot(`@self 1000
@ps
1000 1 Thu Dec 17 12:00:00 2026 10:00 claude
1001 1000 Thu Dec 17 12:00:01 2026 09:59 /bin/zsh -c source /x/s.sh || true && export A='b'
: && eval 'cd app
echo '"'"'hi'"'"' && bin/rails s' < /dev/null && pwd -P >| /tmp/c-1-cwd
1002 1001 Thu Dec 17 12:00:02 2026 09:58 puma 7.2.0 (tcp://localhost:3000) [app]
`)
  expect(launchCommand(real, 1002)).toBe("cd app\necho 'hi' && bin/rails s")
})

test('tells a plain command from one that needs a confirmation', () => {
  for (const one of ['bin/rails s -p 3000', 'cd /x/app && npm run dev', 'nohup bin/dev > log 2>&1 &']) {
    expect(isPlainCommand(one)).toBe(true)
  }
  for (const one of ['rm -rf x; bin/dev', 'db:reset && bin/dev', 'a | b', 'a\nb', 'x $(y)']) {
    expect(isPlainCommand(one)).toBe(false)
  }
})
