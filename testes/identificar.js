/* Testes da lógica de identificação, com os casos reais das duas obras de calibração. */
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
const Identificar = ctx.Identificar;

let falhas = 0;
function ok(cond, nome) {
  if (cond) { console.log("  ok  " + nome); }
  else { falhas++; console.error("FALHA " + nome); }
}
function nomes(r) { return r.compativeis.map(c => c.des); }

// --- correção de inclinação --------------------------------------------------
console.log("Correção de inclinação");
ok(Math.abs(Identificar.corrigir(100, "horiz", 90).valor - 100) < 1e-9,
   "peça vertical, medição horizontal: sem correção");
ok(Math.abs(Identificar.corrigir(100, "vert", 0).valor - 100) < 1e-9,
   "peça horizontal, medição vertical: sem correção");
ok(Math.abs(Identificar.corrigir(180, "horiz", 45).valor - 180 * Math.SQRT1_2) < 1e-9,
   "45°, horizontal: × sin 45°");
ok(Math.abs(Identificar.corrigir(130, "vert", 30).valor - 130 * Math.cos(Math.PI / 6)) < 1e-9,
   "30°, vertical: × cos 30°");
ok(Identificar.corrigir(100, "horiz", 2).erro !== undefined,
   "peça quase horizontal medida na horizontal: erro");
ok(Identificar.corrigir(100, "vert", 88).erro !== undefined,
   "peça quase vertical medida na vertical: erro");

// --- obra 2: banzos/madres ---------------------------------------------------
console.log("Obra 2 — banzos e madres (HEA 140 real)");
let r = Identificar.identificar("IH", [{ chave: "hmtf", valor: 127.2 }]);
let n = nomes(r);
ok(n.includes("HEA 140"), "h−tf 127,2: HEA 140 compatível");
ok(n.includes("HEB 140"), "h−tf 127,2: HEB 140 ainda compatível (não separa)");
ok(!n.includes("HEB 120"), "h−tf 127,2: HEB 120 excluído (109)");
ok(r.sugestao !== null, "com empate, sugere nova medição");

r = Identificar.identificar("IH", [{ chave: "hmtf", valor: 127.2 }, { chave: "tf", valor: 8.8 }]);
n = nomes(r);
ok(n.includes("HEA 140") && !n.includes("HEB 140"),
   "h−tf + tf 8,8: fica HEA 140, sai HEB 140 (tf 12)");

r = Identificar.identificar("IH", [{ chave: "h", valor: 136.1 }, { chave: "tf", valor: 8.8 }]);
n = nomes(r);
ok(n.includes("HEA 140") && !n.includes("HEB 120"),
   "h ao painel 136,1 + tf 8,8: HEA 140, sem HEB 120");

// montantes: faces de fora, sem desvio
r = Identificar.identificar("IH", [{ chave: "h", valor: 96.1 }]);
n = nomes(r);
ok(n.includes("HEA 100"), "montante h 96,1 (faces de fora): HEA 100");
ok(!n.includes("HEB 100"), "montante h 96,1: HEB 100 (100) fora da janela ±3,5");

// --- obra 2: pilares -----------------------------------------------------------
console.log("Obra 2 — pilares (HEB 280 real)");
r = Identificar.identificar("IH", [{ chave: "hmtf", valor: 265.4 }]);
n = nomes(r);
ok(n.includes("HEB 280"), "h−tf 265,4: HEB 280 compatível (262)");
ok(!n.includes("HEB 260"), "h−tf 265,4: HEB 260 excluído (242,5)");
ok(!n.includes("HEA 280"), "h−tf 265,4: HEA 280 excluído (257)");

r = Identificar.identificar("IH", [{ chave: "hmtf", valor: 265.4 }, { chave: "b", valor: 263 }]);
n = nomes(r);
ok(n.length === 1 && n[0] === "HEB 280", "h−tf 265,4 + largura minorante 263: só HEB 280");

