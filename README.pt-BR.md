# Stovecheck

[English](README.md) · **Português (Brasil)** · [Español](README.es.md)

**Será que deixei o fogão ligado?** Stovecheck é um mod para o Claude Code que mostra o que a sua session deixou rodando: servidores de desenvolvimento, bancos de dados, workers e containers Docker, num painel ao lado do chat.

```
Stovecheck                   ↓ –

DESTA SESSION
● storefront · puma  :3000 ↗ ⧉ ■
○ reports · postgres :5433   ▶ ✕

OUTROS                         ✎
● banco principal    :5432     ⧉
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

Requer macOS e Claude Code 2.1.287 ou mais novo.

## O que ele faz

- **Desta session** se preenche sozinha. Um serviço é da session quando o processo descende de um shell que ela abriu, ou traz o ID da session no ambiente.
- **Outros** lista os serviços que você escolhe acompanhar, como um banco compartilhado. Use `✎` para escolhê-los e para dar um apelido a qualquer serviço. As escolhas valem para todas as sessions.
- A bolinha fica verde com o serviço ativo, amarela enquanto ele inicia e vermelha quando ele está parado.

| Ícone | Ação |
|---|---|
| `↗` | Abre `http://localhost:PORTA` no navegador |
| `⧉` | Copia o endereço |
| `■` | Para o serviço, depois de uma confirmação |
| `▶` | Inicia de novo um serviço parado |
| `✕` | Remove da lista um serviço parado |
| `↓` / `↑` | Move para uma faixa de uma linha acima do prompt / volta ao painel |
| `–` | Oculta tudo; `/stovecheck` traz de volta |

`/stovecheck` abre o painel. `/stovecheck bottom` e `/stovecheck hidden` escolhem os outros modos.

A interface está em inglês, português do Brasil e espanhol. Ela segue o idioma do Claude Code e, depois, o do sistema. Para mudar, abra `/config` e busque `stovecheck`.

## Exemplos

1. **Ver o que a session subiu.** Peça ao Claude: "Suba o servidor de desenvolvimento em segundo plano." O serviço aparece em Desta session, com a porta. Use `↗` para abri-lo.
2. **Parar o que você esqueceu.** Use `■` ao lado do serviço e confirme. A bolinha fica vermelha. Use `▶` para iniciar de novo ou `✕` para remover da lista.
3. **Acompanhar um banco compartilhado.** Use `✎` em Outros, selecione o banco e use o `✎` ao lado dele para dar um apelido. Ele aparece em todas as sessions.

## O que ele executa na sua máquina

O Stovecheck executa comandos locais com as permissões do seu usuário. Ele não faz requisições de rede próprias e não envia dados a lugar nenhum.

- **A cada 5 segundos, e depois de cada chamada Bash:** `lsof` e `ps`, para listar portas e processos. Para cada serviço novo, lê também a pasta de trabalho e uma variável de ambiente, `CLAUDE_CODE_SESSION_ID`. O comando de shell descarta as outras variáveis antes que o mod as veja.
- **A cada 15 segundos:** `docker ps` e `docker inspect`, quando o Docker está instalado e ativo.
- **Chamadas Bash da session:** o mod mantém em memória os últimos 50 comandos, para saber como iniciar um serviço de novo. Eles não são gravados em disco.
- **Só quando você aciona um botão:** `open`, `kill` (SIGTERM, ou SIGINT para o Postgres, nunca SIGKILL), `docker stop`, `docker start`, ou o comando original do serviço por meio de `nohup`.

Antes de parar um processo, o mod verifica se o ID ainda pertence ao mesmo processo. Antes de repetir um comando que faz mais de uma coisa, ele mostra o comando e pergunta.

Ele grava em disco, no armazenamento do próprio mod: os serviços acompanhados, os apelidos, o modo do painel e quais processos são de cada session. A saída de um serviço iniciado com `▶` vai para um arquivo de log na pasta temporária da session, ou em `/tmp`.

## Limites

- Um serviço iniciado com `▶` continua ativo depois que a session termina.
- O `▶` não aparece quando o comando original é desconhecido ou passa de 500 caracteres, nem nos serviços de Outros.
- Um container é da session quando inicia durante um comando `docker` dela, ou até 60 segundos depois.
- Workers sem porta são reconhecidos pelo nome: Sidekiq, Solid Queue e watchers de CSS ou JavaScript.

## Solução de problemas

- **O painel não aparece:** rode `/stovecheck`. Se o comando não existir, verifique em `/plugin` se o mod está ativado, e se `claude --version` é 2.1.287 ou mais novo.
- **Um serviço não está em Desta session:** ele provavelmente foi iniciado fora dela. Use `✎` em Outros para acompanhá-lo.
- **Um serviço não inicia com `▶`:** depois de 30 segundos, um aviso mostra o caminho do log. O motivo costuma estar nele.
- **Os containers não aparecem:** verifique se `docker ps` funciona no seu shell.

## Suporte e privacidade

Dúvidas e defeitos: [abra uma issue](https://github.com/magnogouveia/stovecheck/issues). Vulnerabilidades: veja [SECURITY.md](SECURITY.md). Dados: veja a [política de privacidade](PRIVACY.md). Os dois documentos estão em inglês.

## Desenvolvimento

```
claude --plugin-dir .
claude plugin test .
claude plugin validate .
```

Para incluir um idioma, acrescente os textos em `hooks/i18n.ts`, o código em `types/index.d.ts` e a opção em `.claude-plugin/plugin.json`. Código, commits e issues são em inglês. O [README em inglês](README.md) é a referência.

## Licença

MIT
