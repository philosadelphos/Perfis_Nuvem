/* Testes do ajuste sobre a nuvem: amostras sintéticas (o repositório é público e não leva
   amostras de obra). Se existir a pasta ../amostra_perfis, ao lado do repositório, corre
   também as amostras reais que lá estiverem. */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const raiz = path.join(__dirname, "..");
const ctx = { module: undefined };
vm.createContext(ctx);
for (const f of ["perfis.js", "perfis-u.js", "perfis-lt.js", "perfis-tubulares.js", "seccao.js", "identificar.js"]) {
  vm.runInContext(fs.readFileSync(path.join(raiz, "js", f), "utf8"), ctx, { filename: f });
}
// fora do contexto isolado, onde os cálculos correm dezenas de vezes mais devagar
const Identificar = ctx.Identificar, Nuvem = require(path.join(raiz, "js", "nuvem.js"));

let falhas = 0;
function ok(cond, nome) {
  if (cond) { console.log("  ok  " + nome); }
  else { falhas++; console.error("FALHA " + nome); }
}
function perto(a, b, tol) { return Math.abs(a - b) <= tol; }

// --- amostra sintética ----------------------------------------------------------
let semente = 12345;
function acaso() { semente = (semente * 1103515245 + 12345) % 2147483648; return semente / 2147483648; }
function ruido(s) { return s * Math.sqrt(-2 * Math.log(acaso() + 1e-12)) * Math.cos(2 * Math.PI * acaso()); }

// sequência à parte, para as normais não mudarem os pontos das outras amostras
let semente2 = 777;
function dNormal() { semente2 = (semente2 * 1103515245 + 12345) % 2147483648; return 0.3 * (semente2 / 2147483648 - 0.5); }

// faces: [u0, v0, u1, v1, pontos, lado para onde olha]; a peça tem «comp» mm, inclinação e azimute dados
function amostra(faces, comp, inclinacao, azimute, giro) {
  const r = Math.PI / 180, ci = Math.cos(inclinacao * r), si = Math.sin(inclinacao * r);
  const a = [ci * Math.cos(azimute * r), ci * Math.sin(azimute * r), si];
  const v0 = [-Math.sin(azimute * r), Math.cos(azimute * r), 0];
  const u0 = [a[1] * v0[2] - a[2] * v0[1], a[2] * v0[0] - a[0] * v0[2], a[0] * v0[1] - a[1] * v0[0]];
  const cg = Math.cos(giro * r), sg = Math.sin(giro * r);
  const u = u0.map((x, i) => x * cg + v0[i] * sg), v = u0.map((x, i) => -x * sg + v0[i] * cg);
  const pts = [];
  pts.normais = [];
  for (const f of faces) {
    const du = f[2] - f[0], dv = f[3] - f[1], m = Math.hypot(du, dv);
    for (let i = 0; i < f[4]; i++) {
      const t = acaso(), s = (acaso() - 0.5) * comp, e = ruido(0.8);
      const pu = f[0] + t * du + e * dv / m, pv = f[1] + t * dv - e * du / m;
      pts.push([0, 1, 2].map(k => (pu * u[k] + pv * v[k] + s * a[k]) / 1000));
      // f[5]: para que lado olha a face (1 ou −1), com a dispersão própria de uma normal medida
      const nu = (f[5] || 1) * dv / m + dNormal(), nv = -(f[5] || 1) * du / m + dNormal(), na = dNormal(), c = Math.hypot(nu, nv, na);
      pts.normais.push([0, 1, 2].map(k => (nu * u[k] + nv * v[k] + na * a[k]) / c));
    }
  }
  return pts;
}

