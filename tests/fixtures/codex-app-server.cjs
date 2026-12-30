const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');

const cenario = process.env.SPECIFICA_CODEX_CENARIO;
if (process.argv[2] === '--version') {
  console.log(cenario === 'versao' ? 'ilegível' : 'codex-cli 0.172.0');
  process.exit(0);
}

assert.deepEqual(process.argv.slice(2), ['app-server', '--listen', 'stdio://']);
const threadId = `thread-${process.pid}`;
const arquivo = path.join(process.env.SPECIFICA_CODEX_FEATURE, threadId + '.jsonl');
const turnId = `turn-${process.pid}`;
const linha = readline.createInterface({ input: process.stdin });
const enviar = (msg) => process.stdout.write(JSON.stringify(msg) + '\n');
const evento = (method, params) => enviar({ method, params: { threadId, turnId, ...params } });
let iniciado = false;

linha.on('line', (conteudo) => {
  const { id, method, params } = JSON.parse(conteudo);
  fs.appendFileSync(process.env.SPECIFICA_CODEX_TRACE, JSON.stringify({ pid: process.pid, method, params }) + '\n');
  const responder = (result) => enviar({ id, result });
  const erro = () => enviar({ id, error: { code: -32602, message: 'política administrada da fixture' } });
  switch (method) {
    case 'initialize':
      assert.equal(params.clientInfo.name, 'specifica-br');
      responder({ userAgent: 'fixture' });
      break;
    case 'initialized':
      iniciado = true;
      break;
    case 'account/read':
      assert.ok(iniciado);
      assert.equal(params.refreshToken, false);
      responder({ account: cenario === 'credencial' ? null : { type: 'apiKey' }, requiresOpenaiAuth: true });
      break;
    case 'thread/start': {
      assert.ok(iniciado);
      assert.equal(params.cwd, process.cwd());
      assert.equal(params.approvalPolicy, 'never');
      if (cenario === 'politica') {
        erro();
        break;
      }
      const model = cenario === 'sem-modelo' && !params.ephemeral ? undefined
        : cenario === 'divergencia' ? 'modelo-resolvido' : params.model;
      responder({
        thread: { id: threadId, path: arquivo }, model, approvalPolicy: 'never',
        sandbox: { type: cenario === 'sandbox-alterada' ? 'readOnly'
          : params.sandbox === 'danger-full-access' ? 'dangerFullAccess' : 'workspaceWrite' },
      });
      break;
    }
    case 'turn/start': {
      assert.equal(params.threadId, threadId);
      if (cenario === 'contexto') {
        const arquivo = path.join(process.env.SPECIFICA_CODEX_FEATURE, 'contexto-execucao.md');
        if (params.input[0].text.includes(`Arquivo único: \`${arquivo}\``)) {
          fs.writeFileSync(arquivo, '# Contexto de Execução\n\nConteúdo de teste.\n');
        }
      }
      if (cenario === 'rpc' || (cenario === 'continuar' && params.input[0].text.includes('task-1.md'))) {
        erro();
        break;
      }
      if (cenario === 'saida') {
        process.exit(9);
      }
      if (cenario === 'sinal') {
        process.kill(process.pid, 'SIGTERM');
        break;
      }
      if (cenario === 'truncado') {
        process.stdout.write('{"id":', () => process.exit(0));
        break;
      }
      process.stderr.write('diagnóstico controlado\n');
      evento('turn/completed', { turn: { id: 'turno-alheio', status: 'completed' } });
      evento('model/rerouted', { threadId: 'sessao-alheia', toModel: 'ignorado' });
      if (cenario === 'reroute') {
        evento('model/rerouted', { fromModel: 'modelo-x', toModel: 'modelo-y', reason: 'highRiskCyberActivity' });
      }
      responder({ turn: { id: turnId, status: 'inProgress' } });
      if (cenario === 'respostas') {
        const registro = (i, sessao = threadId, turno = turnId) => JSON.stringify({
          type: 'token_usage_record', payload: { thread_id: sessao, turn_id: turno, response_id: 'resp-' + i },
        });
        const linhas = Array.from({ length: 54 }, (_, i) => registro(i));
        linhas.push(registro(0), registro(54, 'outra'), registro(55, threadId, 'outro'));
        process.on('exit', () => fs.writeFileSync(arquivo, linhas.join('\n')));
      }
      if (cenario === 'paginado') {
        evento('turn/started', { turn: { id: 'segundo' } });
      }
      if (cenario === 'cancelar') {
        process.stderr.write('turno pronto para interrupção\n');
        break;
      }
      if (cenario === 'reroute') {
        evento('model/rerouted', { fromModel: 'modelo-y', toModel: 'modelo-z', reason: 'highRiskCyberActivity' });
      }
      const total = {
        inputTokens: 100, cachedInputTokens: 40, cacheWriteInputTokens: 5,
        outputTokens: 30, reasoningOutputTokens: 10, totalTokens: 130,
      };
      const inicial = { ...total, outputTokens: 20, totalTokens: 120 };
      evento('thread/tokenUsage/updated', { tokenUsage: { total: inicial, last: inicial } });
      evento('thread/tokenUsage/updated', { tokenUsage: { total, last: inicial } });
      if (cenario === 'local') {
        const arquivo = path.join(process.env.SPECIFICA_CODEX_FEATURE, 'task-1.md');
        const task = fs.readFileSync(arquivo, 'utf8');
        assert.match(params.input[0].text, /sem carregar skills externas/);
        if (task.includes('Resolução externa:')) {
          assert.match(task, /validar\(0\) retorna falso/);
          assert.match(task, /node --test deve rejeitar zero/);
          const diretorio = path.dirname(arquivo);
          fs.writeFileSync(path.join(diretorio, 'validar.cjs'), 'module.exports = valor => valor >= 1;');
          fs.writeFileSync(path.join(diretorio, 'validar.test.cjs'), [
            "const validar = require('./validar.cjs');",
            "const assert = require('node:assert/strict');",
            "assert.equal(validar(0), false);",
            "assert.equal(validar(1), true);",
          ].join('\n'));
          const teste = require('node:child_process').spawnSync(process.execPath, ['--test', 'validar.test.cjs'], {
            cwd: diretorio, env: { ...process.env, NODE_TEST_CONTEXT: undefined }, encoding: 'utf8',
          });
          assert.equal(teste.status, 0, teste.stdout + teste.stderr);
        }
        fs.writeFileSync(arquivo, task.replace('| TODO |', '| DONE |'));
      }
      evento('turn/completed', { turn: { id: turnId, status: 'completed' } });
      if (cenario === 'timeout') {
        setInterval(() => {}, 1000);
      }
      break;
    }
    case 'thread/turns/list':
      assert.equal(params.itemsView, 'notLoaded');
      assert.equal(params.threadId, threadId);
      if (cenario === 'historico-ausente') {
        erro();
      } else if (cenario === 'paginado' && !params.cursor) {
        responder({ data: [{ id: 'alheio' }, { id: turnId }], nextCursor: 'mais' });
      } else {
        responder({ data: [{ id: turnId }, { id: 'segundo' }], nextCursor: null });
      }
      break;
    case 'thread/name/set':
      assert.equal(params.threadId, threadId);
      if (cenario === 'nome-ausente') {
        enviar({ id, error: { code: -32601, message: 'Método indisponível' } });
      } else if (cenario === 'nome-desconectado') {
        process.exit(1);
      } else if (cenario === 'nome-invalido') {
        responder(null);
      } else if (cenario !== 'nome-timeout') {
        responder({});
      }
      break;
    case 'turn/interrupt':
      assert.deepEqual(params, { threadId, turnId });
      responder({});
      break;
    default:
      assert.fail(`Método inesperado: ${method}`);
  }
});
