import fs from 'fs-extra';
import type { RegistroTelemetria } from '../../types/telemetria.js';
import type { Armazenamento } from './armazenamento.js';
import { assinatura } from './comum.js';
import { caminhoPermitido, revisao, skillsDistribuidas } from './identidade.js';
import { normalizarExecutor, marcosExecutor } from './executor-reader.js';

export async function observarExecutor(armazenamento: Armazenamento, raiz: string, relativa: string, arquivo: string) {
  const fonte = assinatura(await caminhoPermitido(arquivo));
  let posicao = (await fs.readFile(arquivo, 'utf8')).split('\n').length - 1;
  let inicio: Record<string, unknown> = {};
  let taskAtual: Record<string, unknown> = {};
  const skills = await skillsDistribuidas();
  const anteriores = new Map<string, string>();
  const ultimas = new Map<string, RegistroTelemetria>();
  for (const registro of await armazenamento.ler()) {
    if (registro.feature === relativa && registro.etapa === 'execucao' && registro.task && registro.tipo === 'consumo' && !registro.simulado) {
      ultimas.set(registro.task, registro);
    }
  }
  for (const [task, registro] of ultimas) {
    if (registro.tentativa && (registro.desfecho === 'interrompida' || registro.desfecho === 'falha')) {
      anteriores.set(task, registro.tentativa);
    }
  }
  return async (dado: Record<string, unknown>) => {
    posicao++;
    if (dado.event === 'run_start') {
      inicio = { ...dado, posicao };
      taskAtual = {};
    }
    if (dado.event === 'start' || dado.event === 'attempt_start') {
      taskAtual = dado;
    }
    const evento = normalizarExecutor(dado, fonte, posicao, inicio, taskAtual);
    if (evento) {
      evento.feature = relativa;
      if (evento.tipo === 'inicio') {
        evento.revisao = await revisao(raiz, relativa);
        evento.skills = skills;
        if (evento.task && evento.tentativa) {
          evento.anterior = anteriores.get(evento.task) ?? null;
          anteriores.set(evento.task, evento.tentativa);
        }
      }
      await armazenamento.gravar([evento, ...marcosExecutor(dado, evento)]);
    }
  };
}
