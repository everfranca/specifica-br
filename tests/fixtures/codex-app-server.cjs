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
        thread: { id: threadId }, model, approvalPolicy: 'never',
        sandbox: { type: cenario === 'sandbox-alterada' ? 'readOnly'
          : params.sandbox === 'danger-full-access' ? 'dangerFullAccess' : 'workspaceWrite' },
      });
      break;
    }
    case 'skills/list': {
      assert.deepEqual(params.cwds, [process.cwd()]);
      const skills = cenario === 'skill-ausente' ? [] : [
        { name: 'guia', path: path.join(process.cwd(), '.agents/skills/guia/SKILL.md'), scope: 'repo', enabled: true },
      ];
      if (cenario.startsWith('dependencia-')) {
        const global = path.join(process.env.HOME, '.agents/skills');
        skills.splice(0, skills.length, {
          name: 'typescript-best-practices', path: path.join(global, 'typescript-best-practices/SKILL.md'),
          scope: 'user', enabled: true,
        });
        if (['dependencia-presente', 'dependencia-nome-oficial'].includes(cenario)) {
          const name = cenario === 'dependencia-nome-oficial' ? 'principle-type-system-discipline' : 'type-system-discipline';
          skills.push({ name, path: path.join(global, name, 'SKILL.md'),
            scope: 'user', enabled: true });
        }
      }
      responder({ data: [{ cwd: process.cwd(), skills }] });
      break;
    }
    case 'mcpServerStatus/list': {
      const context7 = cenario.startsWith('dependencia-');
      const servidor = context7 ? 'context7' : 'docs';
      assert.equal(params.threadId, threadId);
      assert.equal(params.serverName, servidor);
      const tools = context7 ? { 'query-docs': {}, 'resolve-library-id': {} } : { consultar: {}, listar: {} };
      responder({ data: [{
        name: servidor, authStatus: 'unsupported', runtimeStatus: 'connected',
        tools: ['mcp-ausente', 'dependencia-sem-mcp'].includes(cenario) ? {} : tools,
      }] });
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
      if (['requisitos', 'mcp-sem-uso', 'skill-sem-evidencia', 'mcp-so-sondagem', 'mcp-falhou', 'mcp-erro-no-resultado'].includes(cenario)) {
        const arquivo = path.join(process.env.SPECIFICA_CODEX_FEATURE, 'task-1.md');
        const task = fs.readFileSync(arquivo, 'utf8').replace('| TODO |', '| DONE |');
        const evidencia = [
          ...(cenario === 'skill-sem-evidencia' ? [] : ['| guia | SKILL | PROJETO | CARREGADO E UTILIZADO | Passo 1 | |']),
          '| docs | MCP | GLOBAL | CARREGADO E UTILIZADO | Passo 1 | |',
        ].join('\n');
        if (!task.includes('## 8.')) {
          fs.writeFileSync(arquivo, task.replace('## 9.', '## 8. Evidências\n### Evidência de Skills e MCPs\n'+ evidencia +'\n\n## 9.'));
        }
        if (cenario !== 'mcp-so-sondagem') {
          evento('item/completed', { item: {
            type: 'mcpToolCall', server: 'docs', tool: cenario === 'mcp-sem-uso' ? 'listar' : 'consultar',
            status: cenario === 'mcp-falhou' ? 'failed' : 'completed',
            error: cenario === 'mcp-falhou' ? { message: 'Falha da fixture' } : null,
            result: cenario === 'mcp-erro-no-resultado' ? { isError: true } : null,
          } });
        }
      }
      if (cenario.startsWith('dependencia-')) {
        const arquivo = path.join(process.env.SPECIFICA_CODEX_FEATURE, 'task-1.md');
        const concluida = ['dependencia-presente', 'dependencia-nome-oficial'].includes(cenario);
        const task = fs.readFileSync(arquivo, 'utf8').replace('| TODO |', concluida ? '| DONE |' : '| TODO |');
        const situacao = cenario === 'dependencia-bloqueada' ? 'INDISPONIVEL' : 'CARREGADO E NAO UTILIZADO';
        const evidencia = concluida ? 'CARREGADO E UTILIZADO | Passo 1 | Disciplina de tipos aplicada'
          : situacao + ' | Passo 1 pendente | A aplicação depende de `type-system-discipline`, ausente nos caminhos autorizados.';
        const secao = task.includes('## 8.') ? '' : '## 8. Evidências\n';
        fs.writeFileSync(arquivo, task.replace('## 9.', secao + '### Evidência de Skills e MCPs\n' +
          '| typescript-best-practices | SKILL | GLOBAL | ' + evidencia + ' |\n' +
          '| context7 | MCP | GLOBAL | CARREGADO E UTILIZADO | Passo 1 | Consulta concluída |\n\n## 9.'));
        for (const tool of ['resolve-library-id', 'query-docs']) {
          evento('item/completed', { item: { type: 'mcpToolCall', status: 'completed', server: 'context7', tool } });
        }
      }
      evento('turn/completed', { turn: { id: turnId, status: 'completed' } });
      if (cenario === 'timeout') {
        setInterval(() => {}, 1000);
      }
      break;
    }
    case 'turn/interrupt':
      assert.deepEqual(params, { threadId, turnId });
      responder({});
      break;
    default:
      assert.fail(`Método inesperado: ${method}`);
  }
});
