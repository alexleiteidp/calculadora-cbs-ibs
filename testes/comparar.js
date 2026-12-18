// Compara motor.js com o motor da Receita Federal. Uso: node testes/comparar.js <endereço da API>
// Ex.: node testes/comparar.js https://calculadora.alexanderleite.com.br/api/calculadora
const { calcular } = require('../motor.js');
const A = process.argv[2]; if (!A) { console.error('Informe o endereço da API.'); process.exit(2); }
let semente = 2027; const rnd = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
const NBS = ['113012000', '113011000', '113013000', '114011000'], LOC = [[5300108, 'DF'], [3550308, 'SP'], [3304557, 'RJ'], [2927408, 'BA'], [1302603, 'AM'], [4314902, 'RS']];
const padrao = ano => { if (ano === 2026) return null; if (ano <= 2028) return { cbs: 10.4, ibsEstadual: 0.05, ibsMunicipal: 0.05 };
  const m = Math.round(18.7 * { 2029: .1, 2030: .2, 2031: .3, 2032: .4, 2033: 1 }[ano] / 2 * 1e4) / 1e4; return { cbs: 10.5, ibsEstadual: m, ibsMunicipal: m }; };
const casos = [];
const add = (v, ano, red, al, k = casos.length) => { const [municipio, uf] = LOC[k % LOC.length];
  const i = { numero: 1, nbs: NBS[0], cst: red ? '200' : '000', cClassTrib: red ? '200052' : '000001', baseCalculo: v }; if (al) i.aliquotasNominais = al;
  casos.push({ id: 't' + k, versao: '1.0.0', dhFatoGerador: `${ano}-06-15T12:00:00-03:00`, municipio, uf, itens: [i] }); };
for (let ano = 2026; ano <= 2033; ano++) for (const red of [1, 0]) {
  for (const v of [10000, 0.01, 0.07, 333.33, 1234567.89, 50000000]) add(v, ano, red, padrao(ano));
  for (let k = 0; k < 10; k++) add(Math.round(rnd() * 10 ** (3 + Math.floor(rnd() * 6))) / 100 + 0.01 > 0 ? Number((Math.round(rnd() * 10 ** (3 + Math.floor(rnd() * 6))) / 100 + 0.01).toFixed(2)) : 1, ano, red, padrao(ano));
}
for (let k = 0; k < 80; k++) { const t = () => Math.round(rnd() * 3e5) / 1e4; add(Number((rnd() * 50000 + 1).toFixed(2)), 2027 + k % 7, k % 2, { cbs: t(), ibsEstadual: t(), ibsMunicipal: t() }); }
// meio centavo exato
for (const v of [1, 3, 5, 7, 9, 11, 101, 201]) add(v, 2027, 0, { cbs: 0.5, ibsEstadual: 1.5, ibsMunicipal: 2.5 });
for (const v of [50, 150, 250, 350, 1050]) add(v, 2027, 1, { cbs: 0.1, ibsEstadual: 0.3, ibsMunicipal: 10.1 });
for (const a of [{ cbs: 0, ibsEstadual: 0, ibsMunicipal: 0 }, { cbs: 100, ibsEstadual: 100, ibsMunicipal: 100 }, { cbs: 8.12345, ibsEstadual: 1.00005, ibsMunicipal: 0.00001 }]) for (const r of [1, 0]) add(999.99, 2030, r, a);
const ordena = o => JSON.stringify(o, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v);
(async () => {
  let i = 0, ruim = 0, falha = 0;
  const um = async () => { while (i < casos.length) { const op = casos[i++];
    const r = await fetch(A + '/observabilidade/regime-geral', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(op) });
    const d = await r.json().catch(() => null), it = op.itens[0];
    if (!r.ok || !d.objetos || !d.objetos[0].tribCalc) { falha++; if (!calcular(op).objetos[0].erros) ruim++; console.log('RECUSADO', it.baseCalculo, JSON.stringify(it.aliquotasNominais), JSON.stringify(d).slice(0, 250)); continue; }
    const a = ordena(d.objetos[0].tribCalc.IBSCBS) + d.objetos[0].estadoItem, n = calcular(op).objetos[0], b = ordena(n.tribCalc.IBSCBS) + n.estadoItem;
    if (a !== b) { ruim++; if (ruim < 8) console.log('DIFERE', op.dhFatoGerador.slice(0, 4), it.baseCalculo, JSON.stringify(it.aliquotasNominais), '\n R', a, '\n N', b); } } };
  await Promise.all([um(), um(), um(), um()]);
  console.log(`${casos.length} notas: ${casos.length - ruim - falha} idênticas, ${ruim} diferentes, ${falha} recusadas por ambos (mais de 4 casas decimais)`);
  process.exit(ruim ? 1 : 0);
})();
