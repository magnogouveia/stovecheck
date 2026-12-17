# Stovecheck

[English](README.md) · [Português (Brasil)](README.pt-BR.md) · **Español**

**¿Habré dejado la cocina encendida?** Stovecheck es un mod para Claude Code que muestra lo que tu session dejó en marcha: servidores de desarrollo, bases de datos, workers y contenedores Docker, en un panel junto al chat.

```
Stovecheck                   ↓ –

DE ESTA SESSION
● storefront · puma  :3000 ↗ ⧉ ■
○ reports · postgres :5433   ▶ ✕

OTROS                          ✎
● base principal     :5432     ⧉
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

Requiere macOS y Claude Code 2.1.287 o posterior.

## Qué hace

- **De esta session** se completa sola. Un servicio es de la session cuando su proceso desciende de un shell que ella abrió, o lleva el ID de la session en su entorno.
- **Otros** lista los servicios que eliges seguir, como una base de datos compartida. Usa `✎` para elegirlos y para dar un apodo a cualquier servicio. Tus elecciones valen para todas las sessions.
- El punto es verde cuando el servicio está activo, amarillo mientras se inicia y rojo cuando está detenido.

| Icono | Acción |
|---|---|
| `↗` | Abre `http://localhost:PUERTO` en el navegador |
| `⧉` | Copia la dirección |
| `■` | Detiene el servicio, tras una confirmación |
| `▶` | Inicia de nuevo un servicio detenido |
| `✕` | Quita de la lista un servicio detenido |
| `↓` / `↑` | Mueve a una franja de una línea sobre el prompt / vuelve al panel |
| `–` | Oculta todo; `/stovecheck` lo muestra de nuevo |

`/stovecheck` abre el panel. `/stovecheck bottom` y `/stovecheck hidden` eligen los otros modos.

La interfaz está en inglés, portugués de Brasil y español. Sigue el idioma de Claude Code y, después, el del sistema. Para cambiarlo, abre `/config` y busca `stovecheck`.

## Ejemplos

1. **Ver lo que inició la session.** Pide a Claude: "Inicia el servidor de desarrollo en segundo plano." El servicio aparece en De esta session, con su puerto. Usa `↗` para abrirlo.
2. **Detener lo que olvidaste.** Usa `■` junto al servicio y confirma. El punto se vuelve rojo. Usa `▶` para iniciarlo de nuevo o `✕` para quitarlo de la lista.
3. **Seguir una base de datos compartida.** Usa `✎` en Otros, selecciona la base y usa el `✎` que tiene al lado para darle un apodo. Aparece en todas las sessions.

## Qué ejecuta en tu máquina

Stovecheck ejecuta comandos locales con los permisos de tu usuario. No hace solicitudes de red propias ni envía datos a ningún lugar.

- **Cada 5 segundos, y después de cada llamada Bash:** `lsof` y `ps`, para listar puertos y procesos. Para cada servicio nuevo lee también la carpeta de trabajo y una variable de entorno, `CLAUDE_CODE_SESSION_ID`. El comando de shell descarta las demás variables antes de que el mod las vea.
- **Cada 15 segundos:** `docker ps` y `docker inspect`, cuando Docker está instalado y activo.
- **Llamadas Bash de la session:** el mod guarda en memoria los últimos 50 comandos, para saber cómo iniciar de nuevo un servicio. No se escriben en disco.
- **Solo cuando pulsas un botón:** `open`, `kill` (SIGTERM, o SIGINT para Postgres, nunca SIGKILL), `docker stop`, `docker start`, o el comando original del servicio mediante `nohup`.

Antes de detener un proceso, el mod comprueba que el ID siga siendo del mismo proceso. Antes de repetir un comando que hace más de una cosa, muestra el comando y pregunta.

Guarda en disco, en el almacenamiento del propio mod: los servicios que sigues, los apodos, el modo del panel y qué procesos son de cada session. La salida de un servicio iniciado con `▶` va a un archivo de log en la carpeta temporal de la session, o en `/tmp`.

## Límites

- Un servicio iniciado con `▶` sigue activo cuando termina la session.
- `▶` no aparece cuando el comando original es desconocido o supera los 500 caracteres, ni en los servicios de Otros.
- Un contenedor es de la session cuando se inicia durante un comando `docker` de ella, o hasta 60 segundos después.
- Los workers sin puerto se reconocen por su nombre: Sidekiq, Solid Queue y watchers de CSS o JavaScript.

## Solución de problemas

- **El panel no aparece:** ejecuta `/stovecheck`. Si el comando no existe, comprueba en `/plugin` que el mod esté activado, y que `claude --version` sea 2.1.287 o posterior.
- **Un servicio no está en De esta session:** probablemente se inició fuera de ella. Usa `✎` en Otros para seguirlo.
- **Un servicio no se inicia con `▶`:** a los 30 segundos, un aviso muestra la ruta del log. El motivo suele estar ahí.
- **Los contenedores no aparecen:** comprueba que `docker ps` funcione en tu shell.

## Soporte y privacidad

Preguntas y errores: [abre una issue](https://github.com/magnogouveia/stovecheck/issues). Vulnerabilidades: consulta [SECURITY.md](SECURITY.md). Datos: consulta la [política de privacidad](PRIVACY.md). Ambos documentos están en inglés.

## Desarrollo

```
claude --plugin-dir .
claude plugin test .
claude plugin validate .
```

Para añadir un idioma, agrega los textos en `hooks/i18n.ts`, el código en `types/index.d.ts` y la opción en `.claude-plugin/plugin.json`. El código, los commits y las issues van en inglés. El [README en inglés](README.md) es la referencia.

## Licencia

MIT
