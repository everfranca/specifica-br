function secao(texto, titulo, fim = /^#{1,3} /m) {
  return (texto.split(titulo)[1] ?? '').split(fim)[0];
}

function arquivos(texto) {
  return new Set([...texto.matchAll(/^-\s+`([^`\n]+)`/gm)].map(item => item[1]));
}

function referencias(texto, secoes, erro) {
  const citadas = new Set();
  const fonte = /tech\s*spec(?:\.md)?/i;
  const lista = /(?:seç(?:ão|ões)|§+)\s*(\d+(?:\.\d+)*(?:(?:,\s*| e )\d+(?:\.\d+)*)*)/i;
  const padrao = new RegExp(fonte.source + '[`: (]*' + lista.source + '|' + lista.source + ' (?:da|do) `?' + fonte.source, 'gi');
  for (const trecho of texto.matchAll(padrao)) {
    for (const numero of (trecho[1] ?? trecho[2]).match(/\d+(?:\.\d+)*/g)) {
      if (!secoes.has(numero)) {
        citadas.add(numero);
      }
    }
  }
  for (const numero of citadas) {
    erro('seção ' + numero + ' inexistente na Tech Spec');
  }
}

function validarAlvos(plano, escrita, erro) {
  const alvos = new Set();
  const passos = plano.split(/^-\s+\[[ xX]\]\s+\*\*Passo /m).slice(1);
  if (!passos.length) {
    erro('§3 sem passos');
  }
  for (const passo of passos) {
    const lista = passo.match(/^\s*- \*Arquivos Alvo:\*\s*(.+)$/m)?.[1] ?? '';
    if (!/^`[^`\n]+`(?:,\s*`[^`\n]+`)*$/.test(lista.trim())) {
      erro('§3 sem lista válida de arquivos alvo no passo ' + passo.split('\n')[0]);
      continue;
    }
    for (const [, alvo] of lista.matchAll(/`([^`]+)`/g)) {
      alvos.add(alvo);
      if (!escrita.has(alvo)) {
        erro(alvo + ' sem permissão de escrita na §5.2');
      }
    }
  }
  for (const alvo of escrita) {
    if (!alvos.has(alvo)) {
      erro(alvo + ' autorizado na §5.2 sem passo na §3');
    }
  }
}

export function validarExecucao(techspec, ordem, documentos, aprovadas) {
  const previstas = aprovadas?.map(i => [i.produtora, i.consumidora, [i.contrato, i.papel, i.assinatura, i.precondicoes, i.garantia].filter(Boolean).join(' | ')].join(' | '));
  const erros = [];
  const secoes = new Set([...techspec.matchAll(/^#{1,6}\s+(\d+(?:\.\d+)*)\.?(?=\s|$)/gm)].map(item => item[1]));
  const entregas = new Set();
  const consumos = new Set();
  for (const [nome, texto] of documentos) {
    const erro = mensagem => erros.push(nome + ': ' + mensagem);
    const leitura = arquivos(secao(texto, /^### 5\.1 .+$/m));
    const escrita = arquivos(secao(texto, /^### 5\.2 .+$/m));
    validarAlvos(secao(texto, /^## 3\. .+$/m), escrita, erro);
    referencias(texto.split(/^## 8\. /m)[0], secoes, erro);

    const bloco = secao(secao(texto, /^## 4\. .+$/m, /^## /m), /^### Execução sem interação\s*$/m);
    if (/\b(?:pendente|a definir|a confirmar|TBD|TODO)\b/i.test(bloco)) {
      erro('§4 contém decisão pendente para execução sem interação');
    }
    const regras = bloco.match(/^- Regra local:.*$/gm) ?? [];
    const interfaces = bloco.match(/^- (?:Entrega para|Consome de).*$/gm) ?? [];
    if (Boolean(regras.length) === /^- Regras locais ausentes: \S.+$/m.test(bloco)) {
      erro('§4 exige regras locais ou ausência justificada');
    }
    if (Boolean(interfaces.length) === /^- Sem interfaces entre tasks: \S.+$/m.test(bloco)) {
      erro('§4 exige interfaces entre tasks ou ausência justificada');
    }
    for (const linha of regras) {
      const regra = linha.match(/^- Regra local: `([^`]+)` (.+) -> (?:`([^`]+)`|sem escrita)$/);
      if (!regra) {
        erro('regra local inválida em ' + linha);
        continue;
      }
      const [, fonte, obrigacao, alvo] = regra;
      if (!leitura.has(fonte)) {
        erro(fonte + ' ausente na §5.1');
      }
      if (alvo && !escrita.has(alvo)) {
        erro(obrigacao + ' exige ' + alvo + ' na §5.2');
      }
    }
    for (const linha of interfaces) {
      const vinculo = linha.match(/^- (Entrega para|Consome de) (task-\d+\.md): `([^`]+)` `([^`]+)`$/);
      if (!vinculo) {
        erro('interface inválida em ' + linha);
        continue;
      }
      const [, tipo, outra, arquivo, contrato] = vinculo;
      const entrega = tipo === 'Entrega para';
      const [origem, destino] = entrega ? [nome, outra] : [outra, nome];
      if (!ordem.includes(outra) || ordem.indexOf(origem) >= ordem.indexOf(destino)) {
        erro('dependência ausente ou fora de ordem entre ' + origem + ' e ' + destino);
      }
      if (!(entrega ? escrita : leitura).has(arquivo)) {
        erro(arquivo + ' ausente na ' + (entrega ? '§5.2' : '§5.1'));
      }
      if (entrega && previstas) {
        const chavePlano = [origem, destino, contrato].join(' | ');
        const indice = previstas.indexOf(chavePlano);
        if (indice < 0) {
          erro('interface fora do plano ' + chavePlano);
        } else {
          previstas.splice(indice, 1);
        }
      }
      const chave = [origem, destino, arquivo, contrato].join(' | ');
      (entrega ? entregas : consumos).add(chave);
    }
  }
  for (const chave of new Set([...entregas, ...consumos])) {
    if (!entregas.has(chave) || !consumos.has(chave)) {
      erros.push('Interface sem entrega e consumo idênticos: ' + chave);
    }
  }
  for (const ausente of previstas ?? []) {
    erros.push('Interface aprovada ausente ' + ausente);
  }
  return erros;
}