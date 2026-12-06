---
name: token-saver
description: Reduz o consumo de tokens e chamadas de API durante leitura e edição de código. Use sempre ao explorar arquivos, diagnosticar git ou editar o repositório.
---

# Token Saver

## Regras de Economia de Contexto
- Nunca use `glob "**/*"` ou `ls` recursivo na raiz sem excluir `node_modules`, `dist`, `.git` e arquivos de lock.
- Antes de ler um arquivo inteiro, use `grep` para localizar exatamente as linhas relevantes e leia apenas o trecho necessário (`offset` e `limit`).
- Agrupe comandos de diagnóstico Git em uma única execução (`git status -s && git diff --stat`).
- Seja direto nas respostas: evite repetir blocos inteiros de código que não foram alterados; mostre apenas o diff ou os trechos modificados.
- Ao concluir uma tarefa ou mudar de Issue, recomende iniciar uma nova sessão para limpar o histórico acumulado.
