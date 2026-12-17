'use strict';
// Ruas homônimas (ciclo 6): uma rua do índice pode ter "locais" (o mesmo nome em bairros diferentes).
(function (raiz) {
  const PREP = new Set(['DA', 'DE', 'DO', 'DAS', 'DOS', 'E']);
  function palavras(texto) {
    return String(texto).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
      .replace(/\(.*?\)/g, ' ').replace(/[^A-Z0-9]+/g, ' ').trim().split(' ')
      .filter(p => p && !PREP.has(p));
  }
  function locaisDaRua(indice, rua) {
    const l = indice && indice.ruas && indice.ruas[rua] && indice.ruas[rua].locais;
    return Array.isArray(l) && l.length > 1 ? l : null;
  }
  // Acha no texto o começo do nome de um bairro (1ª palavra com 4+ letras), com algo antes dele.
  function separarBairro(texto, bairros) {
    const toks = String(texto).split(/[\s,]+/).filter(Boolean);
    const norm = toks.map(t => palavras(t)[0] || '');
    let melhor = null;
    for (const b of bairros) {
      const bp = palavras(b);
      if (!bp.length || bp[0].length < 4) continue;
      for (let i = 1; i < toks.length; i++) {
        if (norm[i] !== bp[0]) continue;
        let j = i + 1, k = 1;
        while (j < toks.length && k < bp.length) {
          if (norm[j] === '') { j++; continue; }
          if (norm[j] !== bp[k]) break;
          j++; k++;
        }
        if (!melhor || k > melhor.k) melhor = {i, j, k, bairro: bp.slice(0, k)};
      }
    }
    if (!melhor) return null;
    return {texto: toks.slice(0, melhor.i).concat(toks.slice(melhor.j)).join(' '), bairro: melhor.bairro};
  }
  function escolherLocal(locais, bairro) {
    const achados = [];
    locais.forEach((l, i) => {
      const p = palavras(l.bairro);
      if (bairro.every((w, k) => p[k] === w)) achados.push(i);
    });
    return achados.length === 1 ? achados[0] : null;
  }
  function noLocal(ids, local) {
    return !ids.length || ids.some(t => local.trechos.includes(t));
  }
  const api = {palavras, locaisDaRua, separarBairro, escolherLocal, noLocal};
  if (typeof module !== 'undefined') module.exports = api;
  else raiz.BuscaLocais = api;
})(this);
