import fs from 'fs-extra';
import type { Harness, LeituraTelemetria } from '../../types/telemetria.js';
import { assinatura, base, identificador, linhasJson, objeto } from './comum.js';
import { caminhoPermitido } from './identidade.js';
import { lerCodex } from './codex-reader.js';
import { lerClaude } from './claude-reader.js';
import { lerOpenCode } from './opencode-reader.js';
import { lerExecutor } from './executor-reader.js';

export async function lerFonte(arquivo: string, normalizar: (feature: string) => string, harness?: Harness): Promise<LeituraTelemetria> {
  const real = await caminhoPermitido(arquivo);
  const fonte = assinatura(real);
  const conteudo = await fs.readFile(real, 'utf8');
  let formato = harness;
  if (!formato) {
    let json: Record<string, unknown> = {};
    try {
      json = objeto(JSON.parse(conteudo));
    } catch {
      json = linhasJson(conteudo).linhas[0]?.dado ?? {};
    }
    formato = Array.isArray(json.messages) || json.type === 'step_finish' ? 'opencode'
      : json.type === 'session_meta' || json.type === 'turn_context' || json.type === 'token_usage_record' ? 'codex'
      : typeof json.event === 'string' ? 'executor'
      : json.sessionId || json.session_id ? 'claude-code' : undefined;
  }
  let leitura: LeituraTelemetria;
  switch (formato) {
    case 'codex': leitura = lerCodex(conteudo, fonte); break;
    case 'claude-code': leitura = lerClaude(conteudo, fonte); break;
    case 'opencode': leitura = lerOpenCode(conteudo, fonte); break;
    case 'executor': leitura = lerExecutor(conteudo, fonte); break;
    default: throw new Error('Formato não reconhecido. Informe --harness codex, claude-code, opencode ou executor.');
  }
  if (!leitura.registros.length) {
    leitura.avisos.push('Nenhum consumo compatível encontrado; fonte sem cobertura.');
  }
  for (const registro of leitura.registros) {
    if (registro.feature) {
      registro.feature = normalizar(registro.feature);
    }
    if (registro.task) {
      registro.task = identificador(registro.task);
    }
  }
  const avisos = leitura.avisos.filter((mensagem) => !leitura.registros.some((r) => r.tipo === 'aviso' && r.marco === mensagem)).map((mensagem) => {
    const aviso = base('aviso', `importacao:${fonte}`);
    aviso.id = assinatura(`${fonte}:${mensagem}`);
    aviso.ts = null;
    const features = new Set(leitura.registros.map((r) => r.feature));
    aviso.feature = features.size === 1 ? leitura.registros[0].feature : null;
    aviso.marco = mensagem;
    return aviso;
  });
  return { ...leitura, registros: [...leitura.registros, ...avisos] };
}
