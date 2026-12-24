import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';

import { RoteamentoService } from '../dist/utils/roteamento-service.js';
import type {
  RoteamentoArquivo,
  PlanoResolvido,
} from '../dist/types/roteamento.js';

const servico = new RoteamentoService();
const diretorios: string[] = [];

const EXEMPLO: RoteamentoArquivo = {
  padrao: {
    tool: 'opencode',
    model: 'glm-5.3',
    effort: 'high',
  },
  grupos: [
    { nome: 'backend', tasks: '1-4', model: 'glm-5.3', effort: 'xhigh' },
    {
      nome: 'testes',
      tasks: '5-6',
      tool: 'claudecode',
      model: 'claude-sonnet-4-5',
      effort: 'medium',
    },
  ],
  tasks: [{ numero: 7, effort: 'low' }],
};

const EXEMPLO_JSON = `{
  // Roteamento de execucao desta feature.
  "padrao": {
    "tool": "opencode",
    "model": "glm-5.3",
    "effort": "high",
  },
  "grupos": [
    { "nome": "backend", "tasks": "1-4", "model": "glm-5.3", "effort": "xhigh" },
    { "nome": "testes", "tasks": "5-6", "tool": "claudecode", "model": "claude-sonnet-4-5", "effort": "medium" },
  ],
  "tasks": [
    { "numero": 7, "effort": "low" },
  ],
}`;

const MENSAGEM_MODELO =
  '--model é obrigatória. Informe o modelo que a ferramenta deve usar no lote. Exemplo: specifica-br executar-tasks specs/features/minha-feature --model sonnet --effort medium ou declare model/effort no roteamento';

const MENSAGEM_ESFORCO =
  '--effort é obrigatória. Informe o nível de esforço ou a variante do provedor (ex.: low, medium, high, xhigh, max, default). Exemplo: specifica-br executar-tasks specs/features/minha-feature --model sonnet --effort medium ou declare model/effort no roteamento';

async function criarDiretorio(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'roteamento-'));
  diretorios.push(dir);
  return dir;
}

function mensagemDeErro(acao: () => void): string {
  try {
    acao();
  } catch (erro) {
    return (erro as Error).message;
  }
  assert.fail('era esperado que a acao lancasse erro');
}

async function mensagemDeErroAsync(acao: () => Promise<unknown>): Promise<string> {
  try {
    await acao();
  } catch (erro) {
    return (erro as Error).message;
  }
  assert.fail('era esperado que a acao assincrona lancasse erro');
}

afterEach(async () => {
  await Promise.all(diretorios.splice(0).map((dir) => fs.remove(dir)));
});

test('existe equivale a declaracao ativa: ausente, vazio e so comentarios nao ativam', async () => {
  const dir = await criarDiretorio();
  assert.equal(await servico.existe(dir), false);

  await fs.writeFile(path.join(dir, 'roteamento-tasks.json'), '');
  assert.equal(await servico.existe(dir), false);

  await fs.writeFile(path.join(dir, 'roteamento-tasks.json'), '{}');
  assert.equal(await servico.existe(dir), false);

  await fs.writeFile(
    path.join(dir, 'roteamento-tasks.json'),
    '// comentario de linha\n/* comentario de bloco */\n'
  );
  assert.equal(await servico.existe(dir), false);

  await fs.writeFile(
    path.join(dir, 'roteamento-tasks.json'),
    '{ "padrao": {}, "grupos": [], "tasks": [] }'
  );
  assert.equal(await servico.existe(dir), false);

  await fs.writeFile(path.join(dir, 'roteamento-tasks.json'), EXEMPLO_JSON);
  assert.equal(await servico.existe(dir), true);
});