// opcoes.normais: uma normal [x, y, z] por ponto, em campos extra, como faz o CloudCompare
function las(pts, opcoes) {
  opcoes = opcoes || {};
  const M = opcoes.normais, cab = 227 + (M ? 54 + 3 * 192 : 0), reg = 20 + (M ? 24 : 0), buf = new ArrayBuffer(cab + reg * pts.length), dv = new DataView(buf);
  const off = [-41234.5, 164321.25, 80];
  dv.setUint32(0, 0x4C415346, false); dv.setUint8(24, 1); dv.setUint8(25, 2);
  dv.setUint16(94, 227, true); dv.setUint32(96, cab, true);
  if (M) {
    const texto = (p, x) => [...x].forEach((c, i) => dv.setUint8(p + i, c.charCodeAt(0)));
    dv.setUint32(100, 1, true);
    texto(229, "LASF_Spec"); dv.setUint16(245, 4, true); dv.setUint16(247, 3 * 192, true);
    ["NormalX", "NormalY", "NormalZ"].forEach((x, k) => { dv.setUint8(281 + 192 * k + 2, 10); texto(281 + 192 * k + 4, x); });
    M.forEach((m, i) => m.forEach((x, k) => dv.setFloat64(cab + i * reg + 20 + 8 * k, x, true)));
  }
  dv.setUint8(104, opcoes.laz ? 0x80 : 0); dv.setUint16(105, reg, true);
  dv.setUint32(107, pts.length + (opcoes.aMais || 0), true);
  for (let k = 0; k < 3; k++) { dv.setFloat64(131 + 8 * k, 0.0001, true); dv.setFloat64(155 + 8 * k, off[k], true); }
  pts.forEach((p, i) => p.forEach((x, k) => dv.setInt32(cab + i * reg + 4 * k, Math.round(x / 0.0001), true)));
  return buf;
}
function analisar(buf) {
  return analisarPrep(Nuvem.preparar(Nuvem.lerLAS(buf)));
}
// a mesma sequência da página: se sair cantoneira, refaz-se com a orientação própria
function analisarPrep(prep, forcada) {
  let S = Nuvem.seccao(prep, {}, forcada), r = Nuvem.propor(S, forcada);
  if (!forcada && ["L", "CHS", "RET", "T", "LL"].includes(r.familia)) { S = Nuvem.seccao(prep, {}, r.familia); r = Nuvem.propor(S, r.familia); }
  const med = Nuvem.medir(r.linhas, r.familia), m = {};
  med.forEach(x => { m[x.chave] = x.valor; });
  return { prep, S, r, m, L: r.linhas, id: /CHS|RET/.test(r.familia) ? Identificar.identificar("TUBO", med, undefined, r.familia)
    : Identificar.identificar(r.familia, med) };
}
function erroDe(f) { try { f(); return ""; } catch (e) { return e.message; } }

// --- leitura ----------------------------------------------------------------------
console.log("Leitura de LAS");
let pts = amostra([[0, -50, 0, 50, 300]], 100, 0, 0, 0);
let nuvem = Nuvem.lerLAS(las(pts));
ok(nuvem.n === 300, "número de pontos");
ok(perto(nuvem.xyz[3] - nuvem.xyz[0], (pts[1][0] - pts[0][0]) * 1000, 0.11), "coordenadas em mm, com deslocamento grande no cabeçalho");
ok(/LAZ/.test(erroDe(() => Nuvem.lerLAS(las(pts, { laz: true })))), "LAZ recusado, com a razão");
ok(/incompleto/.test(erroDe(() => Nuvem.lerLAS(las(pts, { aMais: 50 })))), "ficheiro cortado recusado");
ok(/não é um LAS/.test(erroDe(() => Nuvem.lerLAS(new ArrayBuffer(500)))), "outro ficheiro recusado");
ok(/poucos pontos/.test(erroDe(() => Nuvem.preparar(Nuvem.lerLAS(las(pts.slice(0, 50)))))), "amostra com poucos pontos recusada");

