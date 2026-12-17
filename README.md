# Stovecheck

**English** · [Português (Brasil)](README.pt-BR.md) · [Español](README.es.md)

**Did I leave the stove on?** Stovecheck is a mod for Claude Code that shows what your session left running: dev servers, databases, background workers and Docker containers, in a panel beside the chat.

```
Stovecheck                   ↓ –

THIS SESSION
● 💎 storefront      :3000 ↗ ⧉ ■
○ 🐘 reports         :5433   ▶ ✕

OTHERS                         ✎
● 🐘 main database   :5432     ⧉
```

## Install

At the prompt of a terminal session:

```
/plugin install stovecheck --marketplace magnogouveia/stovecheck
```

From a shell:

```
claude plugin install stovecheck --marketplace magnogouveia/stovecheck
```

Requires macOS, Linux or WSL, and Claude Code 2.1.287 or later. On Linux and WSL it also needs `ps` (procps) and either `ss` (iproute2) or `lsof`. Support for Linux and WSL is new and not fully tested yet. Windows without WSL is not supported.

## What it does

- **This session** fills itself in. A service belongs to the session when its process descends from a shell that the session opened, or carries the session's ID in its environment. Processes that Claude Code starts directly, such as MCP servers, do not count.
- **Others** lists services you choose to follow, such as a shared database. Press `✎` to choose them and to give any service a nickname. Your choices apply to every session.
- The dot is green while a service is up and red when it is down. In the panel it is yellow after you press `▶`, until the service is up.
- An icon shows the kind of service: 🐍 Python, 💎 Puma and Ruby, 🐘 Postgres, 🐬 MySQL, 🍃 MongoDB, 🐳 Docker, ⚡ Vite, 🥟 Bun, 🦕 Deno, ☕ Java. Any other kind is shown by name, such as `cache · redis`.

| Icon | Action |
|---|---|
| `↗` | Open `http://localhost:PORT` in the browser; not shown for databases, caches and workers |
| `⧉` | Copy `localhost:PORT` |
| `■` | Stop a service of this session, after a confirmation |
| `▶` | Start a stopped service again |
| `✕` | Remove a stopped service from the list |
| `↓` / `↑` | Move to a band above the prompt, with the name on a separator line and the services below it / back to the panel |
| `–` | Hide everything; `/stovecheck` brings it back |

`/stovecheck` opens the panel, or the band if you set `position` to `bottom`, and prints the list of services. `/stovecheck side`, `/stovecheck bottom` and `/stovecheck hidden` pick a mode. The words the command suggests in Portuguese and Spanish work too.

The interface is in English, Brazilian Portuguese and Spanish. It follows the language set in Claude Code or, when none is set, the `LC_ALL` or `LANG` variable. Any other language gives English. To change it, open `/config` and search for `stovecheck`.

## Options

Open `/config` and search for `stovecheck`:

| Option | Values | Default |
|---|---|---|
| `start` | `last`: the last mode used, in any session; `open`: at `position`; `closed`: hidden until you run `/stovecheck` | `last` |
| `position` | `side`: the panel beside the chat; `bottom`: the band above the prompt | `side` |
| `language` | `auto`, `pt-BR`, `en-US`, `es` | `auto` |

With `last`, `position` counts at the start only while no mode has been used yet. With `open` or `closed`, a mode you pick with the icons or the command lasts until the mod starts again. A change in `/config` restarts the mod, so it applies at once to the session you are in.

## Examples

1. **See what a session started.** Ask Claude: "Start the dev server in the background." The service appears under This session, with its port. Press `↗` to open it.
2. **Stop what you forgot.** Press `■` next to a service and confirm. The dot turns red. Press `▶` to start it again, or `✕` to remove it from the list.
3. **Follow a shared database.** Press `✎` under Others, select the database, and press the `✎` beside it to give it a nickname. It appears in every session.

## What it runs on your machine

Stovecheck runs local commands with your user's permissions. It makes no network requests of its own. The list that `/stovecheck` prints stays in the local transcript and is marked as display only, so it is left out of requests to the model. The exception: if you run the command while Claude is working, Claude Code may keep that text in its requests.

- **Every 5 seconds, and after each Bash call:** `lsof` (`ss` on Linux, when installed) and `ps`, to list listening ports and processes. For each new service it also reads the working folder and one environment variable, `CLAUDE_CODE_SESSION_ID`. Other variables are discarded by the shell command before the mod sees them. This goes on while the panel is hidden, but not in `claude -p`.
- **About every 15 seconds, and on every scan during a `docker` command and for 60 seconds after it:** `docker ps` and `docker inspect`, when Docker is installed and running.
- **Bash calls of the session:** the mod keeps the last 50 commands in memory, to know how to start a service again. They are not written to disk.
- **Only when you press a button:** `open` (`xdg-open` on Linux, `explorer.exe` on WSL), `kill` (SIGTERM, or SIGINT for Postgres, never SIGKILL), `docker stop` (Docker itself forces the container to end if it does not stop in time), `docker start`, or the service's original command through `nohup`.

Before it stops a process, the mod checks that the process ID still belongs to the same process. Before it repeats a command that does more than one thing, it shows the command and asks. A leading `cd FOLDER &&`, a redirection to a file and a final `&` do not count as another thing.

It stores on disk, in the mod's own store: the services you follow, nicknames, the panel mode, and which processes and containers belong to which session. The output of a service started with `▶` goes to a log file in the session's scratchpad folder, or in `/tmp`. The [privacy policy](PRIVACY.md) has the details.

## Limits

- A service started with `▶` keeps running after the session ends.
- After `▶`, for about 30 seconds or until the service is up, the mod recognises it by kind and port, or by container name. The same goes for the other stopped services that the same command had started. A matching process counts as the session's, whoever started it.
- `▶` is missing when the original command is unknown or longer than 500 characters, and for services under Others. Containers of the session do not need a known command.
- A service that goes down less than 30 seconds after it started leaves the list, with no red dot and no `▶`.
- A container counts as the session's when it starts while a command that mentions `docker` or `podman` runs in that session, or within 60 seconds after it, even if something else started it.
- Workers without a port are recognised by name: Sidekiq, Solid Queue, and CSS or JavaScript watchers.
- Shells, system processes and most programs inside an `.app` are not listed, even when they listen on a port.

## Troubleshooting

- **The panel is not there:** run `/stovecheck side`. At the start of a session, Claude Code shows a side panel only in a terminal with at least 144 columns, or 110 if you opened the panel before and did not close it by hand. The band has no such limit. If the command does not exist, check in `/plugin` that the mod is enabled, and that `claude --version` is 2.1.287 or later.
- **A service is missing from This session:** it was probably started outside the session. Press `✎` under Others to follow it.
- **A service does not start with `▶`:** after 30 seconds a notice shows the path of the log file. The reason is usually there.
- **Containers are missing:** check that `docker ps` works in your shell.

## Support and privacy

Questions and bugs: [open an issue](https://github.com/magnogouveia/stovecheck/issues). Vulnerabilities: see [SECURITY.md](SECURITY.md). Data: see the [privacy policy](PRIVACY.md).

## Development

How to run it, test it and add a language: see [CONTRIBUTING.md](CONTRIBUTING.md). Changes by version: see the [changelog](CHANGELOG.md).

## License

MIT
