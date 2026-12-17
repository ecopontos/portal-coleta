'use strict';
// Porta mais próxima do mesmo lado (ciclo 7): o cadastro só tem os números dos lotes.
(function (raiz) {
  const LIMITE_PORTA = 50;
  const Locais = raiz.BuscaLocais || (typeof require !== 'undefined' ? require('./busca-locais.js') : null);

  function noLocal(parcelas, trechos) {
    return !trechos || parcelas.some(p => Locais.noLocal(p[2], {trechos}));
  }

  // Ciclo 11: porta cujas parcelas não têm trecho (frente em outra rua, lote sem eixo) não serve de vizinha.
  function temTrecho(parcelas) {
    return parcelas.some(p => p[2].length > 0);
  }

  function portaProxima(portas, numero, trechos) {
    if (!portas || numero === null || numero === undefined) return null;
    const exata = portas[String(numero)];
    if (exata && noLocal(exata, trechos)) return {numero, exato: true};
    let melhor = null;
    for (const chave of Object.keys(portas)) {
      const n = Number(chave);
      if (!Number.isInteger(n) || n === numero || n % 2 !== numero % 2) continue;
      const d = Math.abs(n - numero);
      if (d > LIMITE_PORTA || !temTrecho(portas[chave]) || !noLocal(portas[chave], trechos)) continue;
      if (!melhor || d < melhor.d || (d === melhor.d && n < melhor.n)) melhor = {n, d};
    }
    return melhor ? {numero: melhor.n, exato: false} : null;
  }

  const api = {LIMITE_PORTA, portaProxima};
  if (typeof module !== 'undefined') module.exports = api;
  else raiz.BuscaPortas = api;
})(this);
