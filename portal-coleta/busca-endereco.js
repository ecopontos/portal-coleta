'use strict';

// Mantém a chave original para consultar os índices de coleta e o mapa.
// Ciclo 7: títulos abreviados, nome sem o tipo, repescagens (sem tipo, tolerante) e desempate pela porta.
function criarBuscaEndereco(ruas, todasRuas = [], opcoes = {}) {
  const {TIPOS_ABREV, ABREVIACOES, FRASES, TIPOS_VIA} = criarBuscaEndereco;
  const temPorta = typeof opcoes.temPorta === 'function' ? opcoes.temPorta : null;
  const ordenar = new Intl.Collator('pt-BR');
  const de = (mapa, p) => Object.prototype.hasOwnProperty.call(mapa, p) ? mapa[p] : p;

  function normalizar(texto) {
    return texto.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toUpperCase().replace(/\s+/g, ' ');
  }

  // Chave literal: só o tipo no primeiro token vira nome completo (regra anterior ao ciclo 7).
  function chave(texto) {
    return texto.replace(/['’]/g, '').replace(/[^A-Z0-9]+/g, ' ').trim()
      .replace(/^[A-Z]+(?= )/, tipo => de(TIPOS_ABREV, tipo));
  }

  // Chave expandida: frases e títulos abreviados por extenso, em todos os tokens.
  function expandir(literal) {
    let t = ' ' + literal + ' ';
    for (const [frase, cheia] of Object.entries(FRASES)) t = t.split(' ' + frase + ' ').join(' ' + cheia + ' ');
    return t.trim().split(' ').map(p => de(ABREVIACOES, p)).join(' ');
  }

  function semPreposicoes(nome) {
    return nome.replace(/\b(?:DA|DE|DO|DAS|DOS) /g, '');
  }

  function comTipo(nome) {
    const i = nome.indexOf(' ');
    return i > 0 && TIPOS_VIA.has(nome.slice(0, i));
  }

  function semTipo(nome) {
    return comTipo(nome) ? nome.slice(nome.indexOf(' ') + 1) : nome;
  }

  function tokens(nome) {
    return semPreposicoes(semTipo(nome)).split(' ').filter(Boolean);
  }

  const vinculadas = new Set(ruas);
  const nomes = new Set();
  const todos = Array.from(new Set([...vinculadas, ...todasRuas]), rua => {
    const original = normalizar(rua);
    const literal = chave(original);
    const nome = expandir(literal);
    return {rua, original, literal, nome, simples: semPreposicoes(nome), semTipo: semTipo(nome), tokens: tokens(nome)};
  });
  // Nome sem vínculo cuja forma expandida coincide com a de um nome vinculado é só outra grafia da mesma via.
  const simplesVinculados = new Set(todos.filter(i => vinculadas.has(i.rua)).map(i => i.simples));
  const indice = todos.filter(i => vinculadas.has(i.rua) || !simplesVinculados.has(i.simples));
  for (const item of indice) {
    nomes.add(item.literal);
    nomes.add(item.nome);
  }

  function conhecido(literal) {
    return nomes.has(literal) || nomes.has(expandir(literal));
  }

  function separarPorta(texto) {
    const comVirgula = texto.match(/^(.+?) *, *(?:(?:N\.?[º°]?|NUMERO) *)?(\d{1,5})$/);
    if (comVirgula) return comVirgula;
    const nome = chave(texto);
    if (conhecido(nome) || /^(?:RUA|AVENIDA|TRAVESSA|SERVIDAO|RODOVIA|SC|BR) \d+$/.test(nome)) return null;
    const final = texto.match(/^(.+) (\d{1,5})$/);
    // O N pode fazer parte do nome, como em Rua Jardim 200 N.
    if (final && conhecido(chave(final[1]))) return final;
    return texto.match(/^(.+) (?:N\.?[º°]?|NUMERO) *(\d{1,5})$/) || final;
  }

  function prioridadeExata(item, q) {
    if (item.original === q.texto) return 0;
    if (item.literal === q.literal) return 1;
    if (item.nome === q.termo) return 1.2;
    if (!q.comTipo && item.semTipo === q.termo) return 1.5;
    if (item.simples === q.termo) return 2;
    if (item.nome.startsWith(q.termo)) return 3;
    if (item.nome.includes(q.termo)) return 4;
    if (item.simples.includes(q.termo)) return 5;
    return null;
  }

  function prioridadeSemTipo(item, q) {
    const t = semTipo(q.termo);
    if (item.semTipo === t) return 1;
    if (item.semTipo.startsWith(t)) return 3;
    if (item.semTipo.includes(t)) return 4;
    if (semPreposicoes(item.semTipo).includes(semPreposicoes(t))) return 5;
    return null;
  }

  function umaEdicao(a, b) {
    if (a === b) return true;
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  }

  function tipoDe(nome) {
    return comTipo(nome) ? nome.slice(0, nome.indexOf(' ')) : null;
  }

  // Ciclo 8: tipo diferente do digitado (+0,5) e palavras do nome que sobraram (+0,1 cada, até 0,4).
  // Somados ficam abaixo de uma letra errada (1): só reordenam nomes com o mesmo número de erros.
  const CUSTO_TIPO = 0.5;
  const CUSTO_SOBRA = 0.1;
  const MAX_SOBRAS = 4;

  // Cada palavra da consulta casa com uma palavra distinta do nome, em qualquer ordem.
  function custoTolerante(item, q) {
    const livres = item.tokens.slice();
    let custo = 0;
    for (let i = 0; i < q.tokens.length; i++) {
      const p = q.tokens[i];
      const ultimo = i === q.tokens.length - 1;
      let melhor = -1;
      let melhorCusto = 2;
      livres.forEach((n, j) => {
        let c = 2;
        if (n === p) c = 0;
        else if (ultimo && p.length >= 3 && n.startsWith(p)) c = 1.5;
        else if (p.length >= 4 && n.length >= 4 && umaEdicao(p, n)) c = 1;
        if (c < melhorCusto) { melhor = j; melhorCusto = c; }
      });
      if (melhor < 0) return null;
      livres.splice(melhor, 1);
      custo += melhorCusto;
    }
    const tipoConsulta = q.comTipo ? tipoDe(q.termo) : null;
    const tipo = tipoConsulta && tipoDe(item.nome) !== tipoConsulta ? CUSTO_TIPO : 0;
    return 10 + custo + tipo + CUSTO_SOBRA * Math.min(livres.length, MAX_SOBRAS);
  }

  function coletar(prioridade, q) {
    const achados = [];
    let semVinculo = Infinity;
    for (const item of indice) {
      const p = prioridade(item, q);
      if (p === null) continue;
      if (vinculadas.has(item.rua)) achados.push({rua: item.rua, prioridade: p});
      else semVinculo = Math.min(semVinculo, p);
    }
    achados.sort((a, b) => a.prioridade - b.prioridade || ordenar.compare(a.rua, b.rua));
    return {achados, semVinculo};
  }

  return function buscar(entrada) {
    const consulta = normalizar(entrada);
    const porta = separarPorta(consulta);
    const texto = porta ? porta[1] : consulta;
    const numero = porta ? Number(porta[2]) : null;
    const literal = chave(texto);
    const termo = expandir(literal);
    const q = {texto, literal, termo, comTipo: comTipo(termo), tokens: tokens(termo)};

    let etapa = 'exata';
    let achados = [];
    let prioridadeSemVinculo = Infinity;
    if (termo) ({achados, semVinculo: prioridadeSemVinculo} = coletar(prioridadeExata, q));
    if (termo && !achados.length && prioridadeSemVinculo === Infinity && q.comTipo) {
      etapa = 'sem_tipo';
      ({achados} = coletar(prioridadeSemTipo, q));
      // Pedaço de palavra (prioridade >= 3) não basta para escolher: tenta a busca tolerante antes.
      if (achados.length && achados[0].prioridade >= 3 && q.tokens.length) {
        const tolerantes = coletar(custoTolerante, q).achados;
        if (tolerantes.length) {
          etapa = 'tolerante';
          achados = tolerantes;
        }
      }
    }
    if (termo && !achados.length && prioridadeSemVinculo === Infinity && q.tokens.length) {
      etapa = 'tolerante';
      ({achados} = coletar(custoTolerante, q));
    }

    const primeira = achados[0];
    const semVinculo = primeira
      ? prioridadeSemVinculo <= 1.5 && prioridadeSemVinculo <= primeira.prioridade
      : prioridadeSemVinculo < Infinity;
    let selecionada = null;
    const fraca = etapa === 'sem_tipo' && primeira && primeira.prioridade > 1.5;
    if (primeira && !semVinculo && !fraca) {
      const unica = etapa !== 'tolerante' && (achados.length === 1 ||
        (primeira.prioridade <= 1.5 && primeira.prioridade < achados[1].prioridade));
      if (unica) selecionada = primeira.rua;
      else if (numero !== null && temPorta) {
        const melhores = achados.filter(a => a.prioridade === primeira.prioridade);
        let comPorta = melhores.filter(a => temPorta(a.rua, numero, true));
        if (!comPorta.length) comPorta = melhores.filter(a => temPorta(a.rua, numero, false));
        if (comPorta.length === 1) selecionada = comPorta[0].rua;
      }
    }
    return {
      numero,
      selecionada,
      sugestoes: achados.slice(0, 20).map(item => item.rua),
      total: achados.length,
      semVinculo,
      etapa
    };
  };
}

criarBuscaEndereco.TIPOS_ABREV = Object.freeze({
  R: 'RUA', AV: 'AVENIDA', SERV: 'SERVIDAO', TRAV: 'TRAVESSA', TV: 'TRAVESSA',
  ROD: 'RODOVIA', AL: 'ALAMEDA', EST: 'ESTRADA', ESTR: 'ESTRADA'
});
criarBuscaEndereco.ABREVIACOES = Object.freeze({
  DEP: 'DEPUTADO', PROF: 'PROFESSOR', PROFA: 'PROFESSORA', DR: 'DOUTOR', GOV: 'GOVERNADOR',
  CEL: 'CORONEL', CONS: 'CONSELHEIRO', DES: 'DESEMBARGADOR', VER: 'VEREADOR', CAP: 'CAPITAO',
  TEN: 'TENENTE', MAJ: 'MAJOR', SGT: 'SARGENTO', JORN: 'JORNALISTA', PE: 'PADRE', ENG: 'ENGENHEIRO',
  PRES: 'PRESIDENTE', SEN: 'SENADOR', ALM: 'ALMIRANTE', BRIG: 'BRIGADEIRO', MAL: 'MARECHAL',
  STO: 'SANTO', STA: 'SANTA'
});
criarBuscaEndereco.FRASES = Object.freeze({'N SRA': 'NOSSA SENHORA', 'NSA SRA': 'NOSSA SENHORA'});
criarBuscaEndereco.TIPOS_VIA = new Set([
  'RUA', 'AVENIDA', 'SERVIDAO', 'TRAVESSA', 'RODOVIA', 'ALAMEDA', 'ESTRADA', 'PASSEIO', 'VIA', 'BECO',
  'PRACA', 'PASSAGEM', 'CAMINHO', 'VILA', 'LARGO', 'MARGINAL', 'PONTE', 'LADEIRA'
]);

if (typeof module !== 'undefined') module.exports = criarBuscaEndereco;
