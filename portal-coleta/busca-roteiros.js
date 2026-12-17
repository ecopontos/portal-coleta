'use strict';
// Horário planejado (descrição dos polígonos) e busca por código de roteiro.
// Lê busca-roteiros.json: {versao:1, roteiros:{modalidade:{rotulo:{descricoes:[...]}}}}.
var NOMES_MODALIDADE = {convencional:'Convencional', seletiva:'Seletiva', organicos:'Orgânicos', verdes:'Verdes', vidro:'Vidro'};
function normalizarCodigo(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
}
function descricaoPlanejada(planos, modalidade, rota) {
  const ds = planos && planos.roteiros && planos.roteiros[modalidade] && planos.roteiros[modalidade][rota]
    ? planos.roteiros[modalidade][rota].descricoes : null;
  if (!Array.isArray(ds)) return null;
  const partes = [];
  ds.forEach(d => String(d).split(/<br\s*\/?>/i).map(p => p.trim()).filter(Boolean)
    .forEach(p => { if (!partes.includes(p)) partes.push(p); }));
  return partes.length ? partes.join(' · ') : null;
}
function buscarCodigo(planos, consulta) {
  const q = normalizarCodigo(consulta);
  if (q.length < 2 || !planos || !planos.roteiros) return [];
  const exatos = [], prefixos = [];
  Object.keys(planos.roteiros).forEach(modalidade => {
    Object.keys(planos.roteiros[modalidade] || {}).forEach(codigo => {
      const c = normalizarCodigo(codigo);
      if (c === q) exatos.push({modalidade, codigo});
      else if (q.length >= 3 && c.startsWith(q)) prefixos.push({modalidade, codigo});
    });
  });
  const ordem = (a, b) => a.codigo.localeCompare(b.codigo) || a.modalidade.localeCompare(b.modalidade);
  return exatos.sort(ordem).concat(prefixos.sort(ordem));
}
function ruasDoRoteiro(extra, seletiva, modalidade, codigo) {
  if (modalidade === 'seletiva') {
    const ruas = (seletiva && seletiva.ruas) || {};
    const doGps = Object.keys(ruas).filter(r => (ruas[r] || []).includes(codigo));
    if (!extra || !extra.trechos) return doGps.sort();
    const ids = new Set(Object.keys(extra.trechos).filter(id =>
      Object.values(extra.trechos[id].seletiva || {}).some(rs => rs.includes(codigo))).map(Number));
    const daArea = Object.keys(extra.ruas || {}).filter(r => (extra.ruas[r].trechos || []).some(t => ids.has(Number(t))));
    return Array.from(new Set(doGps.concat(daArea))).sort();
  }
  if (!['convencional', 'organicos', 'verdes'].includes(modalidade) || !extra || !extra.trechos) return [];
  const trechos = new Set(Object.keys(extra.trechos).filter(id =>
    Object.values(extra.trechos[id][modalidade] || {}).some(rs => rs.includes(codigo))).map(Number));
  return Object.keys(extra.ruas || {}).filter(r => (extra.ruas[r].trechos || []).some(t => trechos.has(Number(t)))).sort();
}
if (typeof module !== 'undefined') module.exports = {descricaoPlanejada, buscarCodigo, ruasDoRoteiro, NOMES_MODALIDADE};