// --- diagonal HEA 140 vista de baixo: face de fora em baixo, de dentro em cima --------
console.log("HEA 140 inclinado a 48°, visto de baixo (faces de dentro lidas 3 mm mais longe)");
// h = 133, tf = 8,5: face de dentro de cima a 66,5 − 8,5 = 58, lida a 61
const visto = [[-66.5, -70, -66.5, 70, 1800], [61, -70, 61, -16, 400], [61, 16, 61, 70, 400], [-30, 2.75, 45, 2.75, 250]];
let r = analisar(las(amostra(visto, 200, 48, 33, 7)));
ok(perto(r.S.inclinacao, 48, 0.3), "inclinação 48° (lida " + r.S.inclinacao.toFixed(2) + ")");
ok(r.r.familia === "IH", "família I/H");
ok(r.L.bf.ativa && !r.L.bd.ativa && r.L.cd.ativa && !r.L.cf.ativa, "em baixo a face de fora, em cima a de dentro");
ok(perto(r.m.hmtf, 127.5, 0.5), "h − tf 127,5 (lido " + (r.m.hmtf || 0).toFixed(1) + ")");
ok(perto(r.m.b, 140, 2.5), "b 140 (lido " + (r.m.b || 0).toFixed(1) + ")");
ok(r.id.compativeis.length > 0 && r.id.compativeis[0].des === "HEA 140", "HEA 140 em primeiro");

// --- montante HEA 100 com as quatro faces -----------------------------------------------
console.log("HEA 100 vertical, com as duas faces de cada banzo (tf lido 5 mm)");
r = analisar(las(amostra([[48, -50, 48, 50, 500], [43, -50, 43, -14, 150], [43, 14, 43, 50, 150],
  [-48, -50, -48, 50, 500], [-43, -50, -43, -14, 150], [-43, 14, -43, 50, 150], [-30, 0, 30, 0, 400]], 150, 90, 0, 21)));
ok(perto(r.S.inclinacao, 90, 0.5), "inclinação 90° (lida " + r.S.inclinacao.toFixed(2) + ")");
ok(perto(r.m.h, 96, 0.5), "h 96 (lido " + (r.m.h || 0).toFixed(1) + ")");
ok(perto(r.m.tff, 5, 0.7), "tf entre faces 5 (lido " + (r.m.tff || 0).toFixed(1) + ")");
ok(r.id.compativeis.length > 0 && r.id.compativeis[0].des === "HEA 100", "HEA 100 em primeiro, apesar do tf curto");

// --- U -----------------------------------------------------------------------------------
console.log("UPE 120 horizontal");
r = analisar(las(amostra([[60, 0, 60, 60, 400], [-60, 0, -60, 60, 400], [52, 17, 52, 60, 150], [-52, 17, -52, 60, 150],
  [-60, 0, 60, 0, 700], [-40, 5, 40, 5, 200]], 150, 0, 70, 0)));
ok(r.r.familia === "U", "família U");
ok(perto(r.m.h, 120, 0.5) && perto(r.m.b, 60, 2), "h 120 e b 60 (lidos " + (r.m.h || 0).toFixed(1) + " e " + (r.m.b || 0).toFixed(1) + ")");
ok(perto(r.m.tw, 5, 0.7), "tw 5 (lido " + (r.m.tw || 0).toFixed(1) + ")");
ok(r.id.compativeis.some(c => c.des === "UPE 120"), "UPE 120 compatível");

