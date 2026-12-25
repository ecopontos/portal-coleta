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

  function dataLocal(d) {
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  // Exceção ao horário do roteiro: pedaço com dias próprios (ES2M* só na segunda) ou alta temporada, que vale entre
  // inicio e fim. Sem trechos, vale para o roteiro todo.
  function horarioNoTrecho(horarios, mod, rota, id, hoje) {
    var area = (horarios.areas || []).filter(function (a) {
      return a.modalidade === mod && a.roteiro === rota && (!a.trechos || a.trechos.indexOf(Number(id)) >= 0) &&
        (!a.inicio || (a.inicio <= hoje && hoje <= a.fim));
    })[0];
    return area || ((horarios.roteiros || {})[mod] || {})[rota] || {};
  }

  function resposta(opts) {
    var resultado = {cartoes:[], outros:[]};
    var alvo = opts.porta || opts.ponto;
    if (!alvo || !alvo.trechos || !alvo.trechos.length) return resultado;
    var indice = opts.extra;
    var horarios = opts.dias || {};
    var hoje = opts.hoje || dataLocal(new Date());
    var coletaTrecho = opts.coletaTrecho || {};
    var metade = opts.metade || {};
    ORDEM.forEach(function (mod) {
      var rotas = [], onde = {}, classificado = true;
      function passa(rota, id) {
        unir(rotas, [rota]);
        (onde[rota] = onde[rota] || []).push(id);
      }
      alvo.trechos.forEach(function (id) {
        var trecho = indice.trechos[id];
        var classe = (trecho && trecho[mod]) || {};
        var ausentes = (indice.ausentes || {})[mod] || [];
        if (!trecho || ausentes.indexOf(id) >= 0) classificado = false;
        (classe.integral || []).forEach(function (r) { passa(r, id); });
        var codigo = (trecho || {}).codigo;
        var gps = coletaTrecho[codigo] || {};
        var cob = metade[codigo] || {};
        (classe.parcial || []).forEach(function (r) { if (gps[r] || cob[r] >= 0.5) passa(r, id); });
      });
      if (mod === 'vidro' && alvo.vidro) unir(rotas, alvo.vidro);
      if (!rotas.length) {
        if (classificado) resultado.outros.push(mod);
        return;
      }
      var dias = [], horas = [], faixas = [], calendario = false, divergente = false, ampliada = '';
      rotas.forEach(function (rota) {
        (onde[rota] || [null]).forEach(function (id) {
          var item = horarioNoTrecho(horarios, mod, rota, id, hoje);
          unir(dias, item.dias || []);
          unir(faixas, item.faixas || []);
          unir(horas, item.horas || []);
          divergente = divergente || !!item.divergente;
          if (item.fim) ampliada = item.fim.slice(8) + '/' + item.fim.slice(5, 7);
        });
        calendario = calendario || !!(((horarios.calendario || {})[mod] || {})[rota] || []).length;
      });
      dias.sort();
      resultado.cartoes.push({modalidade:mod, nome:NOMES[mod],
        situacao:opts.porta ? 'Passa na frente do seu lote' : 'No ponto marcado',
        escala:escalaSemanal(dias), diasTexto:textoDias(dias) || (calendario ? 'Datas divulgadas no calendário da PMF' : 'Dias não informados'),
        horario:textoHorario(faixas, horas), divergente:divergente,
        nota:'Previsto — dias e horários descritos nos roteiros da PMF' + (divergente ? ' · Horário pode variar' : '') +
          (ampliada ? ' · Coleta ampliada na alta temporada, até ' + ampliada : '')});
    });
    return resultado;
  }
  return {NOMES:NOMES, DIAS_CURTOS:DIAS, escalaSemanal:escalaSemanal, textoDias:textoDias,
    textoHorario:textoHorario, resposta:resposta};
}());
if (typeof module !== 'undefined') module.exports = BuscaResposta;
