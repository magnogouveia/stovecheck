# Privacy policy

Last updated: 17 December 2026

Stovecheck runs on your machine. It makes no network requests of its own and has no analytics or telemetry. Its author receives no data.

One command writes to the conversation: `/stovecheck` prints the list of services, with their name, port, status and uptime. Claude Code keeps that text in the transcript on your machine. The mod marks it as display only, so it is left out of requests to the model. The exception: if you run the command while Claude is working, Claude Code may keep the text in its requests, which go to the model provider like the rest of the conversation.

## What it reads

| Data | Why |
|---|---|
| Listening ports and the process list, including command lines | To find services and show their status |
| Working folder and the `CLAUDE_CODE_SESSION_ID` variable of each service | To name the service and to know which session started it |
| Name, image, ports and start time of running Docker containers | To show containers |
| `Bash` commands that the session runs, and the folder they run in | To start a stopped service again with the same command |
| The Claude Code `language` setting and the `LC_ALL`, `LANG` and `SHELL` variables | To choose the language and the shell that starts a service again |
| The operating system | To choose the command that opens the browser |

It does not read your messages, Claude's replies or the contents of your files.

## What it keeps, and for how long

| Data | Where | How long |
|---|---|---|
| The last 50 `Bash` commands, and the command that started each service, with their folders | Memory of the session | Until the session ends |
| Services you follow under Others: name, which includes the name of the project folder, kind, port, uptime when saved, and process ID with start time or container ID. For a worker without a port, also the full path of its working folder | Disk | Until you stop following them |
| Nicknames, with the kind, port and default name of the service. For a worker without a port, also the full path of its working folder | Disk | Until you clear the nickname |
| Panel mode | Disk | Until you choose another mode |
| Process IDs with their start time, and container IDs, with the ID of the session they belong to | Disk | Entries for processes that ended are removed the next time the mod records a new service |
| Output of a service started with `▶` | A log file in the session's scratchpad folder, or in `/tmp` | Until the next `▶` of the same service overwrites it, or you or the system delete the file |

The mod does not write the `Bash` commands to disk. The log file holds whatever the service prints.

## How to delete it

Uninstall the mod, close your sessions and delete the files whose names start with `stovecheck` in `~/.claude/plugins/store/`. Also delete the log files of services started with `▶`. They are named after the service, such as `puma-3000.log`.

## Contact

Open an issue at https://github.com/magnogouveia/stovecheck/issues. Changes to this policy are published in this file, and its history is public.