// --- cantoneiras ---------------------------------------------------------------------------
console.log("Cantoneiras");
const tem = (r, des) => r.id.compativeis.some(c => c.des === des);
const lido = r => Object.keys(r.m).map(k => k + " " + r.m[k].toFixed(1)).join(", ");
// L 80×80×8, com as duas faces de uma aba e só a de fora da outra
r = analisar(las(amostra([[0, 0, 80, 0, 900], [18, 8, 80, 8, 500], [0, 0, 0, 80, 900]], 200, 30, 50, 0)));
ok(r.r.familia === "L", "80×80×8 a 30°: família L");
ok(perto(r.S.inclinacao, 30, 0.5), "inclinação 30° (lida " + r.S.inclinacao.toFixed(2) + ")");
ok(perto(r.m.amaior, 80, 2) && perto(r.m.amenor, 80, 2) && perto(r.m.t, 8, 0.7), "abas 80 e 80, t 8 (" + lido(r) + ")");
ok(tem(r, "L 80×80×8"), "L 80×80×8 compatível");
// abas desiguais, só as faces de fora
r = analisar(las(amostra([[0, 0, 100, 0, 900], [0, 0, 0, 75, 700]], 200, 0, 20, 0)));
ok(r.r.familia === "L" && perto(r.m.amaior, 100, 2) && perto(r.m.amenor, 75, 2) && r.m.t === undefined,
  "100×75 só com faces de fora: sem espessura (" + lido(r) + ")");
ok(r.L.hf.ativa && r.L.vf.ativa && !r.L.hd.ativa && !r.L.vd.ativa, "as duas faces vistas são as de fora");
ok(r.r.avisos.some(a => /não traz normais/.test(a)), "sem normais no ficheiro, avisa que não confirma o lado das faces");
// L 80×80×8 vista só por dentro: as duas faces a 8 mm do canto. Aba deitada em u, com as abas para + (+v e +u)
const dentro80 = [[8, 8, 8, 80, 900, 1], [8, 8, 80, 8, 900, -1]];
const fora80 = [[0, 0, 0, 80, 900, -1], [0, 0, 80, 0, 900, 1]];
function comNormais(faces, muda, inc) {
  const p = amostra(faces, 200, inc === undefined ? 30 : inc, 50, 0);
  return analisar(las(p, { normais: muda ? p.normais.map(muda) : p.normais }));
}
r = comNormais(dentro80);
ok(r.L.hd.ativa && r.L.vd.ativa && !r.L.hf.ativa && !r.L.vf.ativa, "com normais, as duas faces vistas são as de dentro");
ok(perto(r.m.amaiord, 72, 1) && perto(r.m.amenord, 72, 1) && r.m.amaior === undefined, "mede-se a aba menos a espessura: 72 (" + lido(r) + ")");
ok(tem(r, "L 80×80×8") && !tem(r, "L 70×70×7") && !r.r.avisos.some(a => /confirmar|tubo/.test(a)), "L 80×80×8 compatível, L 70×70×7 não, e não se lembra o tubo");
r = comNormais(fora80);
ok(r.L.hf.ativa && r.L.vf.ativa && perto(r.m.amaior, 80, 1) && tem(r, "L 80×80×8"), "as de fora, com normais (" + lido(r) + ")");
// uma de dentro e a outra de fora, vistas de lados diferentes
r = comNormais([[8, 8, 8, 80, 900, 1], [0, 0, 80, 0, 900, 1]]);
ok(perto(r.m.amaior, 80, 1) && perto(r.m.amenord, 72, 1) && tem(r, "L 80×80×8"), "uma face de cada (" + lido(r) + ")");
// normais todas viradas para cima por convenção, não para o scanner: não se usam
r = comNormais(dentro80, n => n[2] < 0 ? n.map(x => -x) : n);
ok(r.prep.nuvem.nor === null && r.r.avisos.some(a => /não traz normais/.test(a)), "normais orientadas por convenção: ignoradas, com aviso");
// recortar não perde as normais
r = comNormais(dentro80);
ok(Nuvem.recortar(r.prep, r.S, -500, 500, -500, 500).nuvem.nor.length === 3 * r.prep.nuvem.n, "o recorte guarda as normais");
// uma aba quase tapada: a ponta fica desligada
r = comNormais([[0, 0, 0, 80, 900, -1], [0, 0, 50, 0, 45, 1]]);
const pontas = ["ph", "pv"].filter(k => r.L[k].ativa);
ok(r.r.familia === "L" && pontas.length === 1 && r.r.avisos.some(a => /tem só/.test(a)) && tem(r, "L 80×80×8"),
  "aba com poucos pontos: ponta desligada, com aviso (" + lido(r) + ")");
