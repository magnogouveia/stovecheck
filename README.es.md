# Stovecheck

[English](README.md) · [Português (Brasil)](README.pt-BR.md) · **Español**

**¿Habré dejado la cocina encendida?** Stovecheck es un mod para Claude Code que muestra lo que tu session dejó en marcha: servidores de desarrollo, bases de datos, workers y contenedores Docker, en un panel junto al chat.

```
Stovecheck                   ↓ –

DE ESTA SESSION
● 💎 storefront      :3000 ↗ ⧉ ■
○ 🐘 reports         :5433   ▶ ✕

OTROS                          ✎
● 🐘 base principal  :5432     ⧉
```

## Instalación

En el prompt de una session de terminal:

```
/plugin install stovecheck --marketplace magnogouveia/stovecheck
```

Desde el shell:

```
claude plugin install stovecheck --marketplace magnogouveia/stovecheck
```

Requiere macOS, Linux o WSL, y Claude Code 2.1.287 o posterior. En Linux y WSL también requiere `ps` (procps) y `ss` (iproute2) o `lsof`. La compatibilidad con Linux y WSL es nueva y aún no se ha probado por completo. Windows sin WSL no es compatible.

## Qué hace

- **De esta session** se completa sola. Un servicio es de la session cuando su proceso desciende de un shell que ella abrió, o lleva el ID de la session en su entorno. Los procesos que Claude Code inicia directamente, como los servidores MCP, no cuentan.
- **Otros** lista los servicios que eliges seguir, como una base de datos compartida. Usa `✎` para elegirlos y para dar un apodo a cualquier servicio. Tus elecciones valen para todas las sessions.
- El punto es verde cuando el servicio está activo y rojo cuando está detenido. En el panel, es amarillo después de `▶`, hasta que el servicio esté activo.
- Un icono muestra el tipo de servicio: 🐍 Python, 💎 Puma y Ruby, 🐘 Postgres, 🐬 MySQL, 🍃 MongoDB, 🐳 Docker, ⚡ Vite, 🥟 Bun, 🦕 Deno, ☕ Java. Los demás tipos aparecen por su nombre, como `cache · redis`.

| Icono | Acción |
|---|---|
| `↗` | Abre `http://localhost:PUERTO` en el navegador; no aparece en bases de datos, cachés ni workers |
| `⧉` | Copia `localhost:PUERTO` |
| `■` | Detiene un servicio de esta session, tras una confirmación |
| `▶` | Inicia de nuevo un servicio detenido |
| `✕` | Quita de la lista un servicio detenido |
| `↓` / `↑` | Mueve a una franja sobre el prompt, con el nombre en una línea separadora y los servicios debajo de ella / vuelve al panel |
| `–` | Oculta todo; `/stovecheck` lo muestra de nuevo |

`/stovecheck` abre el panel, o la franja si `position` es `bottom`, e imprime la lista de servicios. `/stovecheck side`, `/stovecheck bottom` y `/stovecheck hidden` eligen un modo. Las palabras que el comando sugiere en portugués y español también funcionan.

La interfaz está en inglés, portugués de Brasil y español. Sigue el idioma definido en Claude Code o, si no hay ninguno, la variable `LC_ALL` o `LANG`. Cualquier otro idioma da como resultado inglés. Para cambiarlo, abre `/config` y busca `stovecheck`.

## Opciones

Abre `/config` y busca `stovecheck`:

| Opción | Valores | Predeterminado |
|---|---|---|
| `start` | `last`: el último modo usado, en cualquier session; `open`: abierto en `position`; `closed`: oculto hasta que ejecutes `/stovecheck` | `last` |
| `position` | `side`: el panel al lado del chat; `bottom`: la franja encima del prompt | `side` |
| `language` | `auto`, `pt-BR`, `en-US`, `es` | `auto` |

Con `last`, `position` solo cuenta al inicio mientras no se haya usado ningún modo. Con `open` o `closed`, el modo que eliges con los iconos o el comando dura hasta que el mod se inicie de nuevo. Un cambio en `/config` reinicia el mod, por eso se aplica al instante en la session actual.

## Ejemplos

1. **Ver lo que inició la session.** Pide a Claude: "Inicia el servidor de desarrollo en segundo plano." El servicio aparece en De esta session, con su puerto. Usa `↗` para abrirlo.
2. **Detener lo que olvidaste.** Usa `■` junto al servicio y confirma. El punto se vuelve rojo. Usa `▶` para iniciarlo de nuevo o `✕` para quitarlo de la lista.
3. **Seguir una base de datos compartida.** Usa `✎` en Otros, selecciona la base y usa el `✎` que tiene al lado para darle un apodo. Aparece en todas las sessions.