// largura minorante: 263 lidos excluem b = 260, aceitam b = 280
r = Identificar.identificar("IH", [{ chave: "b", valor: 263 }]);
ok(!nomes(r).includes("HEB 260") && nomes(r).includes("HEB 280"),
   "largura 263 sozinha: exclui b 260, aceita b 280");

// --- obra 1: pilares HEA 220 conhecidos ----------------------------------
console.log("Obra 1 — pilares (HEA 220 real)");
r = Identificar.identificar("IH", [{ chave: "hmtf", valor: 203 }]);
n = nomes(r);
ok(n.includes("HEA 220") && n.includes("HEB 220"),
   "h−tf 203: HEA 220 (199) e HEB 220 (204) compatíveis");
r = Identificar.identificar("IH", [{ chave: "hmtf", valor: 203 }, { chave: "tw", valor: 6.6 }]);
n = nomes(r);
ok(n.includes("HEA 220") && !n.includes("HEB 220"),
   "h−tf 203 + alma 6,6: fica HEA 220 (7), sai HEB 220 (9,5)");

// --- inclinação integrada: diagonal a 48° medida na horizontal -------------------
console.log("Diagonal inclinada");
// HEA 140 real: h−tf = 124,5 + ~2,5 de obra = 127 perpendicular;
// a 48°, na horizontal, lia-se 127 / sin 48° = 170,9
const c = Identificar.corrigir(170.9, "horiz", 48);
r = Identificar.identificar("IH", [{ chave: "hmtf", valor: c.valor }]);
ok(nomes(r).includes("HEA 140") && !nomes(r).includes("HEB 120"),
   "170,9 na horizontal a 48° → 127 perpendicular → HEA 140, sem HEB 120");

// --- outras famílias ---------------------------------------------------------------
console.log("Outras famílias");
r = Identificar.identificar("U", [{ chave: "hmtf", valor: 152.5 }, { chave: "b", valor: 61 }]);
ok(nomes(r).includes("UPN 160"), "U: h−tf 152,5 (UPN 160: 149,5) + b 61: UPN 160");

r = Identificar.identificar("L", [{ chave: "amaior", valor: 47 }, { chave: "t", valor: 5.2 }]);
ok(nomes(r).includes("L 50×50×5"), "L: aba 47 (minorante) + t 5,2: L 50×50×5");
ok(!nomes(r).includes("L 45×45×5"), "L: aba 47 exclui 45 (minorante: 45 < 47 − 1,5)");
r = Identificar.identificar("L", [{ chave: "amaiord", valor: 68 }, { chave: "amenord", valor: 68 }]);
ok(nomes(r).includes("L 80×80×8") && !nomes(r).some(d => d.indexOf("L 70×70") === 0),
   "L: 68 desde a face de dentro (aba − t) aceita o L 80×80×8 e exclui o L 70");
r = Identificar.identificar("L", [{ chave: "amaior", valor: 76.5 }]);
ok(r.sugestao && ["t", "amenor"].includes(r.sugestao.chave), "L: para desempatar sugere-se a espessura ou a aba inteira, não a aba − t");

r = Identificar.identificar("T", [{ chave: "hmt", valor: 45 }]);
ok(nomes(r).some(d => d.indexOf("T 5") === 0),
   "T: h−t 45 apanha o T 50 (50 − 6 = 44)");

r = Identificar.identificar("TUBO", [{ chave: "dmaior", valor: 130.5 }, { chave: "dmenor", valor: 129 }]);
ok(nomes(r).some(d => d.indexOf("SHS 130×130") === 0), "tubo: 130,5/129 apanha SHS 130");

// --- tf entre faces e ordenação --------------------------------------------------------
console.log("Desvio esperado");
r = Identificar.identificar("IH", [{ chave: "hmtf", valor: 127.4 }]);
ok(nomes(r)[0] === "HEA 140" && nomes(r).includes("HEB 140"),
   "h−tf 127,4: HEA 140 à frente do HEB 140, que continua compatível");
