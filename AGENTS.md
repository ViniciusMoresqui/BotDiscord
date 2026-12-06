# AGENTS.md — Guia de Engenharia do Projeto BotDiscord

## Visão do Projeto
Bot de Discord focado inicialmente em calendário de feriados brasileiros (com contagem regressiva, exibição em partes, destaque dos feriados do mês, comandos públicos para todos os membros e postagens automáticas em canal específico).

## Restrições de Hardware (Servidor Caseiro)
- **CPU:** Intel Core 2 Quad Q8400 (sem AVX/AVX2)
- **RAM:** 4 GB DDR2 667 MHz (2x2 GB)
- **Armazenamento:** SSD 256 GB
- **Energia:** Fonte 200W genérica
- **Diretrizes obrigatórias:**
  - Código e containers devem consumir o mínimo de memória possível (`node dist/index.js` em produção, nunca `ts-node-dev`, limite de heap `--max-old-space-size=256`, `mem_limit` no Docker).
  - Evitar dependências pesadas, polling agressivo ou processamento desnecessário.
  - Sempre prever reconexão, tratamento de erros, cache local/fallback e política `restart: unless-stopped`.

## Fluxo de Trabalho Git & GitHub (Obrigatório)
- **Branches principais:**
  - `main`: Produção. **Somente um humano aprova e faz merge de `develop` para `main`.** Nunca abrir PR de feature diretamente para `main`, nem fazer push direto na `main`.
  - `develop`: Branch de integração. Todas as branches de trabalho (`feat/...`, `fix/...`, `chore/...`, `docs/...`) devem nascer a partir de `develop` e abrir Pull Request apontando para `develop`.
- **Issues:** Bugs, melhorias e novas features devem ter uma GitHub Issue antes ou no início da implementação, com descrição clara e critérios de aceite.
- **Pull Requests:** Todo PR deve referenciar a Issue (`Closes #N` ou `Refs #N`), explicar contexto, alterações, impacto em recursos/memória e evidências de teste (`npm run typecheck`, `npm run build`, testes).
- **Segurança:** Nunca ler, logar ou commitar `.env`, tokens do Discord ou credenciais.

## Time de Agentes (`.opencode/agents/`)
- `@po`: Product Owner — refina requisitos e cria/organiza GitHub Issues com critérios de aceite.
- `@dev`: Dev Sênior — implementa demandas em branches a partir de `develop`, mantendo TypeScript estrito, baixo uso de memória e abrindo PRs para `develop`.
- `@qa`: QA & Code Reviewer — revisa PRs, valida edge cases (fuso `America/Sao_Paulo`, virada de ano, permissões), roda verificações e abre Issues para bugs.
- `@infra`: SRE / Infraestrutura — otimiza Docker, limites de RAM, automação de deploy, systemd/compose e manutenção do servidor Linux caseiro.

## Economia de Contexto (`token-saver`)
- Nunca listar ou fazer glob recursivo incluindo `node_modules`, `dist`, `.git` ou arquivos de lock.
- Usar `grep` antes de ler arquivos grandes e ler apenas trechos necessários (`offset`/`limit`).
- Agrupar comandos de diagnóstico Git (`git status -s && git diff --stat`).
- Respostas curtas e objetivas; recomendar nova sessão ao trocar de Issue.