// encostada a um banzo largo: o recorte tem de isolar a cantoneira
const comBanzo = [[0, 0, 80, 0, 900], [0, 0, 0, 80, 900], [18, 8, 80, 8, 400], [110, -100, 110, 120, 2500]];
let todo = Nuvem.preparar(Nuvem.lerLAS(las(amostra(comBanzo, 200, 0, 20, 0))));
let sc = Nuvem.seccao(todo, {}, "L");
const alto = Nuvem.picos(Array.from(sc.u).filter((x, i) => sc.cu[i] > 0.8), 0.1).reduce((a, b) => b.n > a.n ? b : a).pos;
const deCima = alto > 0;
r = analisarPrep(Nuvem.recortar(todo, sc, deCima ? -400 : alto + 8, deCima ? alto - 8 : 400, -400, 400));
ok(r.prep.nuvem.n < todo.nuvem.n - 2000, "recorte: ficam " + r.prep.nuvem.n + " de " + todo.nuvem.n + " pontos");
ok(r.r.familia === "L" && perto(r.m.amaior, 80, 2) && perto(r.m.amenor, 80, 2) && perto(r.m.t, 8, 0.7),
  "depois do recorte: abas 80 e t 8 (" + lido(r) + ")");
ok(/poucos pontos/.test(erroDe(() => Nuvem.recortar(todo, sc, 0, 1, 0, 1))), "recorte quase vazio recusado");

// --- tubos ---------------------------------------------------------------------------------
console.log("Tubos");
// arco de circunferência em troços de 5°, [u, v] a partir do centro
function arco(uc, vc, raio, de, ate, n) {
  const out = [], r = Math.PI / 180;
  for (let g = de; g < ate; g += 5) out.push([uc + raio * Math.sin(g * r), vc + raio * Math.cos(g * r),
    uc + raio * Math.sin((g + 5) * r), vc + raio * Math.cos((g + 5) * r), n]);
  return out;
}
r = analisar(las(amostra(arco(0, 0, 84.15, 0, 200, 60), 200, 35, 70, 0)));
ok(r.r.familia === "CHS" && perto(r.m.dmaior, 168.3, 0.7), "CHS 168,3 visto em 200°, a 35° (D " + (r.m.dmaior || 0).toFixed(1) + ")");
ok(perto(r.S.inclinacao, 35, 0.3), "inclinação 35° (lida " + r.S.inclinacao.toFixed(2) + ")");
ok(r.L.di.arco >= 180 && r.L.di.arco <= 215, "arco visto " + r.L.di.arco + "°");
ok(r.id.compativeis[0].des === "CHS 168,3", "CHS 168,3 em primeiro");
r = analisar(las(amostra(arco(0, 0, 70, 0, 100, 60), 200, 0, 10, 0)));
ok(r.r.familia === "CHS" && r.r.avisos.some(a => /circunferência/.test(a)), "com 100° de arco, avisa que o diâmetro é pouco seguro");
// à mão: um círculo largado perto volta a encostar
let LC = { ou: { pos: r.L.ou.pos + 2 }, ov: { pos: r.L.ov.pos - 2 }, di: { pos: r.L.di.pos + 3 } };
let cc = Nuvem.encostarCirculo(r.S, LC);
ok(cc && perto(2 * cc.r, r.L.di.pos, 0.5), "largado a 3 mm, o círculo volta ao sítio");
// SHS 100 com cantos de raio 10
const cantos = (m, raio, quais) => [].concat(...quais.map(q => arco((m - raio) * (q < 2 ? 1 : -1), (m - raio) * (q === 0 || q === 3 ? 1 : -1), raio, q * 90, q * 90 + 90, 12)));
r = analisar(las(amostra([[50, -40, 50, 40, 500], [-50, -40, -50, 40, 500], [-40, 50, 40, 50, 500], [-40, -50, 40, -50, 500]]
  .concat(cantos(50, 10, [0, 1, 2, 3])), 200, 90, 0, 12)));
