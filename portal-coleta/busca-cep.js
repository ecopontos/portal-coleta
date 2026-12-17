'use strict';
// Ciclo 10: CEP (com ou sem número) leva à rua do índice. A tabela vem de busca-modalidades.json (chave ceps).
(function (raiz) {
  const DOMINANTE = 0.9;
  // O número precisa de vírgula ou espaço antes: '880360021' não vira CEP + número 1.
  const RX = /^(?:CEP\s*:?\s*)?(8[89]\d{3})[\s.-]?(\d{3})(?:(?:\s*,\s*|\s+)(?:N\.?[º°]?\s*|NUMERO\s*)?(\d{1,5}))?$/;

  function separarCep(texto) {
    const m = String(texto || '').trim().toUpperCase().match(RX);
    return m ? {cep: m[1] + m[2], numero: m[3] ? Number(m[3]) : null} : null;
  }
  function formatarCep(cep) {
    return cep.slice(0, 5) + '-' + cep.slice(5);
  }
  function resolverCep(indice, texto) {
    const s = separarCep(texto);
    if (!s) return null;
    const entradas = (indice && indice.ceps && indice.ceps[s.cep]) || [];
    const total = entradas.reduce((soma, e) => soma + e[2], 0);
    const opcoes = entradas.map(e => ({rua: e[0], local: e[1], fracao: total ? e[2] / total : 0}));
    const selecionada = opcoes.length && opcoes[0].fracao >= DOMINANTE ? opcoes[0] : null;
    return {cep: s.cep, numero: s.numero, opcoes, selecionada};
  }
  const api = {DOMINANTE, separarCep, formatarCep, resolverCep};
  if (typeof module !== 'undefined') module.exports = api;
  else raiz.BuscaCep = api;
})(this);
