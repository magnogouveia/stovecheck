# Privacy policy

Last updated: 17 December 2026

Stovecheck runs on your machine. It makes no network requests of its own and sends no data to its author, to Anthropic or to anyone else. It has no analytics and no telemetry.

## What it reads

| Data | Why |
|---|---|
| Listening ports and the process list, including command lines | To find services and show their status |
| Working folder and the `CLAUDE_CODE_SESSION_ID` variable of each service | To name the service and to know which session started it |
| Name, image, ports and start time of running Docker containers | To show containers |
| `Bash` commands that the session runs | To start a stopped service again with the same command |

It does not read your messages, Claude's replies or the contents of your files.

## What it keeps, and for how long

| Data | Where | How long |
|---|---|---|
| The last 50 `Bash` commands, and the command that started each service | Memory of the session | Until the session ends |
| Services you follow under Others, with their name, port and process or container ID | Disk | Until you stop following them |
| Nicknames | Disk | Until you clear the nickname |
| Panel mode | Disk | Until you choose another mode |
| Process and container IDs, with the ID of the session that started them | Disk | Entries for processes that ended are removed the next time the mod records a new service |
| Output of a service started with `▶` | A log file in the session's scratchpad folder, or in `/tmp` | Until you or the system delete the file |

The mod does not write the `Bash` commands to disk. The log file holds whatever the service prints.

## How to delete it

Uninstall the mod, close your sessions and delete the files whose names start with `stovecheck` in `~/.claude/plugins/store/`.

## Contact

Open an issue at https://github.com/magnogouveia/stovecheck/issues. Changes to this policy are published in this file, and its history is public.