ok(r.r.familia === "RET" && perto(r.m.dmaior, 100, 0.6) && perto(r.m.dmenor, 100, 0.6), "SHS 100 visto dos quatro lados (" + lido(r) + ")");
ok(r.id.compativeis[0].des === "SHS 100×100", "SHS 100×100 em primeiro");
// só duas paredes: reconhece-se à mão, e as leituras são mínimos
const doisLados = las(amostra([[50, -40, 50, 40, 600], [-40, 50, 40, 50, 600]].concat(cantos(50, 10, [0])), 200, 0, 0, 0));
r = analisar(doisLados);
ok(r.r.familia === "L" && r.r.avisos.some(a => /tubo/.test(a)), "só com duas paredes parece uma cantoneira: a página lembra o tubo");
r = analisarPrep(Nuvem.preparar(Nuvem.lerLAS(doisLados)), "RET");
ok(r.m.dmaiorm > 85 && r.m.dmaiorm <= 101 && r.m.dmenorm > 85, "como tubo, duas leituras mínimas (" + lido(r) + ")");
ok(r.id.compativeis.some(c => c.des === "SHS 100×100"), "SHS 100×100 compatível");

// --- T e cantoneiras duplas -----------------------------------------------------------------
console.log("T e cantoneiras duplas");
// T 50: aba por fora e por dentro, as duas faces da alma
const T50 = [[0, -25, 0, 25, 700], [6, 9, 6, 25, 300], [6, -25, 6, -9, 300], [12, 3, 50, 3, 600], [12, -3, 50, -3, 600]];
[0, 25, 90].forEach(giro => {
  r = analisar(las(amostra(T50, 200, 10, 30, giro)));
  ok(r.r.familia === "T" && perto(r.m.hponta, 50, 1.5) && perto(r.m.b, 50, 1.5) && perto(r.m.tw, 6, 0.7) && perto(r.m.t, 6, 0.7),
    "T 50 rodado " + giro + "° (" + r.r.familia + ": " + lido(r) + ")");
  ok(r.id.compativeis[0].des === "T 50", "T 50 em primeiro");
});
// o mesmo, visto só de um lado: mede-se a saliência
r = analisarPrep(Nuvem.preparar(Nuvem.lerLAS(las(amostra([T50[0], T50[1], T50[3]], 200, 0, 30, 0)))), "T");
ok(r.m.hponta > 47 && tem(r, "T 50") && r.m.tw === undefined, "T 50 sem um dos lados da alma: T 50 compatível (" + lido(r) + ")");
// 2 L 50×50×5 com chapa de 8 mm: as abas salientes por fora, com a folga a meio
const duas = [[0, 4, 0, 54, 700], [0, -54, 0, -4, 700], [5, 16, 5, 54, 300], [5, -54, 5, -16, 300], [12, 9, 50, 9, 600], [12, -9, 50, -9, 600]];
r = analisar(las(amostra(duas, 200, 45, 30, 0)));
ok(r.r.familia === "LL" && perto(r.m.junta, 50, 1.5) && perto(r.m.sal, 45, 1.5) && perto(r.m.esp2, 18, 0.8) && perto(r.m.t, 5, 0.7),
  "2 L 50×50×5 com folga de 8 (" + r.r.familia + ": " + lido(r) + ")");
ok(r.id.compativeis[0].des === "2 L 50×50×5", "2 L 50×50×5 em primeiro");
ok(perto(r.id.compativeis[0].area, 2 * Identificar.area("L 50×50×5"), 0.001), "a área é a das duas");

