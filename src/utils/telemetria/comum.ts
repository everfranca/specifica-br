import { createHash, randomUUID } from 'node:crypto';
import { METRICAS, type Metricas, type RegistroTelemetria, type Harness } from '../../types/telemetria.js';

export function assinatura(valor: string | Buffer): string {
  return createHash('sha256').update(valor).digest('hex');
}

export function objeto(valor: unknown): Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor) ? valor as Record<string, unknown> : {};
}

export function numero(valor: unknown): number | null {
  return typeof valor === 'number' && Number.isFinite(valor) && valor >= 0 ? valor : null;
}

export function identificador(valor: unknown): string | null {
  if (typeof valor !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,255}$/.test(valor)) {
    return null;
  }
  const segredo = /(?:^|[/:._-])(?:sk[-_]|gh[pousr]_|github_pat_|glpat-|xox[baprs]-|npm_|AKIA|ASIA|AIza|bearer[._:-]|(?:password|senha|secret|api[-_]?key|token)[:_/-]|eyJ[\w-]+\.)/i;
  return segredo.test(valor) || /:\/\/|:[^/]+@/.test(valor) ? null : valor;
}

export function metricas(origem: string, valores: Partial<Record<keyof Metricas, unknown>> = {}): Metricas {
  return Object.fromEntries(METRICAS.map((nome) => {
    const valor = numero(valores[nome]);
    return [nome, { valor, origem, condicao: valor === null ? 'indisponivel' : 'observada' }];
  })) as Metricas;
}

export function base(tipo: RegistroTelemetria['tipo'], origem: string): RegistroTelemetria {
  return { versao: 1, id: randomUUID(), tipo, origem, ts: new Date().toISOString(), tentativa: null,
    feature: null, etapa: null, task: null, sessao: null, harness: null, registro: null,
    posicao: null, metricas: metricas(origem) };
}

export function consumo(harness: Harness, fonte: string, sessao: string, registro: string, posicao: number): RegistroTelemetria {
  const origem = `${harness}:${fonte}:${sessao}:${registro}`;
  return { ...base('consumo', origem), id: assinatura(origem), harness, sessao, registro, posicao, ts: null };
}

export function horario(valor: unknown): string | null {
  if (typeof valor !== 'string' && typeof valor !== 'number') {
    return null;
  }
  const data = new Date(valor);
  return Number.isFinite(data.getTime()) ? data.toISOString() : null;
}

export function linhasJson(conteudo: string): { linhas: Array<{ dado: Record<string, unknown>; posicao: number }>; invalidas: number } {
  const linhas: Array<{ dado: Record<string, unknown>; posicao: number }> = [];
  let invalidas = 0;
  conteudo.split(/\r?\n/).forEach((linha, indice) => {
    if (!linha.trim()) {
      return;
    }
    try {
      const dado = objeto(JSON.parse(linha));
      if (Object.keys(dado).length === 0) {
        invalidas++;
      } else {
        linhas.push({ dado, posicao: indice + 1 });
      }
    } catch {
      invalidas++;
    }
  });
  return { linhas, invalidas };
}
