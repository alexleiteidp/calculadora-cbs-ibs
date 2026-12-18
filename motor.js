/* Conta da CBS e do IBS no navegador · Alexander Andrade Leite
   Reproduz, para uma nota de serviço no regime regular, a conta da Calculadora de Tributos da
   Receita Federal (ReceitaFederal/calculadora-rtc-regime-regular) e devolve a resposta no mesmo formato.
   Usa números inteiros, sem erro de ponto flutuante. Testes: testes/comparar.js. */
(function (raiz) {
  'use strict';
  // "10.4" -> { n: 104n, c: 1 }, isto é, n / 10^c
  function dec(x) {
    let s = String(x);
    if (/e/i.test(s)) s = Number(x).toFixed(12);
    const [i, f = ''] = s.split('.');
    return { n: BigInt(i + f), c: f.length };
  }
  // arredonda n / 10^c para "casas" decimais, meio para o algarismo par (como no motor oficial)
  function arredondar(n, c, casas) {
    if (c <= casas) return n * 10n ** BigInt(casas - c);
    const d = 10n ** BigInt(c - casas);
    const q = n / d, r2 = (n % d) * 2n;
    return r2 > d || (r2 === d && q % 2n === 1n) ? q + 1n : q;
  }
  function texto(n, casas) {
    const s = String(n).padStart(casas + 1, '0');
    return s.slice(0, -casas) + '.' + s.slice(-casas);
  }
  const doisOuMais = t => t.replace(/(\.\d\d\d*?)0+$/, '$1');   // "10.4000" -> "10.40"; "0.0350" -> "0.035"

  function tributo(base, aliquota, reduzida, campoP, campoV) {
    const a = dec(aliquota);
    const ef = reduzida ? { n: a.n * 7n, c: a.c + 1 } : a;
    const centavos = arredondar(base.n * ef.n, base.c + ef.c + 2, 2);
    const g = { [campoP]: doisOuMais(texto(arredondar(a.n, a.c, 4), 4)) };
    if (reduzida) g.gRed = { pRedAliq: '30.00', pAliqEfet: doisOuMais(texto(arredondar(ef.n, ef.c, 4), 4)) };
    g[campoV] = texto(centavos, 2);
    g.memoriaCalculo = `Operação de consumo com enquadramento legal em ${reduzida ? 'Art. 127, I a XVIII' : 'LC 214/2025'}, tributada conforme `
      + `${reduzida ? 'Alíquota reduzida em 30%' : 'Tributação integral'}. A base de cálculo utilizada é de R$ ${texto(arredondar(base.n, base.c, 8), 8)}, `
      + `com alíquota de ${texto(arredondar(a.n, a.c, 6), 6)}%`
      + (reduzida ? ', sendo que esse regime define uma redução de 30.000000% na alíquota.' : '.');
    return { g, exato: { n: base.n * ef.n, c: base.c + ef.c + 2 } };
  }

  // o IBS total é arredondado depois da soma: pode diferir 1 centavo da soma das parcelas, como no motor oficial
  function somarIBS(x, y) {
    const c = Math.max(x.c, y.c);
    return texto(arredondar(x.n * 10n ** BigInt(c - x.c) + y.n * 10n ** BigInt(c - y.c), c, 2), 2);
  }

  function calcular(op) {
    const item = op.itens[0], ano = Number(op.dhFatoGerador.slice(0, 4));
    if (item.aliquotasNominais && Object.values(item.aliquotasNominais).some(v => dec(v).c > 4)) {
      return { objetos: [{ nObj: 1, estadoItem: 'INCONSISTENCIA_ENTRADA', erros: [{ title: 'use no máximo quatro casas decimais nas alíquotas.' }] }] };
    }
    // 2026, ano de teste: CBS de 0,9% e IBS estadual de 0,1% (LC 214/2025, arts. 343 e 346)
    const a = item.aliquotasNominais || { cbs: 0.9, ibsEstadual: 0.1, ibsMunicipal: 0 };
    const reduzida = item.cst === '200', base = dec(item.baseCalculo);
    const cbs = tributo(base, a.cbs, reduzida, 'pCBS', 'vCBS');
    const uf = tributo(base, a.ibsEstadual, reduzida, 'pIBSUF', 'vIBSUF');
    const mun = tributo(base, a.ibsMunicipal, reduzida, 'pIBSMun', 'vIBSMun');
    return { objetos: [{ nObj: 1, estadoItem: ano === 2026 ? 'CALCULADO' : 'CALCULO_SIMULADO', tribCalc: { IBSCBS: {
      CST: item.cst, cClassTrib: item.cClassTrib,
      gIBSCBS: { vBC: texto(arredondar(base.n, base.c, 2), 2), gIBSUF: uf.g, gIBSMun: mun.g, vIBS: somarIBS(uf.exato, mun.exato), gCBS: cbs.g }
    } } }] };
  }
  const API = { calcular };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else raiz.MotorLocal = API;
})(typeof self !== 'undefined' ? self : this);