// --- medições e contorno ------------------------------------------------------------------
console.log("Medições e contorno");
const L = {};
Nuvem.LINHAS.forEach(k => { L[k] = { pos: 0, ativa: false }; });
L.cd = { pos: 60, ativa: true }; L.bf = { pos: -67, ativa: true };
ok(Nuvem.medir(L).length === 1 && Nuvem.medir(L)[0].chave === "hmtf", "uma face de fora e uma de dentro: h − tf");
L.cf = { pos: 66, ativa: true };
ok(Nuvem.medir(L).map(x => x.chave).join() === "h,tff", "com h e tf, h − tf não se repete");
function areaDe(p) {
  return Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 200;
}
const cat = (fam, des) => Identificar.identificar(fam, []).compativeis.find(c => c.des === des).dims;
ok(perto(areaDe(Nuvem.contorno("IH", cat("IH", "HEA 140"))), 31.4, 0.2), "contorno do HEA 140: 31,4 cm²");
ok(perto(areaDe(Nuvem.contorno("U", cat("U", "UPE 120"))), 15.4, 0.2), "contorno do UPE 120: 15,4 cm²");
ok(perto(areaDe(Nuvem.contorno("U", cat("U", "UPN 120"))), 17.0, 0.3), "contorno do UPN 120: 17,0 cm²");

ok(perto(areaDe(Nuvem.contorno("L", { ah: 80, av: 80, t: 8, r: 10 })), 12.3, 0.2), "contorno do L 80×80×8: 12,3 cm²");
ok(perto(cat("L", "L 80×80×8").r, 10, 0.1), "raio do L 80×80×8 vem do catálogo");
// UPN 120 com uma face de fora e outra de dentro tomadas ambas por faces de fora
const M = {};
Nuvem.LINHAS.forEach(k => { M[k] = { pos: 0, ativa: false }; });
M.cf = { pos: 56, ativa: true }; M.bf = { pos: -55.7, ativa: true };
ok(!Identificar.identificar("U", Nuvem.medir(M)).compativeis.length, "U com 111,7 entre «faces de fora»: nenhum perfil");
const hip = Nuvem.hipoteses(M, "U").map(h => Identificar.identificar("U", Nuvem.medir(h.linhas)).compativeis.map(c => c.des));
ok(hip.length === 3 && hip[0].includes("UPN 120") && hip[1].includes("UPN 120") && hip[2].includes("UPN 120"), "trocar uma das faces, ou as duas, dá UPN 120");
ok(M.cf.ativa && !M.cd.ativa, "as hipóteses não mexem nas linhas originais");

