---
name: atualizar-branch
description: Traz a branch base (develop/main/master) para a branch da tarefa em qualquer projeto — merge, resolução dos conflitos de texto e também dos de comportamento (código novo da base que precisa da mudança da branch), encoding e fim de linha preservados, testes no runtime real do projeto, documentação e descrição do PR atualizadas. Commit e push só com pedido. Use quando o usuário disser "atualizar a branch", "mergear a develop na branch", "resolver os conflitos da branch", "trazer a develop", "validar o merge da develop", "/atualizar-branch".
---

# Atualizar branch

Merge da base na branch da tarefa (não rebase: a branch costuma já estar no remoto e com PR).
Também serve para **validar** um merge que outra pessoa já fez: pule para o Passo 3.

## Passo 0: versão do projeto primeiro

Se `.agents/skills/atualizar-branch/SKILL.md` ou `.claude/skills/atualizar-branch/SKILL.md`
existir no repositório, siga essa versão. Leia o `AGENTS.md`/`CLAUDE.md` do projeto
(e a memória dele, se o projeto for outro que o da sessão): encoding, testes, runtime e documentação vêm de lá.

## Passo 1: conferir antes de mexer

- `git branch --show-current` e `git status -sb` agora, não no início da sessão.
- Base: a do nome (`feature/<base>/...`), senão a do PR (`gh pr view --json baseRefName`), senão `develop`/`main`/`master`.
- Alterações locais sem commit: pergunte se commita ou guarda (`git stash`). Nunca descarte.
- `git fetch origin`. Se `origin/<base>` já está contida (`git merge-base --is-ancestor origin/<base> HEAD`), não há o que trazer: vá ao Passo 3 só se pediram validação.

## Passo 2: merge e conflitos de texto

- `git merge origin/<base>` (sem `--no-verify`). Em cada conflito, leia os dois lados e o
  `git log` de cada um: o resultado precisa manter **as duas intenções**, nunca só "o nosso"
  ou "o deles" por atalho. Na dúvida sobre a intenção, pergunte.
- Arquivo com encoding próprio (ex.: PHP Windows-1252 da ONE): resolva com troca pontual,
  nunca regrave o arquivo inteiro em UTF-8.
- Ao terminar, não pode sobrar marcador: `git diff --check` e `grep -rn '^<<<<<<<\|^>>>>>>>' -- <arquivos>`.
- Conclua o merge só quando o usuário tiver pedido o commit; senão deixe staged e avise.

## Passo 3: conflitos de comportamento (o merge limpo não prova nada)

1. `git diff origin/<base>...HEAD`: o que a branch muda. `git diff <merge-base-antigo> origin/<base> --stat`: o que chegou da base.
2. Para cada padrão que a branch introduziu (função nova, guarda, checagem, campo, rota),
   procure no código que **chegou da base** lugares equivalentes que ficaram sem ele
   (módulo novo do mesmo tipo, nova chamada da função alterada, tela nova do mesmo fluxo).
   Ex.: a branch fechava conexões ao excluir LPR e guarita; a base trouxe o MIP e a antena, com conexão própria e sem essa proteção.
3. Confira se a base mudou algo de que a branch depende (assinatura, nome, tabela, global) e se o diff final da branch contra a base ainda é só a tarefa.
4. Cada lacuna encontrada é tratada como bug: teste de regressão antes (ver falhar pelo motivo certo), correção mínima no padrão do código vizinho, teste passando. Problema fora do escopo da branch: só aponte.

## Passo 4: estrutura dos arquivos

Para cada arquivo tocado: `file <arquivo>` contra `git show origin/<base>:<arquivo> | file -`
e `git ls-files --eol <arquivo>`. Encoding, CRLF/LF e quebra final iguais aos de antes
(com `core.autocrlf`, compare o `i/` do índice, não só a cópia local).

## Passo 5: testes no runtime real

- Rode os testes da pasta `testes/` (ou o gate do projeto) que cobrem o que a branch e o merge mexeram, **na versão do runtime de produção** (ex.: Node 0.10 da imagem do Córtex, não o Node do host). Suba os containers que o teste precisa.
- Teste que só roda em outro runtime (ex.: `node:test` no host): rode lá e diga onde rodou.
- Placar com antes/depois; falha que já existe na base é apontada como pré-existente.

## Passo 6: documentação, commit e PR

- Atualize o que a regra do projeto pede (ex.: `ARQUITETURA.md`, notas e registro de mudanças da documentação), com `git pull` no repositório da documentação antes de editar. Referência a arquivo ou pasta que a base removeu (ex.: `.specs/`) sai.
- **Commit e push só com pedido explícito**, inclusive do merge. Quando pedirem: commits semânticos (código+testes, docs), push da branch.
- PR já aberto para a branch: não abra outro; atualize a descrição com o que entrou (modelo de PR do projeto). Confira `gh pr view --json mergeable,mergeStateStatus`.

## Relatório

Base e commit trazidos; conflitos de texto e como cada um foi resolvido; conflitos de
comportamento encontrados e corrigidos (com teste); pontos fora do escopo; placar dos
testes e onde rodaram; estado de encoding/fim de linha; o que ficou sem commit/push.
