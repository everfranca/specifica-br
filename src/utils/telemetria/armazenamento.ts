import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { RegistroTelemetria } from '../../types/telemetria.js';
import { assinatura, base, linhasJson, metricas } from './comum.js';

function codigo(erro: unknown): string | undefined {
  return (erro as NodeJS.ErrnoException).code;
}

async function recuperar(trava: string): Promise<void> {
  const nomes = await fs.readdir(trava).catch((erro) => {
    if (codigo(erro) !== 'ENOENT') {
      throw erro;
    }
    return [];
  });
  const dono = nomes[0];
  if (dono) {
    const pid = Number(dono.split('-')[0]);
    if (!Number.isSafeInteger(pid) || pid <= 0) {
      return;
    }
    try {
      process.kill(pid, 0);
      return;
    } catch (erro) {
      if (codigo(erro) !== 'ESRCH') {
        return;
      }
    }
    await fs.rm(path.join(trava, dono), { force: true });
  }
  try {
    await fs.rmdir(trava);
  } catch (erro) {
    if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(codigo(erro) ?? '')) {
      throw erro;
    }
  }
}

export class Armazenamento {
  private readonly arquivo: string;
  private readonly indice = new Map<string, RegistroTelemetria>();
  private tamanho = 0;
  private identidade = '';
  private incompleto = false;
  private invalidas = false;

  constructor(private readonly diretorio: string) {
    this.arquivo = path.join(diretorio, 'eventos-v1.jsonl');
  }

  private async exclusivo<T>(acao: () => Promise<T>): Promise<T> {
    await fs.mkdir(this.diretorio, { recursive: true, mode: 0o700 });
    const trava = path.join(this.diretorio, '.trava');
    const dono = process.pid + '-' + randomUUID();
    const reserva = path.join(this.diretorio, '.' + dono);
    await fs.mkdir(reserva, { mode: 0o700 });
    try {
      await fs.writeFile(path.join(reserva, dono), '');
      for (let i = 0; i < 100; i++) {
        try {
          await fs.rename(reserva, trava);
        } catch (erro) {
          if (!['EEXIST', 'ENOTEMPTY', 'EPERM', 'EACCES'].includes(codigo(erro) ?? '')) {
            throw erro;
          }
          await recuperar(trava);
          await new Promise((resolve) => setTimeout(resolve, 50));
          continue;
        }
        try {
          await this.atualizar();
          return await acao();
        } finally {
          await fs.rename(trava, reserva);
        }
      }
      throw new Error('Telemetria em uso por outro processo.');
    } finally {
      await fs.rm(reserva, { recursive: true, force: true });
    }
  }

  private limpar(): void {
    this.indice.clear();
    this.tamanho = 0;
    this.incompleto = false;
    this.invalidas = false;
  }

  private async atualizar(): Promise<void> {
    const arquivo = await fs.open(this.arquivo, 'a+', 0o600);
    try {
      const stat = await arquivo.stat();
      const identidade = [stat.dev, stat.ino, stat.birthtimeMs].join('/');
      if (identidade !== this.identidade || stat.size < this.tamanho || this.incompleto) {
        this.limpar();
        this.identidade = identidade;
      }
      if (stat.size === this.tamanho) {
        return;
      }
      const buffer = Buffer.alloc(stat.size - this.tamanho);
      let lidos = 0;
      while (lidos < buffer.length) {
        const { bytesRead } = await arquivo.read(buffer, lidos, buffer.length - lidos, this.tamanho + lidos);
        if (!bytesRead) {
          throw new Error('O histórico mudou durante a leitura.');
        }
        lidos += bytesRead;
      }
      const leitura = linhasJson(buffer.toString('utf8'));
      this.invalidas ||= leitura.invalidas > 0;
      for (const { dado } of leitura.linhas) {
        if (dado.versao !== 1 || typeof dado.id !== 'string' || !dado.metricas) {
          this.invalidas = true;
          continue;
        }
        const registro = dado as unknown as RegistroTelemetria;
        registro.metricas.turnos ??= metricas(registro.origem).turnos;
        registro.metricas.interacoesModelo ??= metricas(registro.origem).interacoesModelo;
        if (registro.tipo === 'fim' && registro.tentativa) {
          registro.id = assinatura('fim:' + registro.tentativa);
        }
        if (registro.harness === 'executor' && registro.tipo === 'consumo' && registro.tentativa) {
          registro.id = assinatura('executor:attempt_end:' + registro.tentativa);
        }
        this.indice.set(registro.id, registro);
      }
      this.tamanho = stat.size;
      this.incompleto = buffer[buffer.length - 1] !== 10;
    } finally {
      await arquivo.close();
    }
  }