test('ler interpreta JSONC com comentarios e virgula final', async () => {
  const dir = await criarDiretorio();
  const arquivo = path.join(dir, 'roteamento-tasks.json');
  await fs.writeFile(arquivo, EXEMPLO_JSON);

  const declaracao = await servico.ler(dir);

  assert.deepEqual(declaracao, EXEMPLO);
  assert.equal(await servico.existe(dir), true);

  const plano = servico.resolver(declaracao, {}, [1, 2, 3, 4, 5, 6, 7], [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(plano.arquivo, arquivo);
});

test('ler em arquivo so com comentarios equivale a declaracao vazia', async () => {
  const dir = await criarDiretorio();
  await fs.writeFile(
    path.join(dir, 'roteamento-tasks.json'),
    '// apenas comentario\n/* bloco */\n'
  );

  const declaracao = await servico.ler(dir);
  assert.deepEqual(declaracao, {});
});

test('checagem 1: sintaxe JSONC invalida usa a mensagem do parser com posicao', async () => {
  const dir = await criarDiretorio();
  await fs.writeFile(
    path.join(dir, 'roteamento-tasks.json'),
    '{ "padrao": { "model": "glm" '
  );

  const mensagem = await mensagemDeErroAsync(() => servico.ler(dir));
  const prefixo = 'erro de sintaxe em roteamento-tasks.json: ';

  assert.equal(mensagem.startsWith(prefixo), true);
  assert.equal(mensagem.length > prefixo.length, true);
  assert.match(mensagem, /position|line|column|pos/i);
});

test('exemplo canonico resolve exatamente a tabela de resolucao do PRD', () => {
  servico.validar(EXEMPLO, [1, 2, 3, 4, 5, 6, 7]);
  const plano = servico.resolver(EXEMPLO, {}, [1, 2, 3, 4, 5, 6, 7], [1, 2, 3, 4, 5, 6, 7]);

  assert.deepEqual(plano.porTask.get(1), {
    tool: 'opencode',
    model: 'glm-5.3',
    effort: 'xhigh',
  });
  assert.deepEqual(plano.porTask.get(4), {
    tool: 'opencode',
    model: 'glm-5.3',
    effort: 'xhigh',
  });
  assert.deepEqual(plano.porTask.get(5), {
    tool: 'claudecode',
    model: 'claude-sonnet-4-5',
    effort: 'medium',
  });
  assert.deepEqual(plano.porTask.get(6), {
    tool: 'claudecode',
    model: 'claude-sonnet-4-5',
    effort: 'medium',
  });
  assert.deepEqual(plano.porTask.get(7), {
    tool: 'opencode',
    model: 'glm-5.3',
    effort: 'low',
  });
  assert.deepEqual(plano.ferramentasDistintas, ['opencode', 'claudecode']);
  assert.equal(plano.selecaoFinal, 'todas');
  assert.deepEqual(plano.sobreposicoes, []);
  assert.deepEqual(plano.padrao, EXEMPLO.padrao);
  assert.deepEqual(plano.grupos, EXEMPLO.grupos);
  assert.deepEqual(plano.tasksIndividuais, EXEMPLO.tasks);
  assert.deepEqual([...plano.porTask.keys()], [1, 2, 3, 4, 5, 6, 7]);
});

test('checagem 2: campo fora da whitelist e recusado em todos os niveis', () => {
  assert.equal(
    mensagemDeErro(() =>
      servico.validar({ extra: true }, [1], { tool: 'opencode', model: 'm', effort: 'high' })
    ),
    "campo 'extra' invalido em arquivo: campo fora da lista nominal"
  );
  assert.equal(
    mensagemDeErro(() => servico.validar({ padrao: { modelo: 'x' } }, [1])),
    "campo 'modelo' invalido em padrao: campo fora da lista nominal"
  );
  assert.equal(
    mensagemDeErro(() =>
      servico.validar(
        { grupos: [{ nome: 'a', tasks: '1', extra: 'x' }] },
        [1]
      )
    ),
    "campo 'extra' invalido em grupos: campo fora da lista nominal"
  );
  assert.equal(
    mensagemDeErro(() =>
      servico.validar({ tasks: [{ numero: 1, extra: 'x' }] }, [1])
    ),
    "campo 'extra' invalido em tasks: campo fora da lista nominal"
  );
});

test('checagem 3: tipos errados sao recusados com o tipo esperado', () => {
  assert.equal(
    mensagemDeErro(() => servico.validar({ padrao: { model: 3 } }, [1])),
    "campo 'model' invalido em padrao: tipo invalido - esperado string"
  );
  assert.equal(
    mensagemDeErro(() => servico.validar({ padrao: 'x' }, [1])),
    "campo 'padrao' invalido em arquivo: tipo invalido - esperado objeto"
  );
  assert.equal(
    mensagemDeErro(() => servico.validar({ grupos: {} }, [1])),
    "campo 'grupos' invalido em arquivo: tipo invalido - esperado array"
  );
  assert.equal(
    mensagemDeErro(() =>
      servico.validar({ tasks: [{ numero: '1' }] }, [1])
    ),
    "campo 'numero' invalido em tasks: tipo invalido - esperado numero inteiro"
  );
  assert.equal(
    mensagemDeErro(() =>
      servico.validar({ tasks: [{ numero: 1.5 }] }, [1])
    ),
    "campo 'numero' invalido em tasks: tipo invalido - esperado numero inteiro"
  );
  assert.equal(
    mensagemDeErro(() =>
      servico.validar({ grupos: [{ nome: 'a', tasks: [1] }] }, [1])
    ),
    "campo 'tasks' invalido em grupos: tipo invalido - esperado string"
  );
});

test('checagem 4: valor vazio em string declarada e recusado por nivel', () => {
  assert.equal(
    mensagemDeErro(() => servico.validar({ padrao: { model: '' } }, [1])),
    "campo 'model' invalido em padrao: valor vazio"
  );
  assert.equal(
    mensagemDeErro(() => servico.validar({ padrao: { tasks: '' } }, [1])),
    "campo 'tasks' invalido em padrao: valor vazio"
  );
  assert.equal(
    mensagemDeErro(() =>
      servico.validar({ grupos: [{ nome: '', tasks: '1' }] }, [1])
    ),
    "campo 'nome' invalido em grupos: valor vazio"
  );
  assert.equal(
    mensagemDeErro(() =>
      servico.validar({ groups: [] } as never, [1])
    ),
    "campo 'groups' invalido em arquivo: campo fora da lista nominal"
  );
});

test('checagem 5: grupo sem nome ou tasks e task sem numero sao obrigatorios', () => {
  assert.equal(
    mensagemDeErro(() => servico.validar({ grupos: [{ tasks: '1' }] }, [1])),
    "campo 'nome' invalido em grupos: obrigatorio"
  );
  assert.equal(
    mensagemDeErro(() =>
      servico.validar({ grupos: [{ nome: 'a' }] }, [1])
    ),
    "campo 'tasks' invalido em grupos: obrigatorio"
  );
  assert.equal(
    mensagemDeErro(() =>
      servico.validar({ tasks: [{ model: 'glm' }] }, [1])
    ),
    "campo 'numero' invalido em tasks: obrigatorio"
  );
});

test('checagem 6: effort com # e recusado em todos os niveis', () => {
  assert.equal(
    mensagemDeErro(() =>
      servico.validar({ padrao: { effort: 'high#x' } }, [1])
    ),
    "campo 'effort' invalido em padrao: valor nao pode conter '#'"
  );
  assert.equal(
    mensagemDeErro(() =>
      servico.validar(
        { grupos: [{ nome: 'a', tasks: '1', effort: 'high#x' }] },
        [1]
      )
    ),
    "campo 'effort' invalido em grupos: valor nao pode conter '#'"
  );
  assert.equal(
    mensagemDeErro(() =>
      servico.validar({ tasks: [{ numero: 1, effort: 'high#x' }] }, [1])
    ),
    "campo 'effort' invalido em tasks: valor nao pode conter '#'"
  );
});

test('checagem 7: nome de grupo duplicado e recusado', () => {
  const mensagem = mensagemDeErro(() =>
    servico.validar(
      {
        grupos: [
          { nome: 'backend', tasks: '1' },
          { nome: 'backend', tasks: '2' },
        ],
      },
      [1, 2]
    )
  );

  assert.equal(
    mensagem,
    "campo 'nome' invalido em grupos: nome duplicado 'backend'"
  );
});

test('checagem 8: numero duplicado nas tasks individuais e recusado', () => {
  const mensagem = mensagemDeErro(() =>
    servico.validar(
      { tasks: [{ numero: 1, model: 'a' }, { numero: 1, model: 'b' }] },
      [1]
    )
  );

  assert.equal(
    mensagem,
    "campo 'numero' invalido em tasks: task 1 declarada duas vezes"
  );
});

test('checagem 9: gramatica de selecao invalida reusa os literais vigentes', () => {
  assert.equal(
    mensagemDeErro(() => servico.validar({ padrao: { tasks: 'a,b' } }, [1, 2])),
    'selecao invalida'
  );
  assert.equal(
    mensagemDeErro(() =>
      servico.validar(
        { grupos: [{ nome: 'a', tasks: '3-1' }] },
        [1, 2, 3]
      )
    ),
    'intervalo invertido'
  );
  assert.equal(
    mensagemDeErro(() =>
      servico.validar(
        { grupos: [{ nome: 'a', tasks: '1-999999999' }] },
        [1, 2, 3]
      )
    ),
    'trecho invalido'
  );
  assert.equal(
    mensagemDeErro(() =>
      servico.validar(
        { grupos: [{ nome: 'a', tasks: ',' }] },
        [1, 2, 3]
      )
    ),
    'selecao vazia'
  );
});

test('checagem 10: task inexistente em selecao ou individual e recusada', () => {
  assert.equal(
    mensagemDeErro(() =>
      servico.validar(
        { grupos: [{ nome: 'a', tasks: '1-3' }] },
        [1, 2]
      )
    ),
    'task 3 nao existe nesta feature (disponiveis: 1-2)'
  );
  assert.equal(
    mensagemDeErro(() =>
      servico.validar(
        { tasks: [{ numero: 5, model: 'x' }] },
        [1, 2, 3, 4]
      )
    ),
    'task 5 nao existe nesta feature (disponiveis: 1-4)'
  );
});

test('checagem 11: ferramenta invalida usa a mensagem vigente com a lista de slugs', () => {
  assert.equal(
    mensagemDeErro(() =>
      servico.validar({ padrao: { tool: 'vscode' } }, [1])
    ),
    'ferramenta vscode invalida. Use um de: claudecode, cursor, gemini-cli, kiro, opencode, codex'
  );
});

test('checagem 12: ferramenta sem contrato validado usa a mensagem dinamica do registro', () => {
  assert.equal(
    mensagemDeErro(() =>
      servico.validar({ padrao: { tool: 'cursor' } }, [1])
    ),
    'contrato de execucao de Cursor ainda nao validado nesta versao. Disponiveis: ClaudeCode, OpenCode'
  );
  assert.equal(
    mensagemDeErro(() =>
      servico.validar(
        { tasks: [{ numero: 1, tool: 'kiro' }] },
        [1]
      )
    ),
    'contrato de execucao de Kiro ainda nao validado nesta versao. Disponiveis: ClaudeCode, OpenCode'
  );
});

test('checagem 13: grupos sobrepostos sao recusados com os nomes', () => {
  const mensagem = mensagemDeErro(() =>
    servico.validar(
      {
        grupos: [
          { nome: 'backend', tasks: '1-3' },
          { nome: 'testes', tasks: '2-4' },
        ],
      },
      [1, 2, 3, 4]
    )
  );

  assert.equal(
    mensagem,
    "task 2 declarada nos grupos 'backend' e 'testes'"
  );
});

test('checagem 14: codex em grupo ou task e recusado, e padrao.tool codex sozinho e valido', () => {
  const mensagemCodex =
    'codex vale apenas para o lote inteiro: remova a tool de grupo/task do roteamento ou nao use --tool codex';

  assert.equal(
    mensagemDeErro(() =>
      servico.validar(
        { grupos: [{ nome: 'a', tasks: '1', tool: 'codex' }] },
        [1]
      )
    ),
    mensagemCodex
  );
  assert.equal(
    mensagemDeErro(() =>
      servico.validar(
        { tasks: [{ numero: 1, tool: 'codex' }] },
        [1]
      )
    ),
    mensagemCodex
  );
  assert.equal(
    mensagemDeErro(() =>
      servico.validar(
        {
          padrao: { tool: 'codex' },
          grupos: [{ nome: 'a', tasks: '1', tool: 'opencode' }],
        },
        [1]
      )
    ),
    mensagemCodex
  );

  const declaracaoCodex: RoteamentoArquivo = {
    padrao: { tool: 'codex', model: 'gpt-5', effort: 'high' },
    grupos: [{ nome: 'a', tasks: '1', effort: 'low' }],
  };
  servico.validar(declaracaoCodex, [1]);
  const plano = servico.resolver(declaracaoCodex, {}, [1], [1]);
  assert.deepEqual(plano.porTask.get(1), {
    tool: 'codex',
    model: 'gpt-5',
    effort: 'low',
  });
});

test('checagem 14: flag codex combinada com ferramenta em grupo ou task e recusada', () => {
  const declaracao: RoteamentoArquivo = {
    padrao: { model: 'm', effort: 'high' },
    grupos: [{ nome: 'a', tasks: '1', tool: 'opencode' }],
  };
  const mensagemCodex =
    'codex vale apenas para o lote inteiro: remova a tool de grupo/task do roteamento ou nao use --tool codex';

  assert.equal(
    mensagemDeErro(() =>
      servico.validar(declaracao, [1], { tool: 'codex' })
    ),
    mensagemCodex
  );
  assert.equal(
    mensagemDeErro(() =>
      servico.resolver(declaracao, { tool: 'codex' }, [1], [1])
    ),
    mensagemCodex
  );
});

test('checagem 15: cobertura incompleta de model e effort usa as mensagens vigentes estendidas', () => {
  const semModelo: RoteamentoArquivo = {
    padrao: { tool: 'opencode', effort: 'high' },
  };
  const semEsforco: RoteamentoArquivo = {
    padrao: { tool: 'opencode', model: 'glm-5.3' },
  };

  assert.equal(
    mensagemDeErro(() => servico.resolver(semModelo, {}, [1, 2], [1, 2])),
    MENSAGEM_MODELO
  );
  assert.equal(
    mensagemDeErro(() => servico.resolver(semEsforco, {}, [1], [1])),
    MENSAGEM_ESFORCO
  );
  assert.equal(
    mensagemDeErro(() => servico.validar(semModelo, [1, 2], { tool: 'opencode' })),
    MENSAGEM_MODELO
  );
  assert.equal(
    mensagemDeErro(() => servico.validar(semEsforco, [1], { tool: 'opencode' })),
    MENSAGEM_ESFORCO
  );

  servico.validar(semModelo, [1, 2], {
    tool: 'opencode',
    model: 'glm-5.3',
    effort: 'high',
  });
});

test('checagem 15: flag cobre campo ausente e declaracao parcial valida', () => {
  const declaracao: RoteamentoArquivo = {
    padrao: { tool: 'opencode' },
    grupos: [{ nome: 'a', tasks: '1', effort: 'low' }],
  };
  servico.validar(declaracao, [1, 2]);
  const plano = servico.resolver(declaracao, { model: 'glm-5.3', effort: 'high' }, [1, 2], [1, 2]);

  assert.deepEqual(plano.porTask.get(1), {
    tool: 'opencode',
    model: 'glm-5.3',
    effort: 'high',
  });
  assert.deepEqual(plano.porTask.get(2), {
    tool: 'opencode',
    model: 'glm-5.3',
    effort: 'high',
  });
  assert.deepEqual(plano.sobreposicoes, ['model', 'effort']);
});

test('resolucao compoe campo a campo: task vence grupo, grupo vence padrao, flag vence arquivo', () => {
  const declaracao: RoteamentoArquivo = {
    padrao: {
      tool: 'opencode',
      model: 'padrao-model',
      effort: 'low',
    },
    grupos: [
      { nome: 'a', tasks: '1-2', tool: 'claudecode', model: 'grupo-model' },
    ],
    tasks: [{ numero: 1, effort: 'high' }],
  };

  servico.validar(declaracao, [1, 2, 3]);
  const plano = servico.resolver(declaracao, {}, [1, 2, 3], [1, 2, 3]);

  assert.deepEqual(plano.porTask.get(1), {
    tool: 'claudecode',
    model: 'grupo-model',
    effort: 'high',
  });
  assert.deepEqual(plano.porTask.get(2), {
    tool: 'claudecode',
    model: 'grupo-model',
    effort: 'low',
  });
  assert.deepEqual(plano.porTask.get(3), {
    tool: 'opencode',
    model: 'padrao-model',
    effort: 'low',
  });

  const comFlags = servico.resolver(
    declaracao,
    {
      tool: 'opencode',
      model: 'flag-model',
      effort: 'max',
      tasks: '2-3',
    },
    [2, 3],
    [1, 2, 3]
  );

  assert.deepEqual(comFlags.porTask.get(2), {
    tool: 'opencode',
    model: 'flag-model',
    effort: 'max',
  });
  assert.deepEqual(comFlags.porTask.get(3), {
    tool: 'opencode',
    model: 'flag-model',
    effort: 'max',
  });
  assert.deepEqual(comFlags.sobreposicoes, ['tool', 'model', 'effort', 'tasks']);
  assert.equal(comFlags.selecaoFinal, '2-3');
});

test('selecao final: flag --tasks vence padrao.tasks, que vence todas', () => {
  const comPadraoTasks: RoteamentoArquivo = {
    padrao: {
      tool: 'opencode',
      model: 'glm-5.3',
      effort: 'high',
      tasks: '1-3',
    },
  };
  servico.validar(comPadraoTasks, [1, 2, 3, 4]);

  const semFlag = servico.resolver(comPadraoTasks, {}, [1, 2, 3], [1, 2, 3, 4]);
  assert.equal(semFlag.selecaoFinal, '1-3');
  assert.deepEqual(semFlag.sobreposicoes, []);

  const comFlag = servico.resolver(comPadraoTasks, { tasks: ' 2-4 ' }, [2, 3, 4], [1, 2, 3, 4]);
  assert.equal(comFlag.selecaoFinal, '2-4');
  assert.deepEqual(comFlag.sobreposicoes, ['tasks']);
  assert.deepEqual([...comFlag.porTask.keys()], [2, 3, 4]);
});

test('ferramenta com caixa diferente e normalizada como na flag --tool', () => {
  const declaracao = {
    padrao: {
      tool: 'OpenCode',
      model: 'glm-5.3',
      effort: 'high',
    },
    grupos: [
      {
        nome: 'a',
        tasks: '1',
        tool: 'ClaudeCode',
        model: 'claude-sonnet-4-5',
        effort: 'medium',
      },
    ],
  } as unknown as RoteamentoArquivo;

  servico.validar(declaracao, [1, 2]);
  const plano = servico.resolver(declaracao, {}, [1, 2], [1, 2]);

  assert.equal(plano.padrao.tool, 'opencode');
  assert.equal(plano.grupos[0].tool, 'claudecode');
  assert.equal(plano.porTask.get(1)?.tool, 'claudecode');
  assert.equal(plano.porTask.get(2)?.tool, 'opencode');
});

test('arrays vazios equivalem a ausencia dos niveis', async () => {
  const dir = await criarDiretorio();
  await fs.writeFile(
    path.join(dir, 'roteamento-tasks.json'),
    JSON.stringify({
      padrao: { tool: 'opencode', model: 'glm-5.3', effort: 'high' },
      grupos: [],
      tasks: [],
    })
  );

  assert.equal(await servico.existe(dir), true);
  const declaracao = await servico.ler(dir);
  servico.validar(declaracao, [1, 2]);
  const plano = servico.resolver(declaracao, {}, [1, 2], [1, 2]);

  assert.deepEqual(plano.grupos, []);
  assert.deepEqual(plano.tasksIndividuais, []);
  assert.deepEqual(plano.porTask.get(1), {
    tool: 'opencode',
    model: 'glm-5.3',
    effort: 'high',
  });
});

test('ferramentas distintas seguem a ordem de primeira ocorrencia no lote', () => {
  const declaracao: RoteamentoArquivo = {
    padrao: { tool: 'opencode', model: 'm', effort: 'high' },
    grupos: [
      { nome: 'a', tasks: '1-2', tool: 'claudecode' },
      { nome: 'b', tasks: '3', tool: 'opencode' },
      { nome: 'c', tasks: '4', tool: 'claudecode' },
    ],
  };

  servico.validar(declaracao, [1, 2, 3, 4]);
  const plano = servico.resolver(declaracao, {}, [1, 2, 3, 4], [1, 2, 3, 4]);

  assert.deepEqual(plano.ferramentasDistintas, ['claudecode', 'opencode']);
});

test('resolver em declaracao vazia nao aplica roteamento', () => {
  const plano: PlanoResolvido = servico.resolver({}, {}, [], []);
  assert.equal(plano.arquivo, null);
  assert.equal(plano.porTask.size, 0);
  assert.deepEqual(plano.ferramentasDistintas, []);
  assert.equal(plano.selecaoFinal, 'todas');
  assert.deepEqual(plano.sobreposicoes, []);
});

test('resolver expande selecoes de grupos pelo contrato estrito de --tasks', () => {
  assert.throws(
    () =>
      servico.resolver(
        { grupos: [{ nome: 'a', tasks: '3-1' }] },
        {},
        [1, 2, 3],
        [1, 2, 3]
      ),
    /intervalo invertido/
  );
  assert.throws(
    () =>
      servico.resolver(
        { grupos: [{ nome: 'a', tasks: '1-999999999' }] },
        {},
        [1, 2, 3],
        [1, 2, 3]
      ),
    /trecho invalido/
  );
  assert.throws(
    () =>
      servico.resolver(
        { grupos: [{ nome: 'a', tasks: '1' }] },
        {},
        [1],
        [2]
      ),
    /task 1 nao existe nesta feature/
  );

  const plano = servico.resolver(
    {
      padrao: { tool: 'opencode', model: 'm', effort: 'high' },
      grupos: [{ nome: 'a', tasks: '1-2' }],
    },
    {},
    [1, 2],
    [1, 2]
  );
  assert.deepEqual([...plano.porTask.keys()], [1, 2]);
});
