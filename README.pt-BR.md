# Stovecheck

[English](README.md) · **Português (Brasil)** · [Español](README.es.md)

**Será que deixei o fogão ligado?** Stovecheck é um mod para o Claude Code que mostra o que a sua session deixou rodando: servidores de desenvolvimento, bancos de dados, workers e containers Docker, num painel ao lado do chat.

```
Stovecheck                   ↓ –

DESTA SESSION
● 💎 storefront      :3000 ↗ ⧉ ■
○ 🐘 reports         :5433   ▶ ✕

OUTROS                         ✎
● 🐘 banco principal :5432     ⧉
```

## Instalação

No prompt de uma session de terminal:

```
/plugin install stovecheck --marketplace magnogouveia/stovecheck
```

Pelo shell:

```
claude plugin install stovecheck --marketplace magnogouveia/stovecheck
```

Requer macOS, Linux ou WSL, e Claude Code 2.1.287 ou mais novo. No Linux e no WSL, requer também `ps` (procps) e `ss` (iproute2) ou `lsof`. O suporte a Linux e WSL é novo e ainda não foi testado por completo. O Windows sem WSL não é compatível.

## O que ele faz

- **Desta session** se preenche sozinha. Um serviço é da session quando o processo descende de um shell que ela abriu, ou traz o ID da session no ambiente. Processos que o Claude Code inicia diretamente, como servidores MCP, não contam.
- **Outros** lista os serviços que você escolhe acompanhar, como um banco compartilhado. Use `✎` para escolhê-los e para dar um apelido a qualquer serviço. As escolhas valem para todas as sessions.
- A bolinha fica verde com o serviço ativo e vermelha quando ele está parado. No painel, fica amarela depois do `▶`, até o serviço ficar ativo.
- Um ícone mostra o tipo do serviço: 🐍 Python, 💎 Puma e Ruby, 🐘 Postgres, 🐬 MySQL, 🍃 MongoDB, 🐳 Docker, ⚡ Vite, 🥟 Bun, 🦕 Deno, ☕ Java. Os outros tipos aparecem pelo nome, como `cache · redis`.

| Ícone | Ação |
|---|---|
| `↗` | Abre `http://localhost:PORTA` no navegador; não aparece em bancos, caches e workers |
| `⧉` | Copia `localhost:PORTA` |
| `■` | Para um serviço desta session, depois de uma confirmação |
| `▶` | Inicia de novo um serviço parado |
| `✕` | Remove da lista um serviço parado |
| `↓` / `↑` | Move para uma faixa acima do prompt, com o nome numa linha separadora e os serviços abaixo dela / volta ao painel |
| `–` | Oculta tudo; `/stovecheck` traz de volta |

`/stovecheck` abre o painel, ou a faixa se `position` for `bottom`, e imprime a lista de serviços. `/stovecheck side`, `/stovecheck bottom` e `/stovecheck hidden` escolhem um modo. As palavras que o comando sugere em português e espanhol também funcionam.

A interface está em inglês, português do Brasil e espanhol. Ela segue o idioma definido no Claude Code ou, se não houver, a variável `LC_ALL` ou `LANG`. Qualquer outro idioma resulta em inglês. Para mudar, abra `/config` e busque `stovecheck`.

## Opções

Abra `/config` e busque `stovecheck`:

| Opção | Valores | Padrão |
|---|---|---|
| `start` | `last`: o último modo usado, em qualquer session; `open`: aberto em `position`; `closed`: oculto até você rodar `/stovecheck` | `last` |
| `position` | `side`: o painel ao lado do chat; `bottom`: a faixa acima do prompt | `side` |
| `language` | `auto`, `pt-BR`, `en-US`, `es` | `auto` |

Com `last`, `position` só vale no início enquanto nenhum modo tiver sido usado. Com `open` ou `closed`, o modo que você escolhe pelos ícones ou pelo comando vale até o mod iniciar de novo. Uma mudança em `/config` reinicia o mod, por isso vale na hora para a session atual.

## Exemplos

1. **Ver o que a session subiu.** Peça ao Claude: "Suba o servidor de desenvolvimento em segundo plano." O serviço aparece em Desta session, com a porta. Use `↗` para abri-lo.
2. **Parar o que você esqueceu.** Use `■` ao lado do serviço e confirme. A bolinha fica vermelha. Use `▶` para iniciar de novo ou `✕` para remover da lista.
3. **Acompanhar um banco compartilhado.** Use `✎` em Outros, selecione o banco e use o `✎` ao lado dele para dar um apelido. Ele aparece em todas as sessions.

## O que ele executa na sua máquina

