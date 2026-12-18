'use strict';
window.mapaBusca = (() => {
  const cache = new Map();
  let mapa;
  const cores = {vidro:'#7835bc', convencional:'#344caa', organicos:'#9a4b07', verdes:'#087048'};
  function fechar() {
    if (mapa) mapa.remove();
    mapa = null;
  }

  function fundoDeRuas() {
    return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxNativeZoom:19, maxZoom:20,
      attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    });
  }

  function carregar(nome, versao) {
    const chave = nome + '.json?v=' + encodeURIComponent(versao);
    if (!cache.has(chave)) {
      cache.set(chave, fetch('busca-mapa/' + chave).then(async r => {
        if (!r.ok) throw Error(nome);
        const obj = await r.json();
        if (obj.gerado_em !== versao) throw Error('Versão incompatível');
        return obj.dados;
      }).catch(e => { cache.delete(chave); throw e; }));
    }
    return cache.get(chave);
  }

  // Teste de paridade, incluindo os furos dos polígonos em longitude e latitude.
  function contem(anel, {lng, lat}) {
    let dentro = false;
    for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
      const [x, y] = anel[i], [u, v] = anel[j];
      if ((y > lat) !== (v > lat) && lng < (u - x) * (lat - y) / (v - y) + x) dentro = !dentro;
    }
    return dentro;
  }

  async function areasDaFrente(rua, numero, indice) {
    const id = Array.from(rua).reduce((s, c) => s + c.codePointAt(0), 0) % 64;
    const [ruas, areas] = await Promise.all([
      carregar('ruas-' + id, indice.gerado_em), carregar('vidro', indice.gerado_em)
    ]);
    const parcelas = ruas[rua]?.portas[numero];
    if (!parcelas) throw Error('Frentes indisponíveis');
    return parcelas.map(([pontos]) => ({
      temFrente: pontos.length > 0,
      rotas: Object.entries(areas).filter(([, poligonos]) => pontos.some(([lat, lng]) =>
        poligonos.some(([exterior, ...furos]) => contem(exterior, {lat, lng}) &&
          !furos.some(f => contem(f, {lat, lng}))))).map(([rota]) => rota)
    }));
  }

  function preparar(rua, numero, indice, selecao) {
    fechar();
    if (!indice?.ruas[rua]) return;
    const painel = document.createElement('details');
    painel.className = 'espacial';
    painel.innerHTML = `
      <summary>Ver no mapa</summary>
      <p class="mensagem" role="status">Carregando a rua…</p>
      <div class="conteudo" hidden>
        <div class="opcoes">
          <label hidden>Imóvel <select class="parcela"></select></label>
          <button type="button">Recentralizar no endereço</button>
        </div>
        <div class="mapa" role="region" aria-label="Mapa da coleta"></div>
        <div class="leitura" aria-live="polite"></div>
        <div class="opcoes">
          <label><input type="checkbox" value="gps" checked> GPS de vidro</label>
          <label><input type="checkbox" value="vidro" checked> Área de vidro</label>
          <label><input type="checkbox" value="seletiva"> Seletiva</label>
          <label><input type="checkbox" value="convencional"> Convencional</label>
          <label><input type="checkbox" value="organicos"> Orgânicos</label>
          <label><input type="checkbox" value="verdes"> Verdes</label>
        </div>
        <div class="opcoes filtros">
          <label>Roteiro de GPS <select class="rota"><option value="">Todos</option></select></label>
          <label>Data do GPS <select class="dia"></select></label>
        </div>
        <p class="legenda">A linha azul indica a rua. Os pontos vermelhos são amostras da frente do lote. Os círculos indicam o raio de 30 m.</p>
        <p class="ajuda">Há GPS de vidro apenas para VN01, VN02 e VN08. O laranja escuro destaca registros no raio. O tracejado indica um trajeto estimado, disponível em parte das datas. Toque no mapa para consultar outro ponto.</p>
        <p class="falha" role="status"></p><p class="fundo"></p>
      </div>`;
    document.querySelector('#resultado h2').after(painel);
    const el = seletor => painel.querySelector(seletor);
    let iniciado = false;
    painel.ontoggle = async () => {
      if (!painel.open) return;
      if (iniciado) { mapa?.invalidateSize(); return; }
      iniciado = true;
      try {
        const id = Array.from(rua).reduce((s,c) => s + c.codePointAt(0), 0) % 64;
        const info = (await carregar('ruas-' + id, indice.gerado_em))[rua];
        if (!painel.isConnected) return;
        el('.conteudo').hidden = false;
        montar(info);
      } catch (e) {
        el('.conteudo').hidden = true;
        el('.mensagem').textContent = 'Mapa indisponível. Feche e abra novamente para tentar de novo.';
        iniciado = false;
        if (painel.isConnected) fechar();
      }
    };

    function montar(info) {
      if (selecao && Array.isArray(selecao.trechos))
        info = {...info, trechos: Object.fromEntries(Object.entries(info.trechos).filter(([t]) => selecao.trechos.includes(Number(t))))};
      const m = mapa = L.map(el('.mapa'), {preferCanvas:true, maxZoom:20, minZoom:10});
      fundoDeRuas().on('tileerror', () => {
        el('.fundo').textContent = 'Fundo de ruas indisponível. As camadas locais continuam visíveis.';
      }).addTo(m);
      L.control.scale({imperial:false}).addTo(m);
      const parcelas = info.portas[numero] || [];
      const parcela = el('.parcela'), dia = el('.dia'), rota = el('.rota');
      const camadas = {}, erros = new Set();
      const marcacoes = L.layerGroup().addTo(m);
      const opcoes = [...painel.querySelectorAll('input')];
      let frentes, proximos, ponto, limites;
      // Com um local escolhido, só entram as parcelas dentro dele; os índices originais são mantidos.
      const visiveis = parcelas.map((_, i) => i).filter(i => !selecao || !Array.isArray(selecao.trechos) ||
        !parcelas[i][2].length || parcelas[i][2].some(t => selecao.trechos.includes(t)));
      visiveis.forEach(i => parcela.add(new Option('Parcela ' + (i + 1), i)));
      parcela.parentElement.hidden = visiveis.length < 2;
      if (visiveis.length > 1 && (!selecao || selecao.parcela == null)) el('.mensagem').textContent = 'Mapa da primeira parcela. Selecione o imóvel para confirmar.';
      if (selecao && selecao.parcela != null) parcela.value = String(selecao.parcela);
      Object.keys(indice.vidro).forEach(r => rota.add(new Option(r, r)));
      function datas() {
        const lista = rota.value ? indice.vidro[rota.value] : Object.values(indice.vidro).flat();
        dia.replaceChildren(new Option('Todas as datas', ''));
        [...new Set(lista)].sort().forEach(d => dia.add(new Option(d.split('-').reverse().join('/'), d)));
      }
      datas();
      function centralizar() {
        ponto = null;
        const i = parcela.value === '' ? -1 : Number(parcela.value);
        const [amostras, gps] = parcelas[i] || [[], []];
        frentes = amostras;
        proximos = new Set(gps);
        const ids = indice.ruas[rua].portas[numero]?.[i]?.[2] || [];
        let linhas = (ids.length ? ids.map(t => info.trechos[t]) : Object.values(info.trechos)).filter(Boolean);
        if (!linhas.length) linhas = Object.values(info.trechos);
        if (camadas.rua) camadas.rua.remove();
        camadas.rua = L.polyline(linhas, {color:'#135d9d', weight:5, opacity:.8, interactive:false}).addTo(m);
        limites = frentes.length ? L.latLngBounds(frentes.map(p => L.latLng(p).toBounds(75)).flatMap(b => [b.getSouthWest(),b.getNorthEast()])) : camadas.rua.getBounds();
        el('.mensagem').textContent = frentes.length ? (visiveis.length > 1 && (!selecao || selecao.parcela == null) ? 'Mostrando a primeira parcela. Selecione o imóvel para confirmar.' : 'Frente cadastrada · local de apresentação dos resíduos a confirmar.') :
          (numero === null ? 'Vista da rua. Informe o número para localizar a frente.' :
          'Sem frente vinculada a este número. A vista mostra a rua quando disponível.');
        if (limites.isValid()) m.fitBounds(limites, {padding:[18,18], maxZoom:18, animate:false});
        else m.setView([-27.6,-48.5], 11);
        desenhar();
      }
      function marcar(p, cor, raio, texto) {
        const rotulo = document.createElement('span');
        rotulo.textContent = texto;
        L.circleMarker(p, {radius:raio, color:'#fff', weight:2, fillColor:cor, fillOpacity:1})
          .bindTooltip(rotulo).addTo(marcacoes);
      }
      function desenhar() {
        marcacoes.clearLayers();
        const alvos = ponto ? [ponto] : frentes.map(p => L.latLng(p));
        const resumo = [];
        if (ponto) resumo.push('Ponto selecionado · ' + ponto.lat.toFixed(6) + ', ' + ponto.lng.toFixed(6));
        for (const p of alvos) {
          L.circle(p, {radius:indice.raio_m, color:'#0864cb', weight:1.5, fillOpacity:.08, interactive:false}).addTo(marcacoes);
        }
        for (const nome of Object.keys(cores)) {
          const camada = camadas[nome];
          if (!camada || !m.hasLayer(camada)) continue;
          const rotas = Object.entries(camada.areas).filter(([,poligonos]) =>
            alvos.some(p => poligonos.some(([exterior,...furos]) =>
              contem(exterior,p) && !furos.some(f => contem(f,p)))));
          if (alvos.length) resumo.push(camada.titulo + ' · ' + (rotas.map(([r]) =>
            nome === 'vidro' && !indice.vidro[r] ? r + ' (sem base GPS)' : r
          ).join(', ') || 'fora das áreas mapeadas'));
        }
        const janela = m.getBounds().pad(.15);
        if (camadas.gps && el('input[value=gps]').checked) {
          const aceita = (r,d) => (!rota.value || rota.value === r) && (!dia.value || dia.value === d);
          const dias = new Map();
          for (const [r,d,linha] of camadas.gps.linhas) {
            if (aceita(r,d)) L.polyline(linha,{weight:3,color:'#ad3500',dashArray:'7 6',interactive:false}).addTo(marcacoes);
          }
          camadas.gps.pontos.forEach(([r,d,xy],i) => {
            if (!aceita(r,d)) return;
            const perto = ponto ? ponto.distanceTo(xy) <= indice.raio_m : proximos.has(i);
            if (perto) {
              if (!dias.has(r)) dias.set(r,new Set());
              dias.get(r).add(d);
            }
            if ((m.getZoom() >= 15 && janela.contains(xy)) || perto)
              marcar(xy, perto ? '#c14300' : '#f99b35', perto ? 6 : 4, r + ' · ' + d.split('-').reverse().join('/'));
          });
          if (alvos.length) resumo.push('GPS até ' + indice.raio_m + ' m' + (ponto ? ' (aprox.)' : '') + ' · ' +
            ([...dias].map(([r,ds]) => r + ' em ' + ds.size + (ds.size === 1 ? ' dia' : ' dias')).join(', ') || 'sem registro no filtro'));
          if (m.getZoom() < 15) resumo.push('Aproxime para ver os demais pontos de GPS.');
        }
        frentes.forEach(p => marcar(p,'#c82037',7,'Frente cadastrada'));
        if (ponto) marcar(ponto,'#10263e',8,'Ponto selecionado');
        el('.leitura').textContent = resumo.join('\n');
      }
      function criar(nome, dados, titulo) {
        if (nome === 'gps') return dados;
        if (nome === 'seletiva') {
          const grupo = L.layerGroup();
          const rotas = new Map();
          for (const [r,linha] of dados) {
            if (!rotas.has(r)) rotas.set(r, []);
            rotas.get(r).push(linha);
          }
          for (const [r,linhas] of rotas) {
            const texto = document.createElement('span');
            texto.textContent = 'Seletiva · ' + r;
            L.polyline(linhas, {color:'#008258',weight:3}).bindTooltip(texto).addTo(grupo);
          }
          return grupo;
        }
        const grupo = L.layerGroup();
        grupo.areas = dados;
        grupo.titulo = titulo;
        for (const [r,poligonos] of Object.entries(dados)) {
          const texto = document.createElement('span');
          texto.textContent = titulo + ' · ' + r;
          L.polygon(L.GeoJSON.coordsToLatLngs(poligonos,2),
            {color:cores[nome],weight:2,fillOpacity:.12}).bindTooltip(texto).addTo(grupo);
        }
        return grupo;
      }

      async function alternar(opcao) {
        const nome = opcao.value;
        const titulo = opcao.parentElement.textContent.trim();
        if (nome === 'gps') el('.filtros').hidden = !opcao.checked;
        if (opcao.checked && !camadas[nome]) {
          opcao.disabled = true;
          try {
            const dados = await carregar(nome, indice.gerado_em);
            if (!painel.isConnected) return;
            camadas[nome] = criar(nome, dados, titulo);
            erros.delete(titulo);
          } catch (e) {
            opcao.checked = false;
            erros.add(titulo);
            if (nome === 'gps') el('.filtros').hidden = true;
          } finally {
            opcao.disabled = false;
          }
        }
        el('.falha').textContent = erros.size ? 'Falha ao carregar ' + [...erros].join(', ') + '. Marque para tentar novamente.' : '';
        if (nome !== 'gps' && camadas[nome]) {
          if (opcao.checked) camadas[nome].addTo(m);
          else camadas[nome].remove();
        }
        desenhar();
      }

      centralizar();
      m.on('click', ev => { ponto = ev.latlng; desenhar(); });
      m.on('moveend', desenhar);
      el('button').onclick = centralizar;
      parcela.onchange = () => { if (selecao && selecao.aoSelecionar) selecao.aoSelecionar(Number(parcela.value)); else centralizar(); };
      rota.onchange = () => { datas(); desenhar(); };
      dia.onchange = desenhar;
      for (const o of opcoes) {
        o.parentElement.style.setProperty('--cor', cores[o.value] || (o.value === 'gps' ? '#e86218' : '#008258'));
        o.parentElement.classList.add('camada');
        o.onchange = () => alternar(o);
        if (o.checked) alternar(o);
      }
    }
  }
  return {preparar, fechar, areasDaFrente, fundoDeRuas};
})();
