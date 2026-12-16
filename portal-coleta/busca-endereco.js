'use strict';

// Mantém a chave original para consultar os índices de coleta e o mapa.
function criarBuscaEndereco(ruas, todasRuas = []) {
  const tipos = new Map(Object.entries({
    R: 'RUA', AV: 'AVENIDA', SERV: 'SERVIDAO', TRAV: 'TRAVESSA',
    TV: 'TRAVESSA', ROD: 'RODOVIA', AL: 'ALAMEDA', EST: 'ESTRADA'
  }));
  const ordenar = new Intl.Collator('pt-BR');

  function normalizar(texto) {
    return texto.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toUpperCase().replace(/\s+/g, ' ');
  }

  function chave(texto) {
    return texto.replace(/['’]/g, '').replace(/[^A-Z0-9]+/g, ' ').trim()
      .replace(/^[A-Z]+(?= )/, tipo => tipos.get(tipo) || tipo);
  }

  function semPreposicoes(nome) {
    return nome.replace(/\b(?:DA|DE|DO|DAS|DOS) /g, '');
  }

  const vinculadas = new Set(ruas);
  const nomes = new Set();
  const indice = Array.from(new Set([...vinculadas, ...todasRuas]), rua => {
    const original = normalizar(rua);
    const nome = chave(original);
    nomes.add(nome);
    return {rua, original, nome, simples: semPreposicoes(nome)};
  });

  function separarPorta(texto) {
    const comVirgula = texto.match(/^(.+?) *, *(?:(?:N\.?[º°]?|NUMERO) *)?(\d{1,5})$/);
    if (comVirgula) return comVirgula;
    const nome = chave(texto);
    if (nomes.has(nome) || /^(?:RUA|AVENIDA|TRAVESSA|SERVIDAO|RODOVIA|SC|BR) \d+$/.test(nome)) return null;
    const final = texto.match(/^(.+) (\d{1,5})$/);
    // O N pode fazer parte do nome, como em Rua Jardim 200 N.
    if (final && nomes.has(chave(final[1]))) return final;
    return texto.match(/^(.+) (?:N\.?[º°]?|NUMERO) *(\d{1,5})$/) || final;
  }

  return function buscar(entrada) {
    const consulta = normalizar(entrada);
    const porta = separarPorta(consulta);
    const texto = porta ? porta[1] : consulta;
    const numero = porta ? Number(porta[2]) : null;

    const termo = chave(texto);
    const achados = [];
    let prioridadeSemVinculo = Infinity;
    if (termo) {
      for (const item of indice) {
        let prioridade;
        if (item.original === texto) prioridade = 0;
        else if (item.nome === termo) prioridade = 1;
        else if (item.simples === termo) prioridade = 2;
        else if (item.nome.startsWith(termo)) prioridade = 3;
        else if (item.nome.includes(termo)) prioridade = 4;
        else if (item.simples.includes(termo)) prioridade = 5;
        else continue;
        if (vinculadas.has(item.rua)) achados.push({rua: item.rua, prioridade});
        else prioridadeSemVinculo = Math.min(prioridadeSemVinculo, prioridade);
      }
    }
    achados.sort((a, b) => a.prioridade - b.prioridade || ordenar.compare(a.rua, b.rua));
    const primeira = achados[0];
    const semVinculo = primeira
      ? prioridadeSemVinculo <= 1 && prioridadeSemVinculo <= primeira.prioridade
      : prioridadeSemVinculo < Infinity;
    const unica = achados.length === 1 ||
      (achados.length > 1 && primeira.prioridade <= 1 && primeira.prioridade < achados[1].prioridade);
    return {
      numero,
      selecionada: unica && !semVinculo ? primeira.rua : null,
      sugestoes: achados.slice(0, 20).map(item => item.rua),
      total: achados.length,
      semVinculo
    };
  };
}

if (typeof module !== 'undefined') module.exports = criarBuscaEndereco;
