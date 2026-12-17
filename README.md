# Stovecheck

**English** · [Português (Brasil)](README.pt-BR.md) · [Español](README.es.md)

**Did I leave the stove on?** Stovecheck is a mod for Claude Code that shows what your session left running: dev servers, databases, background workers and Docker containers, in a panel beside the chat.

```
Stovecheck                   ↓ –

THIS SESSION
● storefront · puma  :3000 ↗ ⧉ ■
○ reports · postgres :5433   ▶ ✕

OTHERS                         ✎
● main database      :5432     ⧉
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

Requires macOS and Claude Code 2.1.287 or later.

## What it does

- **This session** fills itself in. A service belongs to the session when its process descends from a shell that the session opened, or carries the session's ID in its environment.
- **Others** lists services you choose to follow, such as a shared database. Press `✎` to choose them and to give any service a nickname. Your choices apply to every session.
- The dot is green while a service is up, yellow while it starts and red when it is down.

| Icon | Action |
|---|---|
| `↗` | Open `http://localhost:PORT` in the browser |
| `⧉` | Copy the address |
| `■` | Stop the service, after a confirmation |
| `▶` | Start a stopped service again |
| `✕` | Remove a stopped service from the list |
| `↓` / `↑` | Move to a one-line band above the prompt / back to the panel |
| `–` | Hide everything; `/stovecheck` brings it back |

`/stovecheck` opens the panel. `/stovecheck bottom` and `/stovecheck hidden` pick the other modes.

The interface is in English, Brazilian Portuguese and Spanish. It follows the language of Claude Code, then the system language. To change it, open `/config` and search for `stovecheck`.

## Examples

1. **See what a session started.** Ask Claude: "Start the dev server in the background." The service appears under This session, with its port. Press `↗` to open it.
2. **Stop what you forgot.** Press `■` next to a service and confirm. The dot turns red. Press `▶` to start it again, or `✕` to remove it from the list.
3. **Follow a shared database.** Press `✎` under Others, select the database, and press the `✎` beside it to give it a nickname. It appears in every session.

## What it runs on your machine

Stovecheck runs local commands with your user's permissions. It makes no network requests of its own and sends no data anywhere.

- **Every 5 seconds, and after each Bash call:** `lsof` and `ps`, to list listening ports and processes. For each new service it also reads the working folder and one environment variable, `CLAUDE_CODE_SESSION_ID`. Other variables are discarded by the shell command before the mod sees them.
- **Every 15 seconds:** `docker ps` and `docker inspect`, when Docker is installed and running.
- **Bash calls of the session:** the mod keeps the last 50 commands in memory, to know how to start a service again. They are not written to disk.
- **Only when you press a button:** `open`, `kill` (SIGTERM, or SIGINT for Postgres, never SIGKILL), `docker stop`, `docker start`, or the service's original command through `nohup`.

Before it stops a process, the mod checks that the process ID still belongs to the same process. Before it repeats a command that does more than one thing, it shows the command and asks.

It stores on disk, in the mod's own store: the services you follow, nicknames, the panel mode, and which processes belong to which session. The output of a service started with `▶` goes to a log file in the session's scratchpad folder, or in `/tmp`.

## Limits

- A service started with `▶` keeps running after the session ends.
- `▶` is missing when the original command is unknown or longer than 500 characters, and for services under Others.
- A container counts as the session's when it starts during a `docker` command of that session, or within 60 seconds after it.
- Workers without a port are recognised by name: Sidekiq, Solid Queue, and CSS or JavaScript watchers.

## Troubleshooting

- **The panel is not there:** run `/stovecheck`. If the command does not exist, check in `/plugin` that the mod is enabled, and that `claude --version` is 2.1.287 or later.
- **A service is missing from This session:** it was probably started outside the session. Press `✎` under Others to follow it.
- **A service does not start with `▶`:** after 30 seconds a notice shows the path of the log file. The reason is usually there.
- **Containers are missing:** check that `docker ps` works in your shell.

## Support and privacy

Questions and bugs: [open an issue](https://github.com/magnogouveia/stovecheck/issues). Vulnerabilities: see [SECURITY.md](SECURITY.md). Data: see the [privacy policy](PRIVACY.md).

## Development

```
claude --plugin-dir .
claude plugin test .
claude plugin validate .
```

To add a language, add its texts to `hooks/i18n.ts`, its code to `types/index.d.ts` and its option to `.claude-plugin/plugin.json`. Code, commits and issues are in English. When you change this README, update its translations.

## License

MIT
