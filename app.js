/* Calculadora da CBS e do IBS · Alexander Andrade Leite
   Versão para o GitHub Pages: a conta é feita no navegador por motor.js, conferido nota a nota
   com a API oficial (ReceitaFederal/calculadora-rtc-regime-regular 1.6.1; ver testes/comparar.js).
   Esta tela monta a operação, chama o motor e mostra a resposta. Premissas de alíquota: parecer de 16/11/2026. */
(() => {
  'use strict';

  let UFS = [];   // municipios.json: [{ sigla, nome, municipios: [[codigo, nome]] }]
  const ANOS = [2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033];
  const DICA_ANO = { 2026: 'teste', 2027: 'CBS', 2028: 'CBS', 2029: 'IBS 10%', 2030: 'IBS 20%', 2031: 'IBS 30%', 2032: 'IBS 40%', 2033: 'pleno' };
  const IBS_PLENO = 18.7;                       // premissa do parecer, sem ato oficial (faixa 16,5 a 20,0)
  const FRACAO_IBS = { 2029: 0.1, 2030: 0.2, 2031: 0.3, 2032: 0.4, 2033: 1 };

  const NOTA_ANO = {
    2026: 'Ano de teste: a CBS e o IBS vão destacados na nota, com recolhimento dispensado a quem cumpre as obrigações acessórias (LC 214/2025, art. 348, § 1º). PIS, Cofins e ISS seguem como hoje e não entram nesta conta.',
    2027: 'PIS e Cofins deixam de existir (LC 214/2025, art. 542). O ISS segue como hoje e não entra nesta conta.',
    2028: 'Igual a 2027: o ISS segue como hoje e não entra nesta conta.',
    2029: 'O ISS cai a 90% e continua fora desta conta; o IBS entra com 10% da alíquota de referência.',
    2030: 'O ISS cai a 80% e continua fora desta conta; o IBS vai a 20% da alíquota de referência.',
    2031: 'O ISS cai a 70% e continua fora desta conta; o IBS vai a 30% da alíquota de referência.',
    2032: 'O ISS cai a 60% e continua fora desta conta; o IBS vai a 40% da alíquota de referência.',
    2033: 'O ISS deixa de existir. CBS e IBS plenos.'
  };

  // [NBS, nome curto no seletor, descrição oficial da NBS]
  const SERVICOS = [
    { grupo: 'Advocacia', itens: [
      ['113012000', 'Advocacia em geral', 'Serviços de representação e consultoria jurídica em outras áreas do direito, exceto consultoria tributária'],
      ['113011000', 'Advocacia criminal', 'Serviços de representação e consultoria jurídica criminal'],
      ['113031000', 'Consultoria tributária (pessoa jurídica)', 'Serviços de consultoria tributária para pessoas jurídicas'],
      ['113032000', 'Consultoria tributária (pessoa física)', 'Serviços de consultoria tributária para pessoas físicas'],
      ['113014000', 'Arbitragem, conciliação e mediação', 'Serviços de arbitragem, conciliação e mediação'],
      ['113019000', 'Outros serviços jurídicos', 'Serviços jurídicos não classificados em subposições anteriores']
    ] },
    { grupo: 'Contabilidade e auditoria', itens: [
      ['113022100', 'Contabilidade', 'Serviços de contabilidade'],
      ['113021100', 'Auditoria contábil', 'Serviços de auditoria contábil'],
      ['113022200', 'Escrituração mercantil', 'Serviços de escrituração mercantil'],
      ['113022300', 'Folha de pagamento', 'Serviços de folha de pagamento']
    ] }
  ];
  const NBS = {};
  SERVICOS.forEach(g => g.itens.forEach(([cod, curto, oficial]) => { NBS[cod] = { curto, oficial }; }));

  const CLASSE = {
    '1': { cst: '200', cstD: 'Alíquota reduzida', cClassTrib: '200052', classD: 'Prestação de serviços de profissões intelectuais' },
    '0': { cst: '000', cstD: 'Tributação integral', cClassTrib: '000001', classD: 'Situações tributadas integralmente pelo IBS e CBS' }
  };
  const CAPITAIS = {
    AC: 'Rio Branco', AL: 'Maceió', AP: 'Macapá', AM: 'Manaus', BA: 'Salvador', CE: 'Fortaleza', DF: 'Brasília',
    ES: 'Vitória', GO: 'Goiânia', MA: 'São Luís', MT: 'Cuiabá', MS: 'Campo Grande', MG: 'Belo Horizonte', PA: 'Belém',
    PB: 'João Pessoa', PR: 'Curitiba', PE: 'Recife', PI: 'Teresina', RJ: 'Rio de Janeiro', RN: 'Natal',
    RS: 'Porto Alegre', RO: 'Porto Velho', RR: 'Boa Vista', SC: 'Florianópolis', SP: 'São Paulo', SE: 'Aracaju', TO: 'Palmas'
  };

  // ---------- formatação ----------
  const fBRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const brl = n => fBRL.format(n).replace(/ /g, ' ');
  const pct = (n, max = 3, min = 2) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: Math.min(min, max), maximumFractionDigits: max }) + '%';
  const pctLivre = n => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 4 });
  const num = x => { const n = Number(x); return Number.isFinite(n) ? n : 0; };
  const arred = (n, casas) => Math.round(n * 10 ** casas) / 10 ** casas;
  const fmtNbs = c => `${c[0]}.${c.slice(1, 5)}.${c.slice(5, 7)}.${c.slice(7, 9)}`;
  const semAcento = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const valorCampo = n => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pctCampo = n => n.toLocaleString('pt-BR', { maximumFractionDigits: 4 });
  const invalido = (campo, sim) => { if (sim) campo.setAttribute('aria-invalid', 'true'); else campo.removeAttribute('aria-invalid'); };

  // Aceita "10.000,00", "10000", "10000.5", "R$ 10 mil", "1,5 mi" (lei de Postel).
  function lerValor(txt) {
    let s = semAcento(txt).replace(/r\$|\s/g, '');
    let mult = 1;
    if (/(mi|milhao|milhoes)$/.test(s)) { mult = 1e6; s = s.replace(/(mi|milhao|milhoes)$/, ''); }
    else if (/mil$/.test(s)) { mult = 1e3; s = s.replace(/mil$/, ''); }
    s = s.replace(/[^\d.,]/g, '');
    if (!s || !/\d/.test(s)) return NaN;
    const v = s.includes(','), p = s.includes('.');
    if (v && p) {
      s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    } else if (v) {
      s = (s.match(/,/g).length > 1) ? s.replace(/,/g, '') : s.replace(',', '.');
    } else if (p) {
      const partes = s.split('.');
      if (partes.length > 2 || partes[partes.length - 1].length === 3) s = s.replace(/\./g, '');
    }
    const n = Number(s) * mult;
    return Number.isFinite(n) ? arred(n, 2) : NaN;
  }
  function lerPct(txt) {
    const s = String(txt == null ? '' : txt).replace('%', '').replace(/\s/g, '').replace(',', '.');
    if (s === '') return NaN;
    const n = Number(s);
    return Number.isFinite(n) && n >= 0 && n <= 100 ? n : NaN;
  }

  function premissa(ano) {
    if (ano <= 2026) return null;
    if (ano <= 2028) return { cbs: 10.4, uf: 0.05, mun: 0.05 };
    const metade = arred(IBS_PLENO * FRACAO_IBS[ano] / 2, 4);
    return { cbs: 10.5, uf: metade, mun: metade };
  }
  function notaPremissa(ano) {
    if (ano === 2027) return 'Alíquotas de 2027: CBS de referência de 10,5% (Resolução do Senado nº 61/2026), menos 0,1 ponto (10,4%); IBS de 0,1%, metade estadual e metade municipal.';
    if (ano === 2028) return 'Números de trabalho: a CBS de referência de 2027 (10,5%) repetida em 2028, menos 0,1 ponto (10,4%); IBS de 0,1%, fixado em lei. O Senado ainda vai fixar a CBS de 2028.';
    if (ano === 2033) return 'Números de trabalho: CBS de 10,5%, a de 2027 repetida; IBS de 18,7% (premissa sem ato oficial, faixa de 16,5% a 20,0%), dividido ao meio entre Estado e Município.';
    const fr = FRACAO_IBS[ano];
    return `Números de trabalho: CBS de 10,5%, a de 2027 repetida; IBS de ${pctLivre(fr * 100)}% da premissa de 18,7% para o sistema pleno (${pctLivre(arred(IBS_PLENO * fr, 4))}%), dividido ao meio entre Estado e Município.`;
  }

  // ---------- elementos ----------
  const $ = id => document.getElementById(id);
  const el = {
    form: $('form'), valor: $('valor'), anos: $('anos'), servico: $('servico'), nbsCod: $('nbs-codigo'), nbsDesc: $('nbs-desc'), legendaRed: $('legenda-red'),
    uf: $('uf'), mun: $('municipio'), munLista: $('municipios'), clienteResumo: $('cliente-resumo'),
    aCbs: $('a-cbs'), aUf: $('a-uf'), aMun: $('a-mun'), aliqEdit: $('aliq-editaveis'), aliq2026: $('aliq-2026'),
    aliqNota: $('aliq-nota'), aliqResumo: $('aliq-resumo'), restaurar: $('restaurar'),
    res: $('resultado'), selo: $('selo'), ok: $('saida-ok'), vazia: $('saida-vazia'), erro: $('saida-erro'), erroTxt: $('erro-texto'),
    totalRot: $('total-rotulo'), totalValor: $('total-valor'), totalSub: $('total-sub'), linhas: $('linhas'),
    totEfet: $('tot-efet'), totValor: $('tot-valor'), notaAno: $('nota-ano'),
    nfCst: $('nf-cst'), nfCstD: $('nf-cst-d'), nfClass: $('nf-class'), nfClassD: $('nf-class-d'), nfNbs: $('nf-nbs'), nfNbsD: $('nf-nbs-d'),
    memoria: $('memoria'), memDet: document.querySelector('.memoria'), copiar: $('copiar'), imprimir: $('imprimir'),
    avisoCopia: $('aviso-copia'), tentar: $('tentar'), barra: $('barra'), barraValor: $('barra-valor'), barraPct: $('barra-pct'),
    impressao: $('impressao'), fonteMotor: $('fonte-motor'), vaziaTxt: $('vazia-texto'), resumoManual: $('resumo-manual'),
    navCalc: $('nav-calc'), munAviso: $('mun-aviso')
  };

  // ---------- estado (lido do endereço, para o link compartilhado abrir a mesma conta) ----------
  const qs = new URLSearchParams(location.search);
  const st = {
    valor: qs.has('v') ? lerValor(qs.get('v')) : 10000,
    ano: ANOS.includes(Number(qs.get('ano'))) ? Number(qs.get('ano')) : 2027,
    nbs: NBS[qs.get('nbs')] ? qs.get('nbs') : '113012000',
    red: qs.get('red') === '0' ? '0' : '1',
    uf: /^[A-Z]{2}$/.test((qs.get('uf') || '').toUpperCase()) ? qs.get('uf').toUpperCase() : 'DF',
    mun: Number(qs.get('mun')) > 0 ? Number(qs.get('mun')) : 5300108,
    munNome: qs.get('mun') ? '' : 'Brasília',
    aliqPorAno: {},          // alíquotas digitadas, por ano (cada ano guarda as suas)
    aliqInvalida: false,
    ultimo: null
  };
  if (qs.has('cbs')) {
    const a = { cbs: lerPct(qs.get('cbs')), uf: lerPct(qs.get('ibsuf')), mun: lerPct(qs.get('ibsmun')) };
    if ([a.cbs, a.uf, a.mun].every(Number.isFinite) && st.ano >= 2027) st.aliqPorAno[st.ano] = a;
  }
  if (!(st.valor > 0)) st.valor = 10000;
  let municipiosUF = [];

  // ---------- montagem da tela ----------
  el.anos.innerHTML = ANOS.map(a => `<label><input type="radio" name="ano" value="${a}"${a === st.ano ? ' checked' : ''}><span>${a}<small>${DICA_ANO[a]}</small></span></label>`).join('');
  el.servico.innerHTML = SERVICOS.map(g => `<optgroup label="${esc(g.grupo)}">${g.itens.map(([c, curto]) => `<option value="${c}">${esc(curto)}</option>`).join('')}</optgroup>`).join('');
  el.servico.value = st.nbs;
  el.form.querySelector(`input[name="reducao"][value="${st.red}"]`).checked = true;
  el.valor.value = valorCampo(st.valor);
  el.uf.innerHTML = `<option value="${st.uf}">${st.uf}</option>`;

  const propria = () => st.aliqPorAno[st.ano] || null;
  function aliqAtuais() { return propria() || premissa(st.ano); }
  function pintarAliquotas() {
    const de2026 = st.ano <= 2026;
    el.aliqEdit.hidden = de2026;
    el.aliq2026.hidden = !de2026;
    if (de2026) { el.aliqResumo.textContent = 'fixadas em lei'; return; }
    const a = aliqAtuais();
    if (document.activeElement !== el.aCbs) el.aCbs.value = pctCampo(a.cbs);
    if (document.activeElement !== el.aUf) el.aUf.value = pctCampo(a.uf);
    if (document.activeElement !== el.aMun) el.aMun.value = pctCampo(a.mun);
    [el.aCbs, el.aUf, el.aMun].forEach(i => i.removeAttribute('aria-invalid'));
    el.aliqNota.textContent = notaPremissa(st.ano);
    el.restaurar.hidden = !propria();
    el.aliqResumo.textContent = propria() ? 'suas alíquotas' : st.ano === 2027 ? 'alíquotas de 2027' : 'números de trabalho';
  }
  function pintarServico() { el.nbsCod.textContent = fmtNbs(st.nbs); el.nbsDesc.textContent = NBS[st.nbs].oficial; }
  function pintarCliente() { el.clienteResumo.textContent = `${st.munNome || 'Município ' + st.mun} (${st.uf})`; }

  // ---------- operação enviada ao motor ----------
  function montarOperacao() {
    const c = CLASSE[st.red];
    const item = { numero: 1, nbs: st.nbs, cst: c.cst, cClassTrib: c.cClassTrib, baseCalculo: st.valor };
    if (st.ano >= 2027) {
      const a = aliqAtuais();
      item.aliquotasNominais = { cbs: a.cbs, ibsEstadual: a.uf, ibsMunicipal: a.mun };
    }
    return { id: 'calc-' + Date.now().toString(36), versao: '1.0.0', dhFatoGerador: `${st.ano}-06-15T12:00:00-03:00`, municipio: st.mun, uf: st.uf, itens: [item] };
  }

  function sincronizarEndereco() {
    const p = new URLSearchParams();
    p.set('v', String(st.valor)); p.set('ano', String(st.ano)); p.set('nbs', st.nbs); p.set('red', st.red);
    p.set('uf', st.uf); p.set('mun', String(st.mun));
    const a = propria();
    if (a && st.ano >= 2027) { p.set('cbs', String(a.cbs)); p.set('ibsuf', String(a.uf)); p.set('ibsmun', String(a.mun)); }
    history.replaceState(null, '', `${location.pathname}?${p.toString()}`);
    el.navCalc.setAttribute('href', `./?${p.toString()}`);   // tocar na aba atual não apaga a conta
  }

  // ---------- chamada ----------
  const cache = new Map();
  let timer = 0;
  function agendar(imediato) { clearTimeout(timer); timer = setTimeout(calcular, imediato ? 0 : 260); }

  function mostrar(qual) {
    el.ok.hidden = qual !== 'ok'; el.vazia.hidden = qual !== 'vazia'; el.erro.hidden = qual !== 'erro';
    if (qual !== 'ok') { el.selo.hidden = true; st.ultimo = null; atualizarBarra(); }
  }
  function erro(msg) { el.erroTxt.textContent = msg; mostrar('erro'); }
  function vazio(msg) { el.vaziaTxt.textContent = msg; mostrar('vazia'); }
  function ocupado(sim) { el.res.setAttribute('aria-busy', sim ? 'true' : 'false'); el.barra.classList.toggle('ocupada', sim); }
  function cancelar() { clearTimeout(timer); ocupado(false); }
  const MSG_VALOR = 'Informe o valor dos honorários para ver a conta.';
  const MSG_ALIQ = 'Informe as três alíquotas, de 0 a 100%, para ver a conta.';

  function calcular() {
    if (!(st.valor > 0)) { vazio(MSG_VALOR); return; }
    if (st.ano >= 2027 && st.aliqInvalida) { vazio(MSG_ALIQ); return; }
    const op = montarOperacao();
    const chave = JSON.stringify(op, (k, v) => (k === 'id' ? undefined : v));
    sincronizarEndereco();
    if (cache.has(chave)) { render(cache.get(chave)); return; }
    try {
      const data = window.MotorLocal.calcular(op);
      cache.set(chave, data);
      render(data);
    } catch (e) {
      erro('Não consegui fazer a conta neste navegador. Atualize a página e tente de novo.');
    } finally {
      ocupado(false);
    }
  }

  // ---------- resultado ----------
  function bonita(txt) {
    return esc(txt || '')
      .replace(/R\$ ?(\d+(?:\.\d+)?)/g, (m, n) => brl(Number(n)))
      .replace(/(\d+\.\d+)%/g, (m, n) => `${pctLivre(Number(n))}%`);
  }

  function render(data) {
    const o = data && Array.isArray(data.objetos) ? data.objetos[0] : null;
    if (!o) { erro('Não houve resultado para esta nota.'); return; }
    const g = o.tribCalc && o.tribCalc.IBSCBS && o.tribCalc.IBSCBS.gIBSCBS;
    if ((o.erros && o.erros.length) || !g) {
      const msgs = (o.erros || []).map(e => e.detail || e.title).filter(Boolean);
      erro(msgs.length ? `Confira os dados: ${msgs.join(' ')}` : `Não foi possível calcular esta nota (${o.estadoItem || 'sem estado'}).`);
      return;
    }
    const linhas = [
      { nome: 'CBS', cor: 'cbs', g: g.gCBS || {}, p: 'pCBS', v: 'vCBS' },
      { nome: 'IBS estadual', cor: 'ibs', g: g.gIBSUF || {}, p: 'pIBSUF', v: 'vIBSUF' },
      { nome: 'IBS municipal', cor: 'ibs', g: g.gIBSMun || {}, p: 'pIBSMun', v: 'vIBSMun' }
    ];
    const base = num(g.vBC);
    const vCBS = num(linhas[0].g.vCBS), vIBS = num(g.vIBS);
    const total = arred(vCBS + vIBS, 2);
    const efet = base > 0 ? total / base * 100 : 0;
    const efetCBS = base > 0 ? vCBS / base * 100 : 0, efetIBS = base > 0 ? vIBS / base * 100 : 0;

    el.linhas.innerHTML = linhas.map(l => {
      const aliq = num(l.g[l.p]);
      const red = l.g.gRed ? num(l.g.gRed.pRedAliq) : 0;
      const ef = l.g.gRed ? num(l.g.gRed.pAliqEfet) : aliq;
      return `<tr><td class="trib"><i class="${l.cor}" aria-hidden="true"></i>${l.nome}</td><td>${pct(aliq)}</td><td class="col-red">${red ? pct(red, 0, 0) : '—'}</td><td>${pct(ef)}</td><td>${brl(num(l.g[l.v]))}</td></tr>`;
    }).join('');
    el.totEfet.textContent = pct(efet, 2);
    el.totValor.textContent = brl(total);
    el.totalValor.textContent = brl(total);
    const de2026 = st.ano <= 2026;
    el.totalRot.textContent = de2026 ? 'CBS e IBS de teste destacados na nota' : 'CBS e IBS destacados na nota';
    el.totalSub.innerHTML = de2026
      ? `${pct(efet, 2)} dos honorários de ${brl(base)}`
      : `${pct(efet, 2)} dos honorários · a nota fecha em <b>${brl(base + total)}</b>`;
    el.notaAno.textContent = NOTA_ANO[st.ano] || '';
    el.legendaRed.textContent = st.red === '1' ? 'Alíquota efetiva já com a redução de 30%.' : 'Sem redução: a alíquota efetiva é a cheia.';

    const oficial = o.estadoItem === 'CALCULADO';
    el.selo.hidden = false;
    el.selo.className = 'selo' + (oficial ? ' oficial' : '');
    el.selo.textContent = oficial ? `Alíquotas oficiais de ${st.ano}` : (propria() ? 'Simulação com as suas alíquotas' : st.ano === 2027 ? 'Alíquotas fixadas para 2027' : 'Simulação com números de trabalho');

    const c = CLASSE[st.red];
    el.nfCst.textContent = c.cst; el.nfCstD.textContent = c.cstD;
    el.nfClass.textContent = c.cClassTrib; el.nfClassD.textContent = c.classD;
    el.nfNbs.textContent = fmtNbs(st.nbs); el.nfNbsD.textContent = NBS[st.nbs].oficial;

    const mUF = linhas[1].g.memoriaCalculo, mMun = linhas[2].g.memoriaCalculo;
    const mem = [['CBS', linhas[0].g.memoriaCalculo]];
    if (mUF && mUF === mMun) mem.push(['IBS estadual e municipal', mUF]);
    else { mem.push(['IBS estadual', mUF]); mem.push(['IBS municipal', mMun]); }
    el.memoria.innerHTML = mem.filter(m => m[1]).map(([t, m]) => `<p><b>${t}.</b> ${bonita(m)}</p>`).join('') || '<p>Sem memória de cálculo para esta nota.</p>';

    st.ultimo = { base, total, efet, vCBS, vIBS, efetCBS, efetIBS, oficial, de2026 };
    mostrar('ok');
    atualizarBarra();
  }

  // ---------- barra fixa do celular ----------
  let resultadoVisivel = true;
  function atualizarBarra() {
    const u = st.ultimo;
    const mostrarBarra = !!u && !resultadoVisivel && window.innerWidth < 960;
    el.barra.hidden = !mostrarBarra;
    if (u) { el.barraValor.textContent = brl(u.total); el.barraPct.textContent = pct(u.efet, 2); }
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(ents => { resultadoVisivel = ents[0].isIntersecting; atualizarBarra(); }, { threshold: 0.12 }).observe(el.res);
  }
  window.addEventListener('resize', atualizarBarra, { passive: true });

  // ---------- resumo (copiar e imprimir) ----------
  function textoResumo() {
    const u = st.ultimo; if (!u) return '';
    const c = CLASSE[st.red];
    const linhas = [
      'Calculadora da CBS e do IBS · Alexander Andrade Leite',
      `Honorários de ${brl(u.base)} · nota de ${st.ano} · ${NBS[st.nbs].curto} (NBS ${fmtNbs(st.nbs)}) · ${st.red === '1' ? 'com a redução de 30%' : 'sem redução'}`,
      `CBS: ${brl(u.vCBS)} (${pct(u.efetCBS, 3)})`,
      `IBS: ${brl(u.vIBS)} (${pct(u.efetIBS, 3)})`,
      `Total: ${brl(u.total)} (${pct(u.efet, 2)})` + (u.de2026 ? ', valores de teste' : ` · a nota fecha em ${brl(u.base + u.total)}`),
      `NFS-e: CST ${c.cst} · cClassTrib ${c.cClassTrib}`,
      u.oficial ? `Alíquotas oficiais de ${st.ano}.` : (propria() ? 'Simulação com alíquotas informadas.'
        : (st.ano === 2027 ? 'Alíquotas de 2027: CBS conforme a Resolução do Senado nº 61/2026 e a LC 214/2025, art. 347; IBS conforme a LC 214/2025, art. 344.'
          : st.ano === 2028 ? 'Simulação com números de trabalho (a CBS de referência de 2028 ainda depende do Senado).'
          : 'Simulação com números de trabalho (a CBS de referência e o IBS de 2029 em diante ainda não têm ato oficial).')),
      'Regime regular (lucro presumido ou real, ou Simples Nacional com opção pelo regime regular).',
      location.href
    ];
    return linhas.join('\n');
  }
  async function copiar() {
    const txt = textoResumo(); if (!txt) return;
    let ok = false;
    try { await navigator.clipboard.writeText(txt); ok = true; } catch (e) {
      const ta = document.createElement('textarea'); ta.value = txt; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
      ta.remove();
    }
    el.avisoCopia.classList.toggle('falha', !ok);
    el.resumoManual.hidden = ok;
    if (ok) {
      el.avisoCopia.textContent = 'Resumo copiado, com o link desta conta.';
      setTimeout(() => { el.avisoCopia.textContent = ''; }, 4000);
    } else {
      el.avisoCopia.textContent = 'Não deu para copiar automaticamente. O resumo está logo abaixo: selecione e copie.';
      el.resumoManual.value = txt; el.resumoManual.focus(); el.resumoManual.select();
    }
  }
  let memoriaAberta = false;
  window.addEventListener('beforeprint', () => {
    const c = CLASSE[st.red];
    el.impressao.innerHTML = `<p><b>Honorários:</b> ${brl(st.valor)} · <b>Ano da nota:</b> ${st.ano} · <b>Serviço:</b> ${esc(NBS[st.nbs].curto)} (NBS ${fmtNbs(st.nbs)})</p>`
      + `<p><b>Redução de 30%:</b> ${st.red === '1' ? 'sim' : 'não'} · <b>Cliente:</b> ${esc(st.munNome || String(st.mun))} (${st.uf}) · <b>NFS-e:</b> CST ${c.cst}, cClassTrib ${c.cClassTrib}</p>`
      + `<p><b>Simulação gerada em</b> ${new Date().toLocaleString('pt-BR')} · ${esc(location.href)}</p>`;
    memoriaAberta = el.memDet.open; el.memDet.open = true;
  });
  window.addEventListener('afterprint', () => { el.memDet.open = memoriaAberta; });

  // ---------- eventos ----------
  el.valor.addEventListener('input', () => {
    const v = lerValor(el.valor.value);
    const valido = v > 0 && v <= 1e11;
    invalido(el.valor, !valido && el.valor.value.trim() !== '');
    st.valor = valido ? v : NaN;
    agendar();
  });
  el.valor.addEventListener('blur', () => { if (st.valor > 0) el.valor.value = valorCampo(st.valor); });
  el.valor.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); el.valor.blur(); agendar(true); } });
  el.form.addEventListener('submit', e => { e.preventDefault(); agendar(true); });

  el.anos.addEventListener('change', e => {
    if (e.target.name !== 'ano') return;
    st.ano = Number(e.target.value);
    st.aliqInvalida = false;              // o ano novo mostra as alíquotas dele (digitadas ou de trabalho)
    pintarAliquotas(); agendar(true);
  });
  el.servico.addEventListener('change', () => { st.nbs = el.servico.value; pintarServico(); agendar(true); });
  el.form.querySelectorAll('input[name="reducao"]').forEach(r => r.addEventListener('change', () => { st.red = r.value; agendar(true); }));

  function lerAliquotasDigitadas() {
    const a = { cbs: lerPct(el.aCbs.value), uf: lerPct(el.aUf.value), mun: lerPct(el.aMun.value) };
    [[el.aCbs, a.cbs], [el.aUf, a.uf], [el.aMun, a.mun]].forEach(([i, v]) => invalido(i, !Number.isFinite(v)));
    if (![a.cbs, a.uf, a.mun].every(Number.isFinite)) { st.aliqInvalida = true; cancelar(); vazio(MSG_ALIQ); return; }
    st.aliqInvalida = false;
    const p = premissa(st.ano);
    if (a.cbs === p.cbs && a.uf === p.uf && a.mun === p.mun) delete st.aliqPorAno[st.ano]; else st.aliqPorAno[st.ano] = a;
    el.restaurar.hidden = !propria();
    el.aliqResumo.textContent = propria() ? 'suas alíquotas' : st.ano === 2027 ? 'alíquotas de 2027' : 'números de trabalho';
    agendar();
  }
  [el.aCbs, el.aUf, el.aMun].forEach(i => {
    i.addEventListener('input', lerAliquotasDigitadas);
    i.addEventListener('blur', () => { const v = lerPct(i.value); if (Number.isFinite(v)) i.value = pctCampo(v); });
  });
  el.restaurar.addEventListener('click', () => { delete st.aliqPorAno[st.ano]; st.aliqInvalida = false; pintarAliquotas(); agendar(true); });
  // A7: tocar num campo seleciona o conteúdo, para digitar por cima
  [el.valor, el.aCbs, el.aUf, el.aMun, el.mun].forEach(i => {
    let marcar = false;   // o mouseup/toque logo depois do foco desfaria a seleção
    const selecionar = () => { try { i.setSelectionRange(0, i.value.length); } catch (e) { i.select(); } };
    i.addEventListener('focus', () => { marcar = true; setTimeout(() => { if (marcar) selecionar(); }, 0); });
    i.addEventListener('mouseup', e => { if (marcar) { e.preventDefault(); selecionar(); marcar = false; } });
    i.addEventListener('blur', () => { marcar = false; });
  });

  async function carregarMunicipios(uf, escolher) {
    const doEstado = UFS.find(x => x.sigla === uf);
    municipiosUF = doEstado ? doEstado.municipios.map(([codigo, nome]) => ({ codigo, nome })) : [];
    el.munLista.innerHTML = municipiosUF.map(m => `<option value="${esc(m.nome)}"></option>`).join('');
    const capital = () => municipiosUF.find(x => semAcento(x.nome) === semAcento(CAPITAIS[uf])) || municipiosUF[0];
    const m = escolher === 'capital' ? capital() : (municipiosUF.find(x => x.codigo === st.mun) || capital());
    const mudou = !!m && m.codigo !== st.mun;
    if (m) { st.mun = m.codigo; st.munNome = m.nome; el.mun.value = m.nome; invalido(el.mun, false); }
    pintarCliente();
    return mudou;
  }
  async function carregarUfs() {
    try {
      const r = await fetch('municipios.json?v=1');
      UFS = r.ok ? await r.json() : [];
      const ufs = UFS;
      const validas = ufs.filter(u => /^[A-Z]{2}$/.test(u.sigla) && u.sigla !== 'EX').sort((a, b) => a.sigla.localeCompare(b.sigla));
      if (validas.length) {
        el.uf.innerHTML = validas.map(u => `<option value="${u.sigla}" title="${esc(u.nome)}">${u.sigla}</option>`).join('');
        if (!validas.some(u => u.sigla === st.uf)) { st.uf = 'DF'; st.mun = 5300108; }
        el.uf.value = st.uf;
      }
    } catch (e) { /* o seletor fica com a UF atual */ }
  }
  el.uf.addEventListener('change', async () => { st.uf = el.uf.value; el.munAviso.textContent = ''; await carregarMunicipios(st.uf, 'capital'); agendar(true); });
  function escolherMunicipio(final) {
    const alvo = semAcento(el.mun.value);
    const m = municipiosUF.find(x => semAcento(x.nome) === alvo);
    if (m) {
      el.mun.removeAttribute('aria-invalid');
      if (m.codigo !== st.mun) { st.mun = m.codigo; st.munNome = m.nome; el.munAviso.textContent = ''; pintarCliente(); agendar(true); }
      if (final) el.mun.value = m.nome;
    } else if (final) {
      if (alvo && alvo !== semAcento(st.munNome)) el.munAviso.textContent = `Não achei esse município em ${st.uf}; a conta seguiu com ${st.munNome}. Para outro Estado, troque o Estado antes.`;
      el.mun.value = st.munNome; el.mun.removeAttribute('aria-invalid');
    } else if (alvo.length > 2) {
      el.mun.setAttribute('aria-invalid', 'true');
    }
  }
  el.mun.addEventListener('input', () => { el.munAviso.textContent = ''; escolherMunicipio(false); });
  el.mun.addEventListener('change', () => escolherMunicipio(true));
  el.mun.addEventListener('blur', () => escolherMunicipio(true));

  el.copiar.addEventListener('click', copiar);
  el.imprimir.addEventListener('click', () => window.print());
  el.tentar.addEventListener('click', () => { cache.clear(); agendar(true); });

  // ---------- início ----------
  pintarServico(); pintarAliquotas(); pintarCliente();
  agendar(true);
  carregarUfs().then(() => carregarMunicipios(st.uf, null)).then(mudou => { if (mudou) agendar(true); });
})();