  public async inicio(id: string): Promise<RegistroTelemetria | undefined> {
    return this.exclusivo(async () => {
      const direto = this.indice.get(id);
      if (direto?.tipo === 'inicio') {
        return direto;
      }
      return [...this.indice.values()].find((r) => r.tipo === 'inicio' && r.tentativa === id);
    });
  }

  public async ler(): Promise<RegistroTelemetria[]> {
    return this.exclusivo(async () => {
      const registros = [...this.indice.values()];
      if (this.invalidas) {
        registros.push({ ...base('aviso', 'armazenamento-local'), marco: 'Armazenamento contém registros truncados ou incompatíveis; relatório parcial.' });
      }
      return registros;
    });
  }

  public async gravar(registros: RegistroTelemetria[]): Promise<number> {
    return this.exclusivo(async () => {
      const novos = new Map<string, RegistroTelemetria>();
      for (const registro of registros) {
        if (registro.tipo === 'fim' && registro.tentativa) {
          registro.id = assinatura('fim:' + registro.tentativa);
          if (this.indice.has(registro.id)) {
            throw new Error('Tentativa já encerrada.');
          }
        }
        const anterior = novos.get(registro.id) ?? this.indice.get(registro.id);
        const completo = { ...anterior, ...registro };
        if (anterior?.anterior && !registro.anterior) {
          completo.anterior = anterior.anterior;
        }
        if (registro.tipo === 'consumo' || registro.harness === 'executor' || registro.tipo === 'reconciliacao') {
          const fontes = [...(anterior?.fontes ?? (anterior ? [{ origem: anterior.origem, posicao: anterior.posicao }] : [])), ...(registro.fontes ?? []),
            { origem: registro.origem, posicao: registro.posicao }];
          completo.fontes = [...new Map(fontes.map((f) => [f.origem + ':' + f.posicao, f])).values()];
          if (anterior && anterior.origem !== registro.origem) {
            const todas = completo.fontes;
            Object.assign(completo, anterior);
            completo.fontes = todas;
          }
        }
        if (anterior) {
          for (const nome of ['turnos', 'interacoesModelo'] as const) {
            const observada = registro.metricas[nome].valor !== null ? registro.metricas[nome] : anterior.metricas[nome];
            if (completo.metricas[nome].valor === null && observada.valor !== null) {
              completo.metricas = { ...completo.metricas, [nome]: observada };
            }
          }
        }
        if (JSON.stringify(anterior) !== JSON.stringify(completo)) {
          novos.set(registro.id, completo);
        }
      }
      if (novos.size) {
        const texto = (this.incompleto ? '\n' : '') + [...novos.values()].map((r) => JSON.stringify(r)).join('\n') + '\n';
        await fs.appendFile(this.arquivo, texto);
        this.tamanho += Buffer.byteLength(texto);
        this.incompleto = false;
        for (const [id, registro] of novos) {
          this.indice.set(id, registro);
        }
      }
      return novos.size;
    });
  }

  public async reescrever(filtrar: (registros: RegistroTelemetria[]) => RegistroTelemetria[]): Promise<number> {
    return this.exclusivo(async () => {
      const registros = [...this.indice.values()];
      const restantes = filtrar(registros);
      const temporario = this.arquivo + '.tmp';
      await fs.writeFile(temporario, restantes.map((r) => JSON.stringify(r) + '\n').join(''), { mode: 0o600 });
      await fs.rename(temporario, this.arquivo);
      this.limpar();
      return registros.length - restantes.length;
    });
  }
}