r = Identificar.identificar("IH", [{ chave: "h", valor: 97.2 }, { chave: "b", valor: 97 }, { chave: "tff", valor: 5.2 }]);
ok(nomes(r)[0] === "HEA 100", "h 97,2 + b 97 + tf entre faces 5,2: HEA 100 (tf 8)");

// UPN 120 (h − 2tf = 102) visto só por dentro: leu-se 111,7
r = Identificar.identificar("U", [{ chave: "hm2tf", valor: 111.7 }]);
ok(nomes(r).includes("UPN 120"), "h−2tf 111,7: UPN 120 (102) compatível");
r = Identificar.identificar("U", [{ chave: "hm2tf", valor: 112.5 }]);
ok(!nomes(r).includes("UPN 120"), "h−2tf 112,5: UPN 120 já não");

// --- área da secção ------------------------------------------------------------------
console.log("Área");
[["HEA 140", 31.4], ["HEB 120", 34.0], ["UPN 120", 17.0], ["UPE 120", 15.4], ["L 80×80×8", 12.3],
 ["SHS 130×130×3", 15.01], ["CHS 168,3×4", 20.6]].forEach(x => {
  const a = Identificar.area(x[0]);
  ok(Math.abs(a / x[1] - 1) < 0.01, x[0] + ": " + (a || 0).toFixed(2) + " cm² (catálogo " + x[1] + ")");
});
const semArea = [];
["IH", "U", "L", "T", "LL", "TUBO"].forEach(f => Identificar.FAMILIAS[f].candidatos().forEach(c => {
  if (!(Identificar.area(c.des) > 0)) semArea.push(c.des);
}));
ok(!semArea.length, "todos os candidatos têm área" + (semArea.length ? ": faltam " + semArea.slice(0, 5) : ""));
r = Identificar.identificar("IH", [{ chave: "hmtf", valor: 127.4 }]);
const texto = r.compativeis.map(c => c.des + " " + Identificar.textoArea(c, r.compativeis).nota);
ok(texto.filter(t => /a menor$/.test(t)).length === 1, "só uma peça é a de menor área (" + texto.join("; ") + ")");

// --- tubos ---------------------------------------------------------------------------
console.log("Tubos");
r = Identificar.identificar("TUBO", [{ chave: "dmaior", valor: 139 }], undefined, "CHS");
ok(r.compativeis.every(c => c.serie === "CHS") && nomes(r)[0] === "CHS 139,7", "redondo de 139: só CHS, um por tamanho");
ok(r.compativeis[0].espessuras.length > 3 && r.compativeis[0].areaMax > r.compativeis[0].area, "com a gama de espessuras e de áreas");
r = Identificar.identificar("TUBO", [{ chave: "dmaior", valor: 139 }, { chave: "t", valor: 4.1 }], undefined, "CHS");
ok(nomes(r).includes("CHS 139,7×4") && !r.compativeis[0].espessuras, "com a espessura medida, cada espessura é um perfil");
r = Identificar.identificar("TUBO", [{ chave: "dmaior", valor: 100.5 }, { chave: "dmenorm", valor: 47 }], undefined, "RET");
ok(nomes(r).includes("RHS 100×50") && !nomes(r).includes("SHS 100×100") && r.compativeis.every(c => c.serie !== "CHS"),
   "100,5 entre faces e 47 até ao bordo: RHS 100×50");

// --- janelas editáveis ---------------------------------------------------------------
console.log("Afinação");
const af = Object.assign({}, Identificar.AFINACAO_OMISSAO, { interior_abaixo: 1.0 });
r = Identificar.identificar("IH", [{ chave: "hmtf", valor: 127.2 }], af);
ok(!nomes(r).includes("HEA 140") && nomes(r).includes("HEB 140"),
   "janela apertada a 1 mm: HEA 140 (124,5) sai, HEB 140 (128) fica");

console.log(falhas ? "\n" + falhas + " FALHAS" : "\nTudo bem: testes todos passaram.");
process.exit(falhas ? 1 : 0);
