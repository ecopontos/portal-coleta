'use strict';
var BuscaResposta = (function () {
  var NOMES = {seletiva:'Coleta Seletiva', convencional:'Convencional', verdes:'Verdes', vidro:'Vidro', organicos:'Orgânicos'};
  var ORDEM = ['seletiva','convencional','verdes','vidro','organicos'];
  var DIAS = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];

  function escalaSemanal(dias) {
    return dias.length ? DIAS.map(function (_, i) { return dias.indexOf(i) >= 0; }) : null;
  }
  function enumerar(itens) {
    if (itens.length < 2) return itens.join('');
    return itens.slice(0, -1).join(', ') + ' e ' + itens[itens.length - 1];
  }
  function textoDias(dias) {
    return dias.length === 7 ? 'todos os dias' : enumerar(dias.map(function (i) { return DIAS[i]; }));
  }
  function textoHorario(faixas, horas) {
    var nomes = faixas.filter(function (f) { return f && f !== '—'; }).map(function (f) {
      return f.indexOf('(') >= 0 ? f : f.charAt(0).toUpperCase() + f.slice(1);
    });
    return [enumerar(nomes), enumerar(horas)].filter(Boolean).join(' · ');
  }
  function unir(lista, itens) {
    itens.forEach(function (item) { if (lista.indexOf(item) < 0) lista.push(item); });
  }

  function resposta(opts) {
    var resultado = {cartoes:[], outros:[]};
    var alvo = opts.porta || opts.ponto;
    if (!alvo || !alvo.trechos || !alvo.trechos.length) return resultado;
    var indice = opts.extra;
    var horarios = opts.dias || {};
    ORDEM.forEach(function (mod) {
      var rotas = [], fora = (alvo.excluidos || {})[mod] || {};
      var completa = true, classificado = true;
      alvo.trechos.forEach(function (id) {
        var trecho = indice.trechos[id];
        var classe = (trecho && trecho[mod]) || {};
        var ausentes = (indice.ausentes || {})[mod] || [];
        if (!trecho || ausentes.indexOf(id) >= 0) classificado = false;
        function incluir(r) { return !Object.prototype.hasOwnProperty.call(fora, r); }
        var integrais = (classe.integral || []).filter(incluir);
        if (!integrais.length) completa = false;
        unir(rotas, integrais.concat((classe.parcial || []).filter(incluir)));
      });
      if (mod === 'vidro' && alvo.vidro) {
        unir(rotas, alvo.vidro.filter(function (r) { return !fora[r]; }));
      }
      if (!rotas.length) {
        if (classificado) resultado.outros.push(mod);
        return;
      }
      var dias = [], horas = [], faixas = [], calendario = false, divergente = false;
      rotas.forEach(function (rota) {
        var item = ((horarios.roteiros || {})[mod] || {})[rota] || {};
        unir(dias, item.dias || []);
        unir(faixas, item.faixas || []);
        unir(horas, item.horas || []);
        divergente = divergente || !!item.divergente;
        calendario = calendario || !!(((horarios.calendario || {})[mod] || {})[rota] || []).length;
      });
      dias.sort();
      resultado.cartoes.push({modalidade:mod, nome:NOMES[mod],
        situacao:opts.porta ? (completa ? 'Passa na frente do seu lote' : 'Passa em parte da frente do seu lote') : 'No ponto marcado',
        escala:escalaSemanal(dias), diasTexto:textoDias(dias) || (calendario ? 'Datas divulgadas no calendário da PMF' : 'Dias não informados'),
        horario:textoHorario(faixas, horas), divergente:divergente,
        nota:'Previsto — dias e horários descritos nos roteiros da PMF' + (divergente ? ' · Horário pode variar' : '')});
    });
    return resultado;
  }
  return {NOMES:NOMES, DIAS_CURTOS:DIAS, escalaSemanal:escalaSemanal, textoDias:textoDias,
    textoHorario:textoHorario, resposta:resposta};
}());
if (typeof module !== 'undefined') module.exports = BuscaResposta;