## Qué ejecuta en tu máquina

Stovecheck ejecuta comandos locales con los permisos de tu usuario. No hace solicitudes de red propias. La lista que imprime `/stovecheck` queda en el transcript local y se marca como solo para mostrar, por eso no entra en las solicitudes al modelo. La excepción: si ejecutas el comando mientras Claude trabaja, Claude Code puede mantener ese texto en las solicitudes.

- **Cada 5 segundos, y después de cada llamada Bash:** `lsof` (`ss` en Linux, si está instalado) y `ps`, para listar puertos y procesos. Para cada servicio nuevo lee también la carpeta de trabajo y una variable de entorno, `CLAUDE_CODE_SESSION_ID`. El comando de shell descarta las demás variables antes de que el mod las vea. Esto continúa con el panel oculto, pero no ocurre en `claude -p`.
- **Cada 15 segundos, aproximadamente, y en cada exploración durante un comando `docker` y hasta 60 segundos después:** `docker ps` y `docker inspect`, cuando Docker está instalado y activo.
- **Llamadas Bash de la session:** el mod guarda en memoria los últimos 50 comandos, para saber cómo iniciar de nuevo un servicio. No se escriben en disco.
- **Solo cuando pulsas un botón:** `open` (`xdg-open` en Linux, `explorer.exe` en WSL), `kill` (SIGTERM, o SIGINT para Postgres, nunca SIGKILL), `docker stop` (el propio Docker fuerza el fin del contenedor si no se detiene a tiempo), `docker start`, o el comando original del servicio mediante `nohup`.

Antes de detener un proceso, el mod comprueba que el ID siga siendo del mismo proceso. Antes de repetir un comando que hace más de una cosa, muestra el comando y pregunta. Un `cd CARPETA &&` inicial, una redirección a un archivo y un `&` final no cuentan como otra cosa.

Guarda en disco, en el almacenamiento del propio mod: los servicios que sigues, los apodos, el modo del panel y qué procesos y contenedores son de cada session. La salida de un servicio iniciado con `▶` va a un archivo de log en la carpeta temporal de la session, o en `/tmp`. Los detalles están en la [política de privacidad](PRIVACY.md).

## Límites

- Un servicio iniciado con `▶` sigue activo cuando termina la session.
- Después de `▶`, durante unos 30 segundos o hasta que el servicio esté activo, el mod lo reconoce por el tipo y el puerto, o por el nombre del contenedor. Lo mismo vale para los otros servicios detenidos que el mismo comando había iniciado. Un proceso que coincida cuenta como de la session, sin importar quién lo inició.
- `▶` no aparece cuando el comando original es desconocido o supera los 500 caracteres, ni en los servicios de Otros. Los contenedores de la session no necesitan un comando conocido.
- Un servicio que se cae menos de 30 segundos después de iniciarse sale de la lista, sin punto rojo y sin `▶`.
- Un contenedor cuenta como de la session cuando se inicia durante un comando de ella que menciona `docker` o `podman`, o hasta 60 segundos después, aunque lo haya iniciado otro origen.
- Los workers sin puerto se reconocen por su nombre: Sidekiq, Solid Queue y watchers de CSS o JavaScript.
- Los shells, los procesos del sistema y la mayoría de los programas dentro de un `.app` no se listan, aunque escuchen en un puerto.

## Solución de problemas

- **El panel no aparece:** ejecuta `/stovecheck side`. Al inicio de la session, Claude Code solo muestra un panel lateral en una terminal de al menos 144 columnas, o 110 si ya abriste el panel antes y no lo cerraste a mano. La franja no tiene ese límite. Si el comando no existe, comprueba en `/plugin` que el mod esté activado, y que `claude --version` sea 2.1.287 o posterior.
- **Un servicio no está en De esta session:** probablemente se inició fuera de ella. Usa `✎` en Otros para seguirlo.
- **Un servicio no se inicia con `▶`:** a los 30 segundos, un aviso muestra la ruta del log. El motivo suele estar ahí.
- **Los contenedores no aparecen:** comprueba que `docker ps` funcione en tu shell.

## Soporte y privacidad

Preguntas y errores: [abre una issue](https://github.com/magnogouveia/stovecheck/issues). Vulnerabilidades: consulta [SECURITY.md](SECURITY.md). Datos: consulta la [política de privacidad](PRIVACY.md). Ambos documentos están en inglés.

## Desarrollo

Cómo ejecutarlo, probarlo y añadir un idioma: consulta [CONTRIBUTING.md](CONTRIBUTING.md). Cambios por versión: consulta el [changelog](CHANGELOG.md). Ambos están en inglés, y el [README en inglés](README.md) es la referencia.

## Licencia

MIT
