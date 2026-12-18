'use strict';
(function () {
  var indice, seletiva, dias, buscar, bairros = [], atual, salvo = [], revisao = 0;
  var mapa, marcador, geometrias, blocos = {}, movimento = 0;
  var chave = 'portal-coleta:enderecos';
  function el(id) { return document.getElementById(id); }
  function status(texto) { el('status').textContent = texto; }
  function criar(tag, texto, pai) {
    var item = document.createElement(tag);
    item.textContent = texto;
    pai.appendChild(item);
    return item;
  }
  function botao(pai, nome, acao) {
    var b = criar('button', nome, pai);
    b.type = 'button';
    b.onclick = acao;
    return b;
  }
  function carregar(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw Error(url);
      return r.json();
    });
  }
  function bairro(a) {
    var locais = BuscaLocais.locaisDaRua(indice, a.rua);
    return locais && locais[a.local];
  }
  function endereco(a) {
    var local = bairro(a);
    return a.rua + (a.numero != null ? ', ' + a.numero : '') + (local ? ' · ' + local.bairro : '');
  }
  function coletaDoTrecho(itens) {
    var saida = {};
    (itens || []).forEach(function (it) {
      var ct = (it && it.coleta_trecho) || {};
      Object.keys(ct).forEach(function (cod) {
        var dest = saida[cod] = saida[cod] || {};
        Object.keys(ct[cod]).forEach(function (r) {
          var v = ct[cod][r];
          if (!dest[r] || v[0] > dest[r][0]) dest[r] = v;
        });
      });
    });
    return saida;
  }
  function metadeDoTrecho(itens) {
    var saida = {};
    (itens || []).forEach(function (it) {
      var mt = (it && it.metade) || {};
      Object.keys(mt).forEach(function (cod) {
        var dest = saida[cod] = saida[cod] || {};
        Object.keys(mt[cod]).forEach(function (r) {
          var v = mt[cod][r];
          if (!(dest[r] >= v)) dest[r] = v;
        });
      });
    });
    return saida;
  }
  function porta(a) {
    var info = indice.ruas[a.rua];
    if (!info || a.numero == null) return null;
    var local = bairro(a);
    var ref = BuscaPortas.portaProxima(info.portas, a.numero, local && local.trechos);
    if (!ref) return null;
    var detalhe = resolverConsulta({rua:a.rua, numero:ref.numero, trechos:local && local.trechos,
      parcela:a.pino && a.pino.parcela}, seletiva, indice);
    var i = detalhe.parcela;
    if (i == null) {
      var registros = info.portas[ref.numero];
      if (registros.length !== 1 || detalhe.estado === 'indeterminado' && detalhe.avisos.length) return null;
      i = 0;
    }
    var itens = (info.porParcela || {})[ref.numero] || [];
    return {numero:ref.numero, parcela:i, exata:ref.exato, trechos:info.portas[ref.numero][i][2],
      coletaTrecho:coletaDoTrecho(itens), metade:metadeDoTrecho(itens)};
  }
  function fechar() {
    revisao++;
    movimento++;
    atual = null;
    el('folha-endereco').hidden = true;
  }
  function abrir(a) {
    fechar();
    atual = a;
    el('sugestoes').textContent = '';
    el('resultado').textContent = '';
    el('folha-endereco-texto').textContent = endereco(a) + (a.pino ? ' · No ponto marcado' : '');
    el('campo-numero').value = a.numero == null ? '' : a.numero;
    el('campo-complemento').value = a.complemento || '';
    el('campo-nome').value = a.nome || '';
    el('folha-endereco').hidden = false;
    el('campo-numero').focus();
    mostrarNoMapa(a);
  }
  function sugerir() {
    fechar();
    el('sugestoes').textContent = '';
    el('resultado').textContent = '';
    if (!buscar) return;
    var texto = el('busca').value.trim();
    if (!texto) { status('Pronto'); return; }
    function opcao(rua, local, numero) {
      var a = {rua:rua, local:local, numero:numero};
      var li = criar('li', '', el('sugestoes'));
      var b = botao(li, endereco(a), function () { abrir(a); });
      b.setAttribute('role','option');
    }
    var cep = BuscaCep.resolverCep(indice, texto);
    if (cep) {
      cep.opcoes.forEach(function (o) { opcao(o.rua, o.local, cep.numero); });
    } else {
      var separado = BuscaLocais.separarBairro(texto, bairros);
      var res = buscar(separado ? separado.texto : texto);
      res.sugestoes.forEach(function (rua) {
        var locais = BuscaLocais.locaisDaRua(indice, rua);
        if (!locais) { opcao(rua, null, res.numero); return; }
        var unico = separado ? BuscaLocais.escolherLocal(locais, separado.bairro) : null;
        locais.forEach(function (_, i) { if (unico == null || unico === i) opcao(rua, i, res.numero); });
      });
    }
    status(el('sugestoes').children.length ? 'Escolha o endereço.' : 'Nenhum endereço encontrado.');
  }
  function cartoes(a, frente) {
    var ponto = a.pino || a.referencia;
    if (frente && !frente.exata) ponto = frente;
    var r = BuscaResposta.resposta({extra:indice, dias:dias, porta:frente && frente.exata ? frente : null,
      ponto:ponto, coletaTrecho:(frente && frente.coletaTrecho) || {},
      metade:(frente && frente.metade) || {}});
    var painel = el('resultado');
    painel.textContent = '';
    r.cartoes.forEach(function (c) {
      var artigo = criar('article','',painel);
      criar('h2',c.nome,artigo);
      criar('p',c.situacao,artigo);
      if (c.escala) {
        var escala = criar('div','',artigo);
        escala.className = 'escala';
        escala.setAttribute('aria-hidden','true');
        c.escala.forEach(function (ativo,i) {
          criar('span',BuscaResposta.DIAS_CURTOS[i],escala).className = ativo ? 'ativo' : '';
        });
      }
      criar('p',c.diasTexto,artigo);
      if (c.horario) criar('p','Horário: ' + c.horario,artigo);
      criar('p',c.nota,artigo);
    });
    if (r.outros.length) {
      var linha = criar('details','',painel);
      criar('summary','Não passa neste endereço: ' + r.outros.map(function (m) {
        return BuscaResposta.NOMES[m];
      }).join(', '),linha);
      criar('p','Conforme as áreas de coleta mapeadas pela Prefeitura.',linha);
    }
    if (!painel.childNodes.length) criar('p','Os dados disponíveis não confirmam a coleta aqui. Confira a posição no mapa.',painel);
  }
  function consultar(a) {
    var versao = ++revisao;
    var frente = porta(a);
    status(endereco(a) + (frente && !frente.exata ? ' · Referência no mapa: nº ' + frente.numero : ''));
    cartoes(a, frente);
    if (frente && window.mapaBusca && mapaBusca.areasDaFrente) {
      mapaBusca.areasDaFrente(a.rua, frente.numero, indice).then(function (areas) {
        if (versao !== revisao || !areas[frente.parcela]) return;
        frente.vidro = areas[frente.parcela].rotas;
        cartoes(a, frente);
      }).catch(function () { /* Mantém as áreas disponíveis no índice principal. */ });
    }
  }
  function atalhos() {
    el('atalhos').textContent = '';
    salvo.forEach(function (a) {
      botao(el('atalhos'),a.nome || endereco(a),function () {
        fechar();
        el('sugestoes').textContent = '';
        mostrarNoMapa(a);
        consultar(a);
      });
    });
  }
  function salvar() {
    if (!atual) return;
    var texto = el('campo-numero').value.trim();
    if (texto && !/^\d{1,5}$/.test(texto)) {
      el('campo-numero').setCustomValidity('Informe o número da casa.');
      el('campo-numero').reportValidity();
      return;
    }
    var a = atual, numero = texto ? Number(texto) : null;
    if (a.numero !== numero) { delete a.pino; delete a.referencia; }
    a.numero = numero;
    a.nome = el('campo-nome').value.trim();
    a.complemento = el('campo-complemento').value.trim();
    fechar();
    salvo = [a].concat(salvo.filter(function (s) {
      return s.rua !== a.rua || s.local !== a.local || s.numero !== numero || s.complemento !== a.complemento ||
        JSON.stringify(s.pino || null) !== JSON.stringify(a.pino || null);
    })).slice(0,5);
    var gravou = true;
    try { localStorage.setItem(chave, JSON.stringify(salvo)); } catch (_) { gravou = false; }
    atalhos();
    mostrarNoMapa(a);
    consultar(a);
    if (!gravou) status('Endereço consultado. O aparelho não permitiu salvar o atalho.');
    el('resultado').setAttribute('tabindex','-1');
    el('resultado').focus();
  }

  // A consulta por ponto e as vias de reserva usam os mesmos blocos locais.
  function bloco(i) {
    if (!blocos[i]) blocos[i] = carregar('busca-mapa/ruas-' + i + '.json?v=' + encodeURIComponent(indice.gerado_em))
      .then(function (d) {
        if (d.gerado_em !== indice.gerado_em) throw Error('Geração do mapa incompatível');
        return d.dados;
      }).catch(function (erro) { delete blocos[i]; throw erro; });
    return blocos[i];
  }
  function todosBlocos() {
    if (!geometrias) {
      var pedidos = [];
      for (var i = 0; i < 64; i++) pedidos.push(bloco(i));
      geometrias = Promise.all(pedidos).catch(function (e) { geometrias = null; throw e; });
    }
    return geometrias;
  }
  function marcar(pos) {
    if (!mapa) return;
    if (marcador) marcador.setLatLng(pos);
    else {
      marcador = L.marker(pos, {draggable:true, title:'Endereço da consulta',
        icon:L.divIcon({className:'pino',html:'●',iconSize:[24,24],iconAnchor:[12,12]})}).addTo(mapa);
      marcador.on('dragend',function () {
        var p = marcador.getLatLng();
        escolherPonto([p.lat,p.lng]);
      });
    }
    mapa.setView(pos,17);
  }
  function mostrarNoMapa(a) {
    var vez = ++movimento;
    if (a.pino) { marcar(a.pino.pos); return; }
    if (!mapa) return;
    var soma = 0;
    for (var i = 0; i < a.rua.length; i++) soma += a.rua.charCodeAt(i);
    bloco(soma % 64).then(function (dados) {
      if (vez !== movimento) return;
      var geo = dados[a.rua];
      if (!geo) return;
      var f = porta(a), local = bairro(a);
      var ids = f ? f.trechos : local ? local.trechos : Object.keys(geo.trechos);
      var id = ids.filter(function (n) { return geo.trechos[n] && geo.trechos[n].length; })[0];
      var registro = f && (geo.portas[f.numero] || [])[f.parcela];
      var pos = registro && registro[0][0] || (id != null && geo.trechos[id][0][0]);
      if (pos) {
        marcar(pos);
        if (a.numero == null && id != null) {
          a.referencia = {trechos:[Number(id)], pos:pos};
          if (!atual) cartoes(a,null);
        }
      }
    }).catch(function () { /* A consulta textual independe do mapa. */ });
  }
  function maisPerto(pos, dados) {
    var portaPerto, ruaPerto, limite = 30 * 30;
    var latM = Math.PI * 6371000 / 180, lonM = latM * Math.cos(pos[0] * Math.PI / 180);
    function distancia2(a,b) {
      var x = (a[1]-pos[1])*lonM, y = (a[0]-pos[0])*latM;
      var dx = (b[1]-a[1])*lonM, dy = (b[0]-a[0])*latM;
      var t = dx || dy ? Math.max(0,Math.min(1,-(x*dx+y*dy)/(dx*dx+dy*dy))) : 0;
      return (x+t*dx)*(x+t*dx) + (y+t*dy)*(y+t*dy);
    }
    dados.forEach(function (bl) {
      Object.keys(bl).forEach(function (rua) {
        var g = bl[rua], info = indice.ruas[rua];
        if (!info) return;
        Object.keys(g.portas).forEach(function (n) {
          g.portas[n].forEach(function (p,i) {
            p[0].forEach(function (amostra) {
              var d = distancia2(amostra,amostra);
              if (d <= limite && (!portaPerto || d < portaPerto.d)) {
                portaPerto = {rua:rua,numero:Number(n),parcela:i,d:d,trechos:info.portas[n][i][2]};
              }
            });
          });
        });
        Object.keys(g.trechos).forEach(function (id) {
          g.trechos[id].forEach(function (linha) {
            linha.forEach(function (v,i) {
              var d = distancia2(v,linha[i+1] || v);
              if (d <= limite && (!ruaPerto || d < ruaPerto.d)) ruaPerto = {rua:rua,d:d,numero:null,trechos:[Number(id)]};
            });
          });
        });
      });
    });
    return portaPerto || ruaPerto;
  }
  function escolherPonto(pos) {
    fechar();
    var vez = revisao;
    el('sugestoes').textContent = '';
    el('resultado').textContent = '';
    marcar(pos);
    status('Procurando o endereço no mapa…');
    todosBlocos().then(function (dados) {
      if (vez !== revisao) return;
      var p = maisPerto(pos,dados);
      if (!p) { status('Nenhum endereço encontrado perto deste ponto. Mova o pino ou digite a rua.'); return; }
      var locais = BuscaLocais.locaisDaRua(indice,p.rua), local = null;
      (locais || []).some(function (l,i) { if (!BuscaLocais.noLocal(p.trechos,l)) return false; local=i; return true; });
      abrir({rua:p.rua,local:local,numero:p.numero,pino:{pos:pos,trechos:p.trechos,parcela:p.parcela}});
      status('Confira o endereço.');
    }).catch(function () { if (vez === revisao) status('Mapa indisponível. Digite o endereço.'); });
  }
  function iniciarMapa() {
    if (!window.L) return;
    mapa = L.map(el('mapa'),{preferCanvas:true, minZoom:11,maxZoom:20}).setView([-27.595,-48.548],15);
    mapa.on('click',function (e) { escolherPonto([e.latlng.lat,e.latlng.lng]); });
    if (window.mapaBusca && mapaBusca.fundoDeRuas) {
      mapaBusca.fundoDeRuas().once('tileerror', desenharViasLocais).addTo(mapa);
    } else {
      desenharViasLocais();
    }
  }
  function desenharViasLocais() {
    // Abaixo das imagens (tilePane, 200), para não cobrir os nomes se a rede voltar.
    mapa.createPane('viasLocais').style.zIndex = 150;
    var vias = L.layerGroup().addTo(mapa);
    todosBlocos().then(function (bls) {
      var ruas = [];
      bls.forEach(function (bl) {
        Object.keys(bl).forEach(function (nome) {
          var g = bl[nome];
          var linhas = Object.keys(g.trechos).map(function (id) { return g.trechos[id]; });
          var linha = L.polyline(linhas,{pane:'viasLocais',color:'#789487',weight:3,interactive:false});
          if (linha.getBounds().isValid()) ruas.push(linha);
        });
      });
      function desenhar() {
        var area = mapa.getBounds();
        vias.clearLayers();
        ruas.forEach(function (r) { if (area.intersects(r.getBounds())) vias.addLayer(r); });
      }
      desenhar();
      mapa.on('moveend',desenhar);
    }).catch(function () { el('mapa').setAttribute('aria-label','Mapa indisponível'); });
  }

  el('busca').oninput = sugerir;
  function navegarSugestoes(e) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    var opcoes = el('sugestoes').querySelectorAll('button');
    if (!opcoes.length) return;
    e.preventDefault();
    var i = Array.prototype.indexOf.call(opcoes, document.activeElement);
    var destino = Math.min(opcoes.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1));
    (opcoes[destino] || el('busca')).focus();
  }
  el('busca').onkeydown = el('sugestoes').onkeydown = navegarSugestoes;
  document.querySelector('form').onsubmit = function (e) {
    e.preventDefault();
    var b = el('sugestoes').querySelector('button');
    if (b) b.click();
  };
  el('corrigir-endereco').onclick = el('cancelar-endereco').onclick = function () { fechar(); el('busca').focus(); };
  el('campo-numero').oninput = function () { this.setCustomValidity(''); };
  el('folha-endereco').onkeydown = function (e) {
    if (e.key === 'Escape') el('cancelar-endereco').click();
  };
  el('salvar-endereco').onclick = salvar;
  el('usar-localizacao').onclick = function () {
    var vez = ++revisao;
    function falhou() { if (vez === revisao) status('Não foi possível usar sua localização. Digite o endereço.'); }
    try {
      navigator.geolocation.getCurrentPosition(function (p) {
        if (vez === revisao && indice) escolherPonto([p.coords.latitude,p.coords.longitude]);
      },falhou,{timeout:15000});
    } catch (_) { falhou(); }
  };
  status('Carregando endereços…');
  Promise.all(['busca-modalidades','busca-coleta','busca-roteiros','kpis','busca-dias'].map(function (nome) {
    return carregar(nome + '.json').catch(function (e) { if (nome === 'busca-modalidades') throw e; return null; });
  })).then(function (dados) {
    indice = dados[0]; seletiva = dados[1] || {}; dias = dados[4];
    var data = /^(\d{4})-(\d{2})-(\d{2})/.exec(indice.gerado_em || '');
    if (data) {
      el('meta').textContent = 'Dados de ' + data[3] + '/' + data[2] + '/' + data[1];
      el('meta').hidden = false;
    }
    var ruas = Object.keys(indice.ruas);
    buscar = criarBuscaEndereco(new Set(ruas), seletiva.todas_ruas || [], {temPorta:function (rua,n,exata) {
      var p = BuscaPortas.portaProxima(indice.ruas[rua].portas,n,null);
      return p && (!exata || p.exato);
    }});
    ruas.forEach(function (rua) {
      (BuscaLocais.locaisDaRua(indice,rua) || []).forEach(function (l) {
        if (bairros.indexOf(l.bairro) < 0) bairros.push(l.bairro);
      });
    });
    try {
      var lista = JSON.parse(localStorage.getItem(chave));
      if (Array.isArray(lista)) salvo = lista.filter(function (a) { return a && indice.ruas[a.rua]; }).slice(0,5);
    } catch (_) { /* Armazenamento local indisponível. */ }
    atalhos();
    iniciarMapa();
    if (el('busca').value) sugerir(); else status('Pronto');
  }).catch(function () { status('Não foi possível carregar os endereços. Tente novamente.'); });
}());
