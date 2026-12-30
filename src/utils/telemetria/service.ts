import fs from 'fs-extra';
import { Armazenamento } from './armazenamento.js';
import path from 'node:path';
import { CONTADORES_CORE, type ContadoresCore, ETAPAS, type Etapa, type Harness, type RegistroTelemetria, type IdentidadeTelemetria } from '../../types/telemetria.js';
import { GlobalConfigService } from '../global-config-service.js';
import { assinatura, base, identificador } from './comum.js';
import { caminhoPermitido, featureRelativa, identidade, revisao } from './identidade.js';
import { lerFonte } from './importacao.js';
import { observarExecutor } from './observador.js';
import { gerarRelatorio, atribuir } from './relatorio.js';

function lerContadoresCore(entrada: string): ContadoresCore {
  try {
    const dados = JSON.parse(entrada);
    const chaves = Object.keys(dados);
    if (chaves.length && chaves.every(chave => CONTADORES_CORE.some(c => c === chave) &&
        Number.isSafeInteger(dados[chave]) && dados[chave] >= 0)) {
      return dados;
    }
  } catch {
    throw new Error('JSON inválido para os contadores CORE.');
  }
  throw new Error('Contadores CORE inválidos.');
}

export class TelemetriaService {
  private readonly armazenamento: Armazenamento;

  private constructor(public readonly identidade: IdentidadeTelemetria, public readonly diretorio: string) {
    this.armazenamento = new Armazenamento(diretorio);
  }

  public static async abrir(cwd = process.cwd(), logsBase = new GlobalConfigService().logsBaseDir): Promise<TelemetriaService> {
    const id = await identidade(cwd);
    return new TelemetriaService(id, path.join(logsBase, `${id.nome}-${id.projeto.slice(0, 16)}`, 'telemetria', id.copia));
  }

  public async ler(): Promise<RegistroTelemetria[]> {
    return this.armazenamento.ler();
  }

  private async gravar(registros: RegistroTelemetria[]): Promise<number> {
    return this.armazenamento.gravar(registros);
  }

  public async iniciar(feature: string, etapa: Etapa, opcoes: { anterior?: string; task?: string; modelo?: string; esforco?: string; ferramentaVersao?: string; simulado?: boolean; skill?: string } = {}): Promise<string> {
    if (!ETAPAS.includes(etapa)) {
      throw new Error('Etapa inválida: use prd, techspec, planejar-tasks, tasks, certificar-tasks ou execucao.');
    }
    const relativa = this.feature(feature);
    const evento = base('inicio', 'cli-local');
    evento.tentativa = evento.id;
    evento.feature = relativa;
    evento.etapa = etapa;
    evento.task = opcoes.task ? this.idValido(opcoes.task) : null;
    evento.modelo = opcoes.modelo ? this.idValido(opcoes.modelo) : null;
    evento.esforco = opcoes.esforco ? this.idValido(opcoes.esforco) : null;
    evento.ferramentaVersao = opcoes.ferramentaVersao ? this.idValido(opcoes.ferramentaVersao) : null;
    evento.simulado = opcoes.simulado === true;
    evento.revisao = await revisao(this.identidade.raiz, relativa);
    evento.skills = {};
    if (opcoes.skill) {
      const conteudo = await fs.readFile(await caminhoPermitido(opcoes.skill), 'utf8');
      const nome = { prd: 'gerar-prd', techspec: 'gerar-techspec', 'planejar-tasks': 'planejar-tasks', tasks: 'gerar-tasks', 'certificar-tasks': 'certificar-tasks', execucao: 'executar-task' }[etapa];
      evento.skills[nome] = { versao: conteudo.match(/\bversion:\s*([\d.]+)/)?.[1] ?? null, assinatura: assinatura(conteudo) };
    }
    evento.anterior = opcoes.anterior ?? null;
    if (opcoes.anterior) {
      const anterior = await this.armazenamento.inicio(opcoes.anterior);
      if (!anterior || anterior.feature !== relativa || anterior.etapa !== etapa || anterior.task !== evento.task) {
        throw new Error('Retomada deve apontar uma tentativa da mesma feature, etapa e task.');
      }
    }
    await this.gravar([evento]);
    return evento.id;
  }

  public feature(feature: string): string {
    const relativa = featureRelativa(this.identidade.raiz, feature);
    if (!/^[A-Za-z0-9._/-]+$/.test(relativa) || relativa.split('/').some((parte) => !identificador(parte))) {
      throw new Error('Feature deve usar nomes de diretórios em kebab-case, sem texto livre.');
    }
    return relativa;
  }

  private idValido(valor: unknown): string {
    const id = identificador(valor);
    if (!id) {
      throw new Error('Identificador inválido; use somente letras, números e separadores de identificadores.');
    }
    return id;
  }

  private async tentativa(id: string): Promise<RegistroTelemetria> {
    const inicio = await this.armazenamento.inicio(id);
    if (!inicio) {
      throw new Error('Tentativa não encontrada nesta cópia de trabalho.');
    }
    return inicio;
  }

  public async encerrar(id: string, desfecho: NonNullable<RegistroTelemetria['desfecho']>): Promise<void> {
    if (!['sucesso', 'falha', 'interrompida'].includes(desfecho)) {
      throw new Error('Desfecho inválido: use sucesso, falha ou interrompida.');
    }
    const inicio = await this.tentativa(id);
    const evento = { ...base('fim', 'cli-local'), tentativa: id, feature: inicio.feature, etapa: inicio.etapa,
      task: inicio.task, desfecho, revisao: await revisao(this.identidade.raiz, inicio.feature!) };
    await this.gravar([evento]);
  }