O Stovecheck executa comandos locais com as permissões do seu usuário. Ele não faz requisições de rede próprias. A lista que o `/stovecheck` imprime fica no transcript local e é marcada como só para exibição, por isso não entra nas requisições ao modelo. A exceção: se você rodar o comando enquanto o Claude trabalha, o Claude Code pode manter esse texto nas requisições.

- **A cada 5 segundos, e depois de cada chamada Bash:** `lsof` (`ss` no Linux, quando instalado) e `ps`, para listar portas e processos. Para cada serviço novo, lê também a pasta de trabalho e uma variável de ambiente, `CLAUDE_CODE_SESSION_ID`. O comando de shell descarta as outras variáveis antes que o mod as veja. Isso continua com o painel oculto, mas não ocorre em `claude -p`.
- **A cada 15 segundos, aproximadamente, e em toda varredura durante um comando `docker` e até 60 segundos depois:** `docker ps` e `docker inspect`, quando o Docker está instalado e ativo.
- **Chamadas Bash da session:** o mod mantém em memória os últimos 50 comandos, para saber como iniciar um serviço de novo. Eles não são gravados em disco.
- **Só quando você aciona um botão:** `open` (`xdg-open` no Linux, `explorer.exe` no WSL), `kill` (SIGTERM, ou SIGINT para o Postgres, nunca SIGKILL), `docker stop` (o próprio Docker força o fim do container se ele não parar a tempo), `docker start`, ou o comando original do serviço por meio de `nohup`.

Antes de parar um processo, o mod verifica se o ID ainda pertence ao mesmo processo. Antes de repetir um comando que faz mais de uma coisa, ele mostra o comando e pergunta. Um `cd PASTA &&` inicial, um redirecionamento para arquivo e um `&` final não contam como outra coisa.

Ele grava em disco, no armazenamento do próprio mod: os serviços acompanhados, os apelidos, o modo do painel e quais processos e containers são de cada session. A saída de um serviço iniciado com `▶` vai para um arquivo de log na pasta temporária da session, ou em `/tmp`. Os detalhes estão na [política de privacidade](PRIVACY.md).

## Limites

- Um serviço iniciado com `▶` continua ativo depois que a session termina.
- Depois do `▶`, por cerca de 30 segundos ou até o serviço ficar ativo, o mod o reconhece pelo tipo e pela porta, ou pelo nome do container. O mesmo vale para os outros serviços parados que o mesmo comando tinha iniciado. Um processo que corresponda conta como da session, não importa quem o iniciou.
- O `▶` não aparece quando o comando original é desconhecido ou passa de 500 caracteres, nem nos serviços de Outros. Containers da session não precisam de comando conhecido.
- Um serviço que cai menos de 30 segundos depois de iniciar sai da lista, sem bolinha vermelha e sem `▶`.
- Um container conta como da session quando inicia durante um comando dela que menciona `docker` ou `podman`, ou até 60 segundos depois, mesmo que outra origem o tenha iniciado.
- Workers sem porta são reconhecidos pelo nome: Sidekiq, Solid Queue e watchers de CSS ou JavaScript.
- Shells, processos do sistema e a maioria dos programas dentro de um `.app` não são listados, mesmo quando escutam uma porta.

## Solução de problemas

- **O painel não aparece:** rode `/stovecheck side`. No início da session, o Claude Code só mostra um painel lateral em terminal com pelo menos 144 colunas, ou 110 se você já abriu o painel antes e não o fechou à mão. A faixa não tem esse limite. Se o comando não existir, verifique em `/plugin` se o mod está ativado, e se `claude --version` é 2.1.287 ou mais novo.
- **Um serviço não está em Desta session:** ele provavelmente foi iniciado fora dela. Use `✎` em Outros para acompanhá-lo.
- **Um serviço não inicia com `▶`:** depois de 30 segundos, um aviso mostra o caminho do log. O motivo costuma estar nele.
- **Os containers não aparecem:** verifique se `docker ps` funciona no seu shell.

## Suporte e privacidade

Dúvidas e defeitos: [abra uma issue](https://github.com/magnogouveia/stovecheck/issues). Vulnerabilidades: veja [SECURITY.md](SECURITY.md). Dados: veja a [política de privacidade](PRIVACY.md). Os dois documentos estão em inglês.

## Desenvolvimento

Como rodar, testar e incluir um idioma: veja [CONTRIBUTING.md](CONTRIBUTING.md). Mudanças por versão: veja o [changelog](CHANGELOG.md). Os dois estão em inglês, e o [README em inglês](README.md) é a referência.

## Licença

MIT
