import type { RunResult } from '../../types/process-runner.js';

export class OpcaoTitulo {
  private desativada = false;

  constructor(private readonly opcao: '--name' | '--title') {}

  argumentos(titulo?: string): string[] {
    return titulo && !this.desativada ? [this.opcao, titulo] : [];
  }

  async executar(
    args: string[],
    rodar: (argumentos: string[]) => Promise<RunResult>,
    avisar?: (mensagem: string) => void,
    signal?: AbortSignal
  ): Promise<RunResult> {
    const resultado = await rodar(args);
    const indice = args.indexOf(this.opcao);
    const saida = resultado.stdout.trim();
    const usoOpenCode = this.opcao === '--title' && /^DESCRIPTION\b[^{}]*\bUSAGE\s+opencode run\b/.test(saida)
      && !/^\s*\{/m.test(saida);
    if (indice < 0 || resultado.exitCode <= 0 || (saida && !usoOpenCode) ||
        resultado.aborted || signal?.aborted || resultado.signal || resultado.timedOut || resultado.spawnFailed) {
      return resultado;
    }
    const recusa = /^(?:error:?\s*)?(?:unknown|unrecognized|unexpected) (?:option|argument|flag):?\s+['"\x60]?(--name|--title)['"\x60]?(?:\s|$)/i;
    if (recusa.exec(resultado.stderr.trim())?.[1] !== this.opcao) {
      return resultado;
    }
    this.desativada = true;
    avisar?.('Opção ' + this.opcao + ' indisponível. O lote seguirá sem títulos nesta ferramenta.');
    return rodar([...args.slice(0, indice), ...args.slice(indice + 2)]);
  }
}