// --- amostras reais, só neste computador ------------------------------------------------------
const pasta = path.join(raiz, "..", "amostra_perfis");
const esperadas = {
  "banzo_inferior.las": r => r.r.familia === "IH" && perto(r.m.hmtf, 164, 1),
  "banzo_superior.las": r => r.r.familia === "IH" && perto(r.m.hmtf, 164, 1),
  "diagonal.las": r => r.r.familia === "U" && perto(r.m.h, 119, 2) && perto(r.S.inclinacao, 47, 0.5),
  "montante.las": r => r.r.familia === "U" && perto(r.m.h, 119, 2) && r.S.inclinacao > 89
};
// as amostras podem estar arrumadas em subpastas: procuram-se pelo nome
const sitio = {};
(function ver(d) {
  if (!fs.existsSync(d)) return;
  fs.readdirSync(d, { withFileTypes: true }).forEach(x => {
    if (x.isDirectory()) ver(path.join(d, x.name)); else if (/\.las$/i.test(x.name)) sitio[x.name] = path.join(d, x.name);
  });
})(pasta);
const nomesReais = Object.keys(sitio).sort();
const lerReal = f => { const b = fs.readFileSync(sitio[f]); return Nuvem.lerLAS(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const ha = Object.keys(esperadas).filter(f => sitio[f]);
if (ha.length) {
  console.log("Amostras reais");
  ha.forEach(f => {
    const r = analisarPrep(Nuvem.preparar(lerReal(f)));
    ok(esperadas[f](r), f + ": " + Object.keys(r.m).map(k => k + " " + r.m[k].toFixed(1)).join(", "));
  });
  // cruzes de cobertura em L 80, vistas por fora, por dentro e uma face de cada: [nome, medições]
  [["contraventamento.las", "amaior"], ["contraventamento_2.las", "amaiord,amenord"], ["contraventamento_2_1.las", "amaior,amenord"]].forEach(x => {
    if (!sitio[x[0]]) return;
    const r = analisarPrep(Nuvem.preparar(lerReal(x[0])));
    ok(r.r.familia === "L" && Object.keys(r.m).join() === x[1] && tem(r, "L 80×80×7") && tem(r, "L 80×80×8"),
      x[0] + ": L 80 compatível (" + lido(r) + ")");
  });
  // tubos redondos de 139,7 e 168,3 mm: [filtro, diâmetro, folga]
  [[/^CHS139/, 139.7, 5], [/^CHS168/, 168.3, 2]].forEach(x => {
    nomesReais.filter(f => x[0].test(f)).forEach(f => {
      const r = analisarPrep(Nuvem.preparar(lerReal(f)));
      ok(r.r.familia === "CHS" && perto(r.m.dmaior, x[1], x[2]), f + ": " + r.r.familia + " " + lido(r) + ", arco " + (r.L.di || {}).arco + "°");
    });
  });
  // com peças vizinhas, recortadas [u0, u1, v0, v1]; perfis confirmados pelo Pedro
  [["pilar.las", -80, 105, -95, 82, "HEA 180"], ["madre.las", -125, 80, -115, 88, "HEA 200"]].forEach(x => {
    if (!sitio[x[0]]) return;
    const p = Nuvem.preparar(lerReal(x[0]));
    const r = analisarPrep(Nuvem.recortar(p, Nuvem.seccao(p), x[1], x[2], x[3], x[4]));
    ok(tem(r, x[5]), x[0] + " recortada: " + x[5] + " compatível (" + lido(r) + ")");
  });
  // cantoneiras duplas 25×25×3 com as duas abas encostadas à vista
  ["3", "4", "5"].forEach(i => {
    const f = "2L25x25x3_MONT_" + i + ".las";
    if (!sitio[f]) return;
    const r = analisarPrep(Nuvem.preparar(lerReal(f)));
    ok(r.r.familia === "LL" && r.id.compativeis[0].des === "2 L 25×25×3", f + ": " + r.r.familia + " " + lido(r));
  });
  // banzos T 45 com a alma ao alto, uma face dela e meia aba à vista; a família escolhe-se à mão
  ["2", "3", "4"].forEach(i => {
    const f = "T45x45x5.5_" + i + ".las";
    if (!sitio[f]) return;
    const r = analisarPrep(Nuvem.preparar(lerReal(f)), "T");
    ok(perto(r.m.hponta, 45, 2) && tem(r, "T 45"), f + ": " + lido(r));
  });
  // extraídas de peças com perfil já decidido: [filtro, família, aba maior entre, perfil]
  [[/^L60x60_/, 55, 70], [/^L40x40/, 33, 41]].forEach(x => {
    nomesReais.filter(f => x[0].test(f)).forEach(f => {
      const r = analisarPrep(Nuvem.preparar(lerReal(f)));
      const maior = r.m.amaior || r.m.amaiord;    // conforme a face donde se mede
      ok(r.r.familia === "L" && maior >= x[1] && maior <= x[2], f + ": " + r.r.familia + " " + lido(r));
    });
  });
} else console.log("Amostras reais: pasta ausente, não corridas");

console.log(falhas ? "\n" + falhas + " FALHAS" : "\nTudo bem: testes todos passaram.");
process.exit(falhas ? 1 : 0);