  public async vincular(id: string, harness: Harness, sessao: string, arquivo: string, inicio: number, fim: number): Promise<void> {
    const tentativa = await this.tentativa(id);
    if (!['codex', 'claude-code', 'opencode'].includes(harness) || !Number.isSafeInteger(inicio) || !Number.isSafeInteger(fim) || inicio < 1 || fim < inicio) {
      throw new Error('Vínculo inválido: informe harness e posições inteiras inclusivas a partir de 1.');
    }
    const referencia = assinatura(await caminhoPermitido(arquivo));
    const evento = { ...base('vinculo', 'cli-local'), tentativa: id, feature: tentativa.feature, etapa: tentativa.etapa,
      task: tentativa.task, harness, sessao: this.idValido(sessao), referencia, intervalo: { inicio, fim } };
    evento.id = assinatura(JSON.stringify([id, harness, sessao, referencia, inicio, fim]));
    evento.ts = null;
    await this.gravar([evento]);
  }

  public async importar(arquivo: string, harness?: Harness): Promise<{ importados: number; formato: string; avisos: string[] }> {
    const leitura = await lerFonte(arquivo, (feature) => this.feature(feature), harness);
    const importados = await this.gravar(leitura.registros);
    return { importados, formato: leitura.formato, avisos: leitura.avisos };
  }

  public async registrar(id: string, marco: string, opcoes: { core?: string; referencia?: string; secao?: string; volume?: number; entrega?: RegistroTelemetria['entrega'] } = {}): Promise<void> {
    const permitidos = ['consistencia-core', 'descoberta-inicio', 'descoberta-fim', 'consulta-arquivo', 'consulta-mcp', 'consulta-skill', 'consulta-web',
      'validacao-inicio', 'validacao-aprovada', 'validacao-falha', 'aprovacao-solicitada', 'aprovacao-concedida',
      'contexto-preparado', 'contexto-enviado', 'contexto-recuperado', 'certificacao-inicio', 'certificacao-aprovada', 'certificacao-falha', 'bloqueio-planejamento', 'bloqueio-elaboracao'];
    if ((marco === 'consistencia-core') !== (opcoes.core !== undefined) || !permitidos.includes(marco) || (opcoes.volume !== undefined && (!Number.isSafeInteger(opcoes.volume) || opcoes.volume < 0)) ||
      (opcoes.entrega && !['preparado', 'enviado', 'recuperado', 'leitura-local'].includes(opcoes.entrega))) {
      throw new Error('Marco, volume ou condição de entrega inválidos.');
    }
    const tentativa = await this.tentativa(id);
    const evento = { ...base('marco', 'cli-local'), tentativa: id, feature: tentativa.feature, etapa: tentativa.etapa,
      task: tentativa.task, marco, core: opcoes.core === undefined ? undefined : lerContadoresCore(opcoes.core),
      referencia: opcoes.referencia ? assinatura(opcoes.referencia) : null,
      secao: opcoes.secao ? this.idValido(opcoes.secao) : null, volume: opcoes.volume ?? null, entrega: opcoes.entrega,
      incluidoNaTentativa: marco.startsWith('certificacao-') };
    await this.gravar([evento]);
  }

  public async relatorio(feature?: string, assinaturaRevisao?: string) {
    return { identidade: { projeto: this.identidade.projeto, copia: this.identidade.copia },
      ...gerarRelatorio(await this.ler(), feature ? this.feature(feature) : undefined, assinaturaRevisao) };
  }

  public async excluir(feature?: string, tentativa?: string, fonte?: string, todos = false): Promise<number> {
    if (!feature && !tentativa && !fonte && !todos) {
      throw new Error('Selecione --feature, --tentativa, --fonte ou --todos para excluir somente registros desta telemetria.');
    }
    if (todos && (feature || tentativa || fonte)) {
      throw new Error('--todos não pode ser combinado com outros filtros.');
    }
    const relativa = feature ? this.feature(feature) : undefined;
    const referencia = fonte ? assinatura(await caminhoPermitido(fonte)) : undefined;
    return this.armazenamento.reescrever((registros) => {
      const atribuicoes = new Map(atribuir(registros).filter((p) => !p.pendencia).map((p) => [p.registro.id, p.registro]));
      return registros.flatMap((registro) => {
        const alvo = atribuicoes.get(registro.id) ?? registro;
        if ((relativa && alvo.feature !== relativa) || (tentativa && alvo.tentativa !== tentativa)) {
          return [registro];
        }
        if (!referencia) {
          return [];
        }
        const fontes = registro.fontes?.filter((f) => f.origem.split(':')[1] !== referencia);
        if (fontes?.length && fontes.length !== registro.fontes?.length) {
          const { origem, posicao } = fontes[0];
          const metricas = structuredClone(registro.metricas);
          for (const metrica of Object.values(metricas)) {
            if (metrica.origem === registro.origem) {
              metrica.origem = origem;
            }
          }
          return [{ ...registro, fontes, origem, posicao, metricas }];
        }
        return registro.origem.split(':')[1] === referencia || (registro.tipo === 'vinculo' && registro.referencia === referencia) ? [] : [registro];
      });
    });
  }

  public async observadorExecutor(arquivo: string, feature: string): Promise<(evento: Record<string, unknown>) => Promise<void>> {
    return observarExecutor(this.armazenamento, this.identidade.raiz, this.feature(feature), arquivo);
  }
}
