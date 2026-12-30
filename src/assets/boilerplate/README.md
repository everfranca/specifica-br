# Boilerplate

Este diretório contém os artefatos distribuídos pelo comando `specifica init` para os diretórios de cada ferramenta de IA mapeada.

## Estrutura

```
boilerplate/
├── skills/       # Skills (pastas com SKILL.md + recursos) instaladas nos diretórios de skills
└── templates/    # Templates de documentos copiados para specs/templates/ do projeto
```

A distribuição é exclusiva de skills: o pacote não contém arquivos de comando customizados, e nenhuma instalação grava comandos em diretórios de comandos das ferramentas. As onze skills distribuídas são `executar-task`, `gerar-prd`, `gerar-techspec`, `planejar-tasks`, `gerar-tasks`, `certificar-tasks`, `gerar-contexto`, `gerar-visao`, `realizar-codereview`, `product-manager` e `techspec-generator`.

## Estrutura padrão de uma skill

```
skills/nome-da-skill/
├── SKILL.md        # Obrigatório: processo, gates e regras (frontmatter name + description + metadata.version)
├── assets/         # Templates usados na geração do artefato
├── scripts/        # Validadores determinísticos em Node.js puro (.mjs, zero dependências)
└── references/     # Material de apoio carregado sob demanda (opcional)
```

## Convenção de frontmatter

Toda skill distribuída declara no topo do `SKILL.md` um bloco de frontmatter entre `---` com os três campos obrigatórios:

- `name`: nome da skill, igual ao nome do diretório, em minúsculas e hífens.
- `description`: descrição em terceira pessoa, com os gatilhos de uso.
- `metadata.version`: versão da skill no formato semântico (`MAJOR.MINOR.PATCH`), aninhada sob `metadata`:

```yaml
---
name: nome-da-skill
description: Descrição da skill em terceira pessoa, com gatilhos de uso.
metadata:
  version: 1.0.0
---
```

Regras de autoria:

- `SKILL.md` com menos de 500 linhas e os três campos obrigatórios do frontmatter sempre presentes.
- Referências de no máximo 1 nível de profundidade: o SKILL.md aponta direto para o arquivo; nunca arquivo apontando para arquivo.
- Scripts são sempre invocados como `node scripts/nome-do-script.mjs`: sem shebang, sem chmod, sem dependências externas ou de sistema operacional (funcionam em Linux, macOS e Windows).
- Caminhos internos da skill usam o token `{{SKILL_DIR}}` (ex.: `{{SKILL_DIR}}/assets/prd-template.md`): a fonte commitada mantém o token e o `init` o substitui pelo caminho absoluto do diretório instalado, com barras normais. Cada skill com recursos declara também o bloco "Resolução do diretório da skill", com a ordem de fallback (base directory do carregador e busca pelo SKILL.md) para modelos que não resolvem caminhos relativos.

## Regra de precedência de templates

Os templates vivem embutidos nos `assets/` de cada skill; o `init` não copia `specs/templates/` por padrão (a cópia é opt-in via flag `--templates`, para customização e versionamento por override). Ao gerar um artefato, a skill usa:

1. `specs/templates/<template>.md` do projeto, se existir no sistema de arquivos (árvore de trabalho atual; prevalece e permite customização pelo usuário);
2. caso contrário, `assets/<template>.md` embutido na própria skill.

Existir significa existir no disco. Template rastreado no Git mas removido da árvore de trabalho é inexistente: a skill NÃO recupera templates do histórico do Git (`git show`, `git log`, `git checkout`) e usa o template embutido.

A precedência do projeto é permanente: projetos legados com `specs/templates/` commitado continuam funcionando, e nenhuma geração pode falhar pela ausência do diretório no projeto.

Antes de gerar, a skill DEVE ler o template efetivo. Gerar sem ler o template invalida a execução.

## Sigilo de caminhos absolutos

O `init` carimba `{{SKILL_DIR}}` com o caminho absoluto da instalação para que qualquer modelo resolva os recursos. Esse caminho é interno da execução: serve para ler templates, referências e rodar validadores. As skills proíbem transcrever caminhos absolutos (com diretório pessoal do usuário) para dentro dos artefatos gerados, e os validadores rejeitam deterministicamente artefatos que contenham caminhos pessoais (prefixos `/home/`, `/Users/` e `C:\Users\`).

A fonte única dos templates é `boilerplate/templates/`, carimbada em build time para dentro dos `assets/` das skills pelo script `scripts/carimbar-templates.mjs` (idempotente). O modo `--check` detecta divergência entre a cópia commitada e o template canônico e encerra com erro, apontando os arquivos divergentes.

## Modificação

Para modificar os artefatos, edite os arquivos neste diretório. As alterações serão refletidas na próxima vez que o comando `init` for executado. Os `assets/` de templates das skills são derivados: altere o template em `templates/` e rode `npm run build` para sincronizá-los.
