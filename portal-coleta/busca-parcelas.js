'use strict';
function resolverConsulta(q, seletiva, modalidades) {
  const resultado = {estado:'indeterminado', opcoes:[], rotas:[], referencias:[], avisos:[]};
  const info = modalidades?.ruas?.[q.rua];
  const detalhes = info?.porParcela?.[q.numero];
  const parcelas = info?.portas?.[q.numero];
  const referencias = seletiva?.ruas?.[q.rua] || [];
  resultado.referencias = referencias;
  if (q.numero === null) { resultado.estado='rua'; return resultado; }
  if (modalidades?.versaoParcelas !== 1 || !info?.porParcela) return resultado;
  if (!parcelas && !detalhes) {
    const codigos = new Set((info.trechos || []).map(t => modalidades.trechos[t]?.codigo).filter(Boolean));
    for (const ds of Object.values(info.porParcela)) for (const d of ds) for (const c of d.codigos || []) codigos.add(c);
    const codigo = q.codigo || (codigos.size === 1 ? [...codigos][0] : null);
    if (!codigo) return resultado;
    const numeros = Object.keys(info.porParcela).map(Number).filter(n => n % 2 === q.numero % 2);
    const antes = numeros.filter(n => n < q.numero).sort((a,b) => b-a)[0];
    const depois = numeros.filter(n => n > q.numero).sort((a,b) => a-b)[0];
    if (antes === undefined || depois === undefined) return resultado;
    const rotas = n => {
      const ds = info.porParcela[n];
      if (!Array.isArray(ds) || !ds.length || ds.some(d => d.origemCodigo === 'conflito' || d.codigos.length !== 1 || d.codigos[0] !== codigo)) return null;
      return new Set(ds.flatMap(d => d.rotas));
    };
    const a = rotas(antes), b = rotas(depois);
    if (a && b) {
      resultado.rotas = [...a].filter(r => b.has(r));
      if (resultado.rotas.length) { resultado.estado='estimativa'; resultado.referencias=[antes,depois]; }
    }
    return resultado;
  }
  if (!Array.isArray(detalhes) || !Array.isArray(parcelas) || detalhes.length !== parcelas.length) return resultado;
  if (!detalhes.every(d => d && Array.isArray(d.codigos) && d.codigos.every(c => typeof c === 'string' && c) && Array.isArray(d.rotas) && d.rotas.every(r => typeof r === 'string') && ['lote','trecho','ambos','ausente','conflito'].includes(d.origemCodigo))) { resultado.avisos.push('Detalhes da parcela indisponíveis.'); return resultado; }
  resultado.opcoes = detalhes.map((d,i)=>({parcela:i,codigos:d.codigos,origemCodigo:d.origemCodigo,rotas:d.rotas,trechos:parcelas[i][2]}));
  if (!resultado.opcoes.length) return resultado;
  let opcoes = resultado.opcoes;
  if (q.codigo !== null && q.codigo !== undefined) opcoes = opcoes.filter(o=>o.codigos.includes(q.codigo));
  if (Array.isArray(q.trechos)) opcoes = opcoes.filter(o => !o.trechos.length || o.trechos.some(t => q.trechos.includes(t)));
  if (q.parcela !== null && q.parcela !== undefined) opcoes = opcoes.filter(o=>o.parcela===q.parcela);
  if (opcoes.length !== 1) { resultado.estado='escolha'; return resultado; }
  if (opcoes[0].origemCodigo==='conflito') { resultado.avisos.push('Códigos em conflito. É necessária revisão.'); return resultado; }
  resultado.estado='parcela'; resultado.rotas=opcoes[0].rotas; resultado.parcela=opcoes[0].parcela;
  if (opcoes[0].origemCodigo==='ausente') resultado.avisos.push('Código cadastral indisponível.');
  return resultado;
}
if (typeof module !== 'undefined') module.exports = resolverConsulta;
