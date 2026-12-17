/* Perfis da Nuvem — ajustar sobre a nuvem: interface. A geometria está em nuvem.js,
   a identificação em identificar.js. */
"use strict";

(function () {
  var $ = function (sel) { return document.querySelector(sel); };

  // --- números à portuguesa ---------------------------------------------------
  function lerNumero(texto) {
    var t = String(texto).trim().replace("−", "-");
    return /^-?\d+([.,]\d+)?$/.test(t) ? parseFloat(t.replace(",", ".")) : NaN;
  }
  function fmt(v, casas) {
    return v.toFixed(casas === undefined ? 1 : casas).replace(".", ",").replace("-", "−");
  }
  function sinal(v) { return (v >= 0 ? "+" : "") + fmt(v); }

  // --- memória partilhada com a página das medições ------------------------------
  var MEM_CHAVE = "perfis_nuvem_v1";
  function memoria() {
    try { return JSON.parse(localStorage.getItem(MEM_CHAVE)) || {}; } catch (e) { return {}; }
  }
  function afinacao() { return Object.assign({}, Identificar.AFINACAO_OMISSAO, memoria().af || {}); }

  var NOMES = {
    cf: ["Banzo de cima, face de fora", "fora"], cd: ["Banzo de cima, face de dentro", "dentro"],
    bd: ["Banzo de baixo, face de dentro", "dentro"], bf: ["Banzo de baixo, face de fora", "fora"],
    e: ["Bordo esquerdo", "bordo"], d: ["Bordo direito", "bordo"],
    a1: ["Alma, face esquerda", "alma"], a2: ["Alma, face direita", "alma"],
    hf: ["Aba horizontal, face de fora", "fora"], hd: ["Aba horizontal, face de dentro", "dentro"],
    ph: ["Aba horizontal, ponta", "bordo"],
    vf: ["Aba vertical, face de fora", "fora"], vd: ["Aba vertical, face de dentro", "dentro"],
    pv: ["Aba vertical, ponta", "bordo"],
    mf: ["Aba, face de fora", "fora"], md: ["Aba, face de dentro", "dentro"], pa: ["Alma, ponta", "bordo"],
    di: ["Diâmetro", "fora"], ou: ["Centro, em altura", "centro"], ov: ["Centro, para o lado", "centro"],
    tc: ["Face de cima", "fora"], xc: ["Em cima, só o bordo", "bordo"],
    tb: ["Face de baixo", "fora"], xb: ["Em baixo, só o bordo", "bordo"],
    te: ["Face da esquerda", "fora"], xe: ["À esquerda, só o bordo", "bordo"],
    td: ["Face da direita", "fora"], xd: ["À direita, só o bordo", "bordo"]
  };
  // na cantoneira dupla, a «alma» são as duas abas encostadas
  var NOMES_LL = { mf: "Abas salientes, face de fora", md: "Abas salientes, face de dentro", e: "Aba saliente esquerda, ponta",
                   d: "Aba saliente direita, ponta", a1: "Abas encostadas, face esquerda", a2: "Abas encostadas, face direita",
                   pa: "Abas encostadas, ponta" };
  function nomeDe(k) { return familia === "LL" && NOMES_LL[k] || NOMES[k][0]; }
  var CURTOS = { fora: "fora", dentro: "dentro", bordo: "bordo", alma: "alma" };
  var OUTRA = { cf: "cd", cd: "cf", bf: "bd", bd: "bf", hf: "hd", hd: "hf", vf: "vd", vd: "vf", mf: "md", md: "mf",
                tc: "xc", xc: "tc", tb: "xb", xb: "tb", te: "xe", xe: "te", td: "xd", xd: "td" };
  var VISTAS = {
    L: [["tudo", "Secção toda"], ["hor", "Aba horizontal"], ["ver", "Aba vertical"]],
    CHS: [["tudo", "Secção toda"]],
    RET: [["tudo", "Secção toda"], ["tcima", "Em cima"], ["tbaixo", "Em baixo"], ["tesq", "À esquerda"], ["tdir", "À direita"]],
    T: [["tudo", "Secção toda"], ["aba", "Aba"], ["alm", "Alma"]],
    outras: [["tudo", "Secção toda"], ["cima", "Banzo de cima"], ["baixo", "Banzo de baixo"], ["alma", "Alma"]]
  };
  function horizontal(k) { return /^(cf|cd|bf|bd|hf|hd|pv|ou|tc|xc|tb|xb|mf|md|pa)$/.test(k); }
  function eBordo(k) { return NOMES[k][1] === "bordo" || NOMES[k][1] === "centro"; }
  function linhasDe() {
    return { L: Nuvem.LINHAS_L, CHS: Nuvem.LINHAS_C, RET: Nuvem.LINHAS_R, T: Nuvem.LINHAS_T, LL: Nuvem.LINHAS_T }[familia] || Nuvem.LINHAS;
  }
  // I, H e U partilham as linhas; as outras famílias têm as suas
  function grupo(f) { return f === "IH" || f === "U" ? "outras" : f === "LL" ? "T" : f; }
  // na identificação, os tubos são uma só família, com duas formas
  function identificar(med) {
    var tubo = familia === "CHS" || familia === "RET";
    return Identificar.identificar(tubo ? "TUBO" : familia, med, afinacao(), tubo ? familia : undefined);
  }

  var prep = null, prepTodo = null, forcada = null, aRecortar = false, S = null, L = null, familia = "IH", ladoAlma = 0, avisos = [];
  var acerto = { trocar: false, graus: 0 }, escolhida = null, perfil = null;
  var vista = { v: 0, u: 0, esc: 1 }, nomeVista = "tudo";

  // --- abrir --------------------------------------------------------------------
  function abrir(ficheiro) {
    if (!ficheiro) return;
    info("A ler " + ficheiro.name + "…");
    var fr = new FileReader();
    fr.onerror = function () { erro("não consegui ler o ficheiro"); };
    fr.onload = function () {
      setTimeout(function () {          // deixa aparecer a mensagem antes do cálculo
        try {
          var nuvem = Nuvem.lerLAS(fr.result);
          prep = Nuvem.preparar(nuvem);
          prep.nome = ficheiro.name;
          prepTodo = prep; forcada = null; modoRecorte(false);
          acerto = { trocar: false, graus: 0 };
          $("#graus").value = "0,0";
          $("#trabalho").hidden = false;
          recalcular();
        } catch (e) { erro(e.message); }
      }, 30);
    };
    fr.readAsArrayBuffer(ficheiro);
  }
  function info(t) { $("#info").textContent = t; }
  function erro(t) {
    prep = null;
    $("#trabalho").hidden = true;
    var d = document.createElement("div");
    d.className = "caixa aviso";
    d.textContent = "Não foi possível abrir a amostra: " + t + ".";
    $("#info").replaceChildren(d);
  }

  function recalcular() {
    S = Nuvem.seccao(prep, acerto, forcada);
    var r = Nuvem.propor(S, forcada);
    if (!forcada && grupo(r.familia) !== "outras") {   // cantoneiras e tubos têm orientação própria
      S = Nuvem.seccao(prep, acerto, r.familia);
      r = Nuvem.propor(S, r.familia);
    }
    var antes = familia;
    L = r.linhas; familia = forcada || r.familia; ladoAlma = r.ladoAlma; avisos = r.avisos;
    if (familia === "U" && !ladoAlma) ladoAlma = L.a1.pos > (L.e.pos + L.d.pos) / 2 ? 1 : -1;
    if (antes !== familia || !$("#linhas").children.length) construirLinhas();
    $("#todos").hidden = prep === prepTodo;
    if (prep.firmeza < 0.005) avisos.push("O eixo está mal definido (quase só se veem faces paralelas): confirme a inclinação.");
    escolhida = null; perfil = null;
    var n = prep.nuvem;
    info(prep.nome + ": " + n.total.toLocaleString("pt-PT") + " pontos" +
      (n.n < n.total ? " (usados " + n.n.toLocaleString("pt-PT") + ")" : "") +
      (prep !== prepTodo ? " depois do recorte, de " + prepTodo.nuvem.n.toLocaleString("pt-PT") : "") +
      ". Inclinação da peça: " + fmt(S.inclinacao) + "° em relação à horizontal, já retirada.");
    var f = document.querySelector('input[name="fam"][value="' + familia + '"]');
    if (f) f.checked = true;
    enquadrar("tudo");
    atualizar();
  }

  // --- vista -----------------------------------------------------------------------
  var tela = $("#tela"), g = tela.getContext("2d");
  var MD = 70, MB = 56;              // margens dos histogramas (direita, baixo)
  function area() { return { w: tela.clientWidth - MD, h: tela.clientHeight - MB }; }
  function px(v) { return area().w / 2 + (v - vista.v) * vista.esc; }
  function py(u) { return area().h / 2 - (u - vista.u) * vista.esc; }
  function mundoV(x) { return vista.v + (x - area().w / 2) / vista.esc; }
  function mundoU(y) { return vista.u - (y - area().h / 2) / vista.esc; }

  // posição da face de um tubo, ou do bordo quando ela não se vê
  function ladoT(k) { return (L["t" + k].ativa || !L["x" + k].ativa ? L["t" + k] : L["x" + k]).pos; }
  function limites() {
    if (familia === "L") {
      var u = [L.hf.pos, L.hd.pos, L.pv.pos], v = [L.vf.pos, L.vd.pos, L.ph.pos];
      return { cima: Math.max.apply(null, u), baixo: Math.min.apply(null, u),
               esq: Math.min.apply(null, v), dir: Math.max.apply(null, v) };
    }
    if (familia === "CHS") {
      var r = L.di.pos / 2;
      return { cima: L.ou.pos + r, baixo: L.ou.pos - r, esq: L.ov.pos - r, dir: L.ov.pos + r };
    }
    if (familia === "RET") {
      return { cima: ladoT("c"), baixo: ladoT("b"), esq: ladoT("e"), dir: ladoT("d") };
    }
    if (grupo(familia) === "T") {
      var us = [L.mf.pos, L.md.pos, L.pa.pos];
      return { cima: Math.max.apply(null, us), baixo: Math.min.apply(null, us),
               esq: Math.min(L.e.pos, L.a1.pos), dir: Math.max(L.d.pos, L.a2.pos) };
    }
    return { cima: Math.max(L.cf.pos, L.cd.pos), baixo: Math.min(L.bf.pos, L.bd.pos),
             esq: Math.min(L.e.pos, L.a1.pos), dir: Math.max(L.d.pos, L.a2.pos) };
  }
  function enquadrar(nome) {
    var m = limites(), larg = m.dir - m.esq, alt = m.cima - m.baixo, a = area();
    var cv = (m.esq + m.dir) / 2, cu = (m.cima + m.baixo) / 2, jv = larg * 1.25, ju = alt * 1.2;
    if (familia === "L") { jv = larg * 1.5; ju = alt * 1.5; }
    if (nome === "cima") { cu = (L.cf.pos + L.cd.pos) / 2; ju = 40; jv = 0; }
    if (nome === "baixo") { cu = (L.bf.pos + L.bd.pos) / 2; ju = 40; jv = 0; }
    if (nome === "alma") { cv = (L.a1.pos + L.a2.pos) / 2; jv = 50; ju = 0; }
    if (nome === "hor") { cu = (L.hf.pos + L.hd.pos) / 2; ju = 30; jv = 0; }
    if (nome === "ver") { cv = (L.vf.pos + L.vd.pos) / 2; jv = 45; ju = 0; }
    if (nome === "aba") { cu = (L.mf.pos + L.md.pos) / 2; ju = 30; jv = 0; }
    if (nome === "alm") { cv = (L.a1.pos + L.a2.pos) / 2; jv = 45; ju = 0; }
    if (nome === "tcima") { cu = ladoT("c"); ju = 30; jv = 0; }
    if (nome === "tbaixo") { cu = ladoT("b"); ju = 30; jv = 0; }
    if (nome === "tesq") { cv = ladoT("e"); jv = 45; ju = 0; }
    if (nome === "tdir") { cv = ladoT("d"); jv = 45; ju = 0; }
    var gv = $("#vistas"), lista = VISTAS[grupo(familia)];
    if (gv.dataset.de !== grupo(familia)) {
      gv.dataset.de = grupo(familia);
      gv.innerHTML = lista.map(function (x) { return '<button type="button" data-vista="' + x[0] + '">' + x[1] + "</button>"; }).join("");
    }
    nomeVista = nome;
    vista = { v: cv, u: cu, esc: Math.min(jv ? a.w / jv : Infinity, ju ? a.h / ju : Infinity) };
    document.querySelectorAll("#vistas button").forEach(function (b) {
      b.classList.toggle("ativa", b.dataset.vista === nome);
    });
  }

  // --- desenho -----------------------------------------------------------------------
  function cor(nome) { return getComputedStyle(document.documentElement).getPropertyValue(nome).trim(); }
  var CORES = { fora: "--etq-exterior", dentro: "--etq-interior", bordo: "--etq-minorante", alma: "--etq-espessura", centro: "--etq-minorante" };

  function desenhar() {
    if (!S || !tela.clientWidth) return;
    var dpr = window.devicePixelRatio || 1, W = tela.clientWidth, H = tela.clientHeight, a = area(), i;
    if (tela.width !== Math.round(W * dpr) || tela.height !== Math.round(H * dpr)) {
      tela.width = Math.round(W * dpr); tela.height = Math.round(H * dpr);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    g.save();
    g.beginPath(); g.rect(0, 0, a.w, a.h); g.clip();
    g.fillStyle = cor("--tinta");
    g.globalAlpha = S.n > 6000 ? 0.45 : 0.65;
    var t = Math.min(3, Math.max(1.4, vista.esc * 0.45));
    for (i = 0; i < S.n; i++) {
      var x = px(S.v[i]), y = py(S.u[i]);
      if (x > -3 && x < a.w + 3 && y > -3 && y < a.h + 3) g.fillRect(x - t / 2, y - t / 2, t, t);
    }
    g.globalAlpha = 1;
    desenharPerfil();
    g.restore();
    histogramas(a, W, H);
    if (familia === "CHS") desenharCirculo(a);
    else linhasDe().forEach(function (k) { if (L[k].ativa) desenharLinha(k, a, W, H); });
    if (arrasto && arrasto.rec && arrasto.mexeu) desenharRecorte();
    escala(a);
  }

  // O círculo arrasta-se pela linha (diâmetro) ou pela cruz (centro).
  function desenharCirculo(a) {
    var x = px(L.ov.pos), y = py(L.ou.pos), r = L.di.pos / 2 * vista.esc;
    if (!(r > 0)) return;
    g.save();
    g.beginPath(); g.rect(0, 0, a.w, a.h); g.clip();
    g.strokeStyle = cor("--etq-exterior"); g.lineWidth = escolhida === "di" ? 2.5 : 1.25;
    g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.stroke();
    var c = escolhida === "ou" || escolhida === "ov" || escolhida === "centro";
    g.strokeStyle = cor("--etq-minorante"); g.lineWidth = c ? 2.5 : 1.5;
    g.beginPath(); g.moveTo(x - 9, y); g.lineTo(x + 9, y); g.moveTo(x, y - 9); g.lineTo(x, y + 9); g.stroke();
    g.restore();
  }

  function desenharLinha(k, a, W, H) {
    var p = L[k].pos, hz = horizontal(k), q = hz ? py(p) : px(p);
    if (q < 0 || q > (hz ? a.h : a.w)) return;
    g.strokeStyle = g.fillStyle = cor(CORES[NOMES[k][1]]);
    g.lineWidth = k === escolhida ? 2.5 : 1.25;
    g.beginPath();
    if (hz) { g.moveTo(0, q); g.lineTo(W, q); } else { g.moveTo(q, 0); g.lineTo(q, H); }
    g.stroke();
    g.font = "12px 'Segoe UI', system-ui, sans-serif";
    // a etiqueta fica do lado de fora da espessura, para as duas faces não se taparem
    var mais = k === "cf" || k === "bd" || k === "d" || k === "a2" || /^[tx][cd]$/.test(k);
    if (familia === "L") {
      var l = Nuvem.ladosL(L);
      mais = { hf: -l.sV, hd: l.sV, pv: l.sV, vf: -l.sH, vd: l.sH, ph: l.sH }[k] > 0;
    }
    if (grupo(familia) === "T" && /^(mf|md|pa)$/.test(k)) mais = (L[k].pos - (k === "pa" ? L.mf : L.pa).pos) * (k === "md" ? -1 : 1) > 0;
    var nome = (familia === "L" || grupo(familia) === "T") && eBordo(k) ? "ponta" : CURTOS[NOMES[k][1]];
    if (hz) g.fillText(nome, 6, mais ? q - 5 : q + 14);
    else {
      g.textAlign = mais ? "left" : "right";
      g.fillText(nome, q + (mais ? 5 : -5), k === "a1" || k === "a2" ? 30 : 14);
      g.textAlign = "left";
    }
  }

  function desenharRecorte() {
    var r = arrasto;
    g.save();
    g.setLineDash([6, 4]); g.strokeStyle = cor("--tinta"); g.lineWidth = 1.25;
    g.strokeRect(Math.min(r.x, r.x2), Math.min(r.y, r.y2), Math.abs(r.x2 - r.x), Math.abs(r.y2 - r.y));
    g.restore();
  }

  function histogramas(a, W, H) {
    var m = limites(), i, b;
    var passo = Math.max(0.25, 1.5 / vista.esc);
    function barras(q, dentro, de, ate, pinta) {
      var nb = Math.ceil((ate - de) / passo), c = new Float64Array(nb), max = 0;
      for (i = 0; i < S.n; i++) {
        if (q[i] < de || q[i] >= ate || !dentro(i)) continue;
        b = Math.floor((q[i] - de) / passo);
        if (++c[b] > max) max = c[b];
      }
      for (b = 0; b < nb; b++) if (c[b]) pinta(de + b * passo, Math.sqrt(c[b] / max));
    }
    g.fillStyle = cor("--fundo");
    g.fillRect(a.w, 0, MD, H); g.fillRect(0, a.h, W, MB);
    g.strokeStyle = cor("--borda"); g.lineWidth = 1;
    g.beginPath(); g.moveTo(a.w + 0.5, 0); g.lineTo(a.w + 0.5, a.h); g.moveTo(0, a.h + 0.5); g.lineTo(a.w, a.h + 0.5); g.stroke();
    g.fillStyle = cor("--suave");
    var e = passo * vista.esc;
    barras(S.u, function (i) { return S.v[i] > m.esq - 5 && S.v[i] < m.dir + 5; }, mundoU(a.h), mundoU(0),
      function (u, f) { g.fillRect(a.w + 1, py(u) - e, f * (MD - 8), Math.max(1, e - 0.3)); });
    barras(S.v, function (i) { return S.u[i] > m.baixo - 5 && S.u[i] < m.cima + 5; }, mundoV(0), mundoV(a.w),
      function (v, f) { g.fillRect(px(v), a.h + 1, Math.max(1, e - 0.3), f * (MB - 8)); });
  }

  function escala(a) {
    var mm = [1, 2, 5, 10, 20, 50, 100].filter(function (x) { return x * vista.esc >= 45; })[0] || 200;
    var w = mm * vista.esc, x = a.w - w - 12, y = a.h - 12;
    g.strokeStyle = g.fillStyle = cor("--tinta"); g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(x, y - 4); g.lineTo(x, y); g.lineTo(x + w, y); g.lineTo(x + w, y - 4); g.stroke();
    g.font = "12px 'Segoe UI', system-ui, sans-serif"; g.textAlign = "center";
    g.fillText(mm + " mm", x + w / 2, y - 6); g.textAlign = "left";
  }

  // Desvio com que a nuvem costuma ler as faces de dentro (mm, positivo: mais afastadas).
  function desvioDentro() {
    return -Identificar.esperado("interior", Identificar.janela("interior", afinacao()));
  }

  // A cantoneira assenta pelo canto de fora; a aba maior fica para o lado da maior leitura.
  function desenharL() {
    var d = perfil.dims, l = Nuvem.ladosL(L);
    var u0 = L.hf.ativa || !L.hd.ativa ? L.hf.pos : L.hd.pos - d.t * l.sV;
    var v0 = L.vf.ativa || !L.vd.ativa ? L.vf.pos : L.vd.pos - d.t * l.sH;
    var deitada = Math.abs(L.ph.pos - v0) >= Math.abs(L.pv.pos - u0);
    var pts = Nuvem.contorno("L", { ah: deitada ? d.amaior : d.amenor, av: deitada ? d.amenor : d.amaior, t: d.t, r: d.r });
    g.beginPath();
    pts.forEach(function (p, i) {
      var x = px(v0 + l.sH * p[0]), y = py(u0 + l.sV * p[1]);
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    });
    g.closePath();
    g.fillStyle = cor("--realce"); g.globalAlpha = 0.1; g.fill();
    g.globalAlpha = 1; g.strokeStyle = cor("--realce"); g.lineWidth = 1.5; g.stroke();
  }

  function tracar(pts, cv, cu, pinta) {
    g.beginPath();
    pts.forEach(function (p, i) {
      var x = px(cv + p[0]), y = py(cu + p[1]);
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    });
    g.closePath();
    if (pinta) { g.fillStyle = cor("--realce"); g.globalAlpha = 0.1; g.fill(); g.globalAlpha = 1; }
    g.strokeStyle = cor("--realce"); g.lineWidth = 1.5; g.stroke();
  }

  // Tubos: só o contorno de fora, porque a espessura quase nunca se vê. Encosta às faces vistas.
  function desenharTubo() {
    var d = perfil.dims;
    if (familia === "CHS") { tracar(Nuvem.contorno("CHS", { d: d.dmaior }), L.ov.pos, L.ou.pos, true); return; }
    var alto = Nuvem.ladoR(L, "b", "c"), largo = Nuvem.ladoR(L, "e", "d");
    var empe = !largo || (alto && alto.valor >= largo.valor), hu = empe ? d.dmaior : d.dmenor, bv = empe ? d.dmenor : d.dmaior;
    function centro(menos, mais, lado) {
      var a = L["t" + menos].ativa, b = L["t" + mais].ativa;
      if (a && !b) return L["t" + menos].pos + lado / 2;
      if (b && !a) return L["t" + mais].pos - lado / 2;
      return (ladoT(menos) + ladoT(mais)) / 2;
    }
    tracar(Nuvem.contorno("RET", { bv: bv, hu: hu, r: Seccao.raiosTubo(d.t)[0] }), centro("e", "d", bv), centro("b", "c", hu), true);
  }

  // T: assenta pela aba e pelo eixo da alma. Cantoneira dupla: as duas, com a folga medida.
  function desenharT() {
    var d = perfil.dims, dupla = familia === "LL", lado = L.pa.pos >= (L.mf.ativa ? L.mf : L.md).pos ? 1 : -1;
    var u0 = L.mf.ativa || !L.md.ativa ? L.mf.pos : L.md.pos - d.t * lado, meia, eixo;
    var dois = L.a1.ativa && L.a2.ativa, folga = dois ? Math.max(0, L.a2.pos - L.a1.pos - 2 * d.t) : 6;
    meia = dupla ? d.t + folga / 2 : d.tw / 2;
    if (dois) eixo = (L.a1.pos + L.a2.pos) / 2;
    else if (L.a1.ativa) eixo = L.a1.pos + meia;
    else if (L.a2.ativa) eixo = L.a2.pos - meia;
    else eixo = (L.e.pos + L.d.pos) / 2;
    function poe(pts) { tracar(pts.map(function (p) { return [p[0], lado * p[1]]; }), eixo, u0, true); }
    if (!dupla) { poe(Nuvem.contorno("T", d)); return; }
    var um = Nuvem.contorno("L", { ah: d.as, av: d.aj, t: d.t, r: d.r });
    [1, -1].forEach(function (s) { poe(um.map(function (p) { return [s * (folga / 2 + p[0]), p[1]]; })); });
  }

  function desenharPerfil() {
    if (!perfil) return;
    if (grupo(familia) === "T") { desenharT(); return; }
    if (familia === "L") { desenharL(); return; }
    if (familia === "CHS" || familia === "RET") { desenharTubo(); return; }
    var d = perfil.dims, dd = desvioDentro(), cu, cv, lado = 1;
    if (L.cf.ativa && L.bf.ativa) cu = (L.cf.pos + L.bf.pos) / 2;
    else if (L.cf.ativa) cu = L.cf.pos - d.h / 2;
    else if (L.bf.ativa) cu = L.bf.pos + d.h / 2;
    else if (L.cd.ativa && L.bd.ativa) cu = (L.cd.pos + L.bd.pos) / 2;
    else if (L.cd.ativa) cu = L.cd.pos - dd + d.tf - d.h / 2;
    else cu = L.bd.pos + dd - d.tf + d.h / 2;
    if (familia === "IH") {
      cv = L.a1.ativa && L.a2.ativa ? (L.a1.pos + L.a2.pos) / 2 : (L.e.pos + L.d.pos) / 2;
    } else {                       // U: encosta a face de fora da alma, ou a ponta das abas
      lado = ladoAlma > 0 ? -1 : 1;
      var alma = lado > 0 ? L.e : L.d, ponta = lado > 0 ? L.d : L.e;
      cv = alma.ativa ? alma.pos : ponta.pos - lado * d.b;
    }
    var pts = Nuvem.contorno(familia, d);
    g.beginPath();
    pts.forEach(function (p, i) {
      var x = px(cv + lado * p[0]), y = py(cu + p[1]);
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    });
    g.closePath();
    g.fillStyle = cor("--realce"); g.globalAlpha = 0.1; g.fill();
    g.globalAlpha = 1; g.strokeStyle = cor("--realce"); g.lineWidth = 1.5; g.stroke();
    // a tracejado, onde a nuvem costuma mostrar as faces de dentro deste perfil
    g.setLineDash([5, 4]); g.strokeStyle = cor("--etq-interior"); g.lineWidth = 1.25;
    var i = d.h / 2 - d.tf + dd, b0 = familia === "IH" ? -d.b / 2 : 0, b1 = b0 + d.b;
    [["cd", 1], ["bd", -1]].forEach(function (t) {
      if (!L[t[0]].ativa) return;
      g.beginPath(); g.moveTo(px(cv + lado * b0), py(cu + t[1] * i)); g.lineTo(px(cv + lado * b1), py(cu + t[1] * i)); g.stroke();
    });
    g.setLineDash([]);
  }

  // --- mexer nas linhas -------------------------------------------------------------
  // Pontos que contam para cada linha: nas horizontais, a largura da peça;
  // na alma, só a zona entre os banzos.
  function pontosDe(k) {
    var m = limites(), q = horizontal(k) ? S.u : S.v, out = [], i;
    var folga = k === "a1" || k === "a2" ? 0.2 * (m.cima - m.baixo) : -5;
    for (i = 0; i < S.n; i++) {
      if (horizontal(k) ? S.v[i] > m.esq - 5 && S.v[i] < m.dir + 5
                        : S.u[i] > m.baixo + folga && S.u[i] < m.cima - folga) out.push(q[i]);
    }
    return out;
  }
  function contar(k) {
    if (familia === "CHS") {
      var c = Nuvem.dadosCirculo(S, { u: L.ou.pos, v: L.ov.pos, r: L.di.pos / 2 });
      L.di.n = c.n; L.di.ruido = c.ruido; L.di.arco = c.arco; L.di.trocos = null;
      return;
    }
    var q = pontosDe(k).filter(function (x) { return Math.abs(x - L[k].pos) <= 2; });
    L[k].n = q.length;
    var m = q.reduce(function (a, b) { return a + b; }, 0) / (q.length || 1);
    L[k].ruido = Math.sqrt(q.reduce(function (a, b) { return a + (b - m) * (b - m); }, 0) / (q.length || 1));
  }
  function encostar(k, alcance) {
    if (eBordo(k)) return;                    // os bordos não são faces
    var q = pontosDe(k), perto = q.filter(function (x) { return Math.abs(x - L[k].pos) <= 8; });
    var p = Nuvem.picos(perto, 0.15).filter(function (f) { return Math.abs(f.pos - L[k].pos) <= alcance; })
      .sort(function (a, b) { return Math.abs(a.pos - L[k].pos) - Math.abs(b.pos - L[k].pos); })[0];
    if (p) L[k].pos = p.pos;
  }
  // alcance (mm): até onde a linha procura a face a que encosta; 0, fica onde a puseram
  function mudar(k, pos, alcance) {
    if (k !== "centro") L[k].pos = pos;
    if (familia === "CHS") {
      if (alcance) {
        var c = Nuvem.encostarCirculo(S, L);
        if (c) { L.ou.pos = c.u; L.ov.pos = c.v; L.di.pos = 2 * c.r; }
      }
      contar("di"); atualizar();
      return;
    }
    if (alcance) encostar(k, alcance);
    if (!eBordo(k)) contar(k);
    atualizar();
  }

  function linhaEm(x, y) {
    if (familia === "CHS") {
      var dc = Math.hypot(x - px(L.ov.pos), y - py(L.ou.pos));
      return dc < 14 ? "centro" : Math.abs(dc - L.di.pos / 2 * vista.esc) < 9 ? "di" : null;
    }
    var melhor = null, dist = 9, a = area();
    linhasDe().forEach(function (k) {
      if (!L[k].ativa) return;
      var q = horizontal(k) ? py(L[k].pos) : px(L[k].pos);
      if (q < 0 || q > (horizontal(k) ? a.h : a.w)) return;
      var d = Math.abs((horizontal(k) ? y : x) - q) - (k === escolhida ? 2 : 0);
      if (d < dist) { dist = d; melhor = k; }
    });
    return melhor;
  }

  var arrasto = null;
  function posEvento(e) { var r = tela.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  tela.addEventListener("pointerdown", function (e) {
    if (!S) return;
    var p = posEvento(e), k = aRecortar ? null : linhaEm(p[0], p[1]);
    tela.setPointerCapture(e.pointerId);
    if (aRecortar) { arrasto = { rec: true, x: p[0], y: p[1], x2: p[0], y2: p[1], mexeu: false }; return; }
    arrasto = { k: k, x: p[0], y: p[1], v: vista.v, u: vista.u, mexeu: false };
    if (k && familia === "CHS") { arrasto.ou = L.ou.pos; arrasto.ov = L.ov.pos; escolhida = k; atualizar(); }
    else if (k) { arrasto.folga = L[k].pos - (horizontal(k) ? mundoU(p[1]) : mundoV(p[0])); escolhida = k; atualizar(); }
  });
  tela.addEventListener("pointermove", function (e) {
    if (!S) return;
    var p = posEvento(e);
    if (!arrasto) {
      if (aRecortar) return;
      var k = linhaEm(p[0], p[1]);
      tela.style.cursor = k === "centro" ? "move" : k === "di" ? "pointer" : k ? (horizontal(k) ? "ns-resize" : "ew-resize") : "grab";
      return;
    }
    if (Math.abs(p[0] - arrasto.x) + Math.abs(p[1] - arrasto.y) > 2) arrasto.mexeu = true;
    if (!arrasto.mexeu) return;
    if (arrasto.rec) { arrasto.x2 = p[0]; arrasto.y2 = p[1]; desenhar(); return; }
    if (arrasto.k === "centro") {
      L.ov.pos = arrasto.ov + (p[0] - arrasto.x) / vista.esc;
      L.ou.pos = arrasto.ou - (p[1] - arrasto.y) / vista.esc;
      atualizar();
    } else if (arrasto.k === "di") {
      L.di.pos = 2 * Math.hypot(mundoV(p[0]) - L.ov.pos, mundoU(p[1]) - L.ou.pos);
      atualizar();
    } else if (arrasto.k) {
      L[arrasto.k].pos = (horizontal(arrasto.k) ? mundoU(p[1]) : mundoV(p[0])) + arrasto.folga;
      atualizar();
    } else {
      vista.v = arrasto.v - (p[0] - arrasto.x) / vista.esc;
      vista.u = arrasto.u + (p[1] - arrasto.y) / vista.esc;
      desenhar();
    }
  });
  function modoRecorte(sim) {
    aRecortar = sim;
    $("#recortar").classList.toggle("ativa", sim);
    $("#recortar").textContent = sim ? "Desenhe o retângulo a manter…" : "Recortar pontos";
    tela.style.cursor = sim ? "crosshair" : "grab";
  }
  function recortar(r) {
    var nome = prep.nome, v = [mundoV(r.x), mundoV(r.x2)].sort(function (a, b) { return a - b; });
    var u = [mundoU(r.y), mundoU(r.y2)].sort(function (a, b) { return a - b; });
    try {
      prep = Nuvem.recortar(prep, S, u[0], u[1], v[0], v[1]);
      prep.nome = nome;
      acerto = { trocar: false, graus: 0 };
      $("#graus").value = "0,0";
      recalcular();
    } catch (e) {
      avisos = ["O recorte não serve: " + e.message + "."];
      atualizar();
    }
  }
  function largar() {
    if (arrasto && arrasto.rec) {
      var r = arrasto;
      arrasto = null;
      modoRecorte(false);
      if (r.mexeu) recortar(r); else desenhar();
      return;
    }
    // a linha fica onde foi largada. Com o encosto ligado, só vai à face que estiver a 10 pixéis:
    // aproximando com a roda, o ajuste fino nunca é desfeito
    if (arrasto && arrasto.k && arrasto.mexeu) {
      mudar(arrasto.k, arrasto.k === "centro" ? 0 : L[arrasto.k].pos, $("#encostar").checked ? Math.min(4, 10 / vista.esc) : 0);
    }
    arrasto = null;
  }
  tela.addEventListener("dblclick", function (e) {     // encostar só esta linha, a pedido
    if (!S || aRecortar) return;
    var p = posEvento(e), k = linhaEm(p[0], p[1]);
    if (!k) return;
    escolhida = k;
    mudar(k, k === "centro" ? 0 : L[k].pos, 4);
  });
  tela.addEventListener("pointerup", largar);
  tela.addEventListener("pointercancel", function () { arrasto = null; if (S) desenhar(); });
  tela.addEventListener("wheel", function (e) {
    if (!S) return;
    e.preventDefault();
    var p = posEvento(e), v = mundoV(p[0]), u = mundoU(p[1]);
    vista.esc = Math.min(200, Math.max(0.3, vista.esc * Math.exp(-e.deltaY * 0.0015)));
    vista.v += v - mundoV(p[0]); vista.u += u - mundoU(p[1]);
    desenhar();
  }, { passive: false });
  tela.addEventListener("keydown", function (e) {
    if (!S || !escolhida) return;
    var passo = e.shiftKey ? 1 : 0.1;
    if (familia === "CHS") {          // a cruz anda nas duas direções; o diâmetro cresce para cima e para a direita
      var s = { ArrowUp: ["ou", 1], ArrowDown: ["ou", -1], ArrowRight: ["ov", 1], ArrowLeft: ["ov", -1] }[e.key];
      if (!s) return;
      e.preventDefault();
      var q = escolhida === "di" ? "di" : s[0];
      mudar(q, L[q].pos + s[1] * passo, 0);
      return;
    }
    var d = horizontal(escolhida) ? { ArrowUp: 1, ArrowDown: -1 }[e.key] : { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    mudar(escolhida, L[escolhida].pos + d * passo, 0);
  });

  // --- painel ------------------------------------------------------------------------
  function construirLinhas() {
    var div = $("#linhas");
    div.replaceChildren();
    linhasDe().forEach(function (k) {
      var l = document.createElement("div");
      l.dataset.k = k;
      l.innerHTML = '<input type="checkbox" class="ativa" aria-label="usar: ' + nomeDe(k) + '">' +
        '<span class="nome cor-' + NOMES[k][1] + '"><button type="button">' + nomeDe(k) + "</button></span>" +
        (OUTRA[k] ? '<button type="button" class="troca">passar a ' + (/^t/.test(k) ? "bordo" : /^x/.test(k) ? "face" : NOMES[k][1] === "fora" ? "dentro" : "fora") + "</button>" : "<span></span>") +
        '<input type="text" inputmode="decimal" class="pos" aria-label="posição em mm: ' + nomeDe(k) + '">' +
        '<span class="dados"></span>';
      if (NOMES[k][1] === "centro") l.querySelector(".ativa").style.visibility = "hidden";
      l.querySelector(".ativa").addEventListener("change", function (e) {
        L[k].ativa = e.target.checked;
        // num tubo, de cada lado conta a face ou o bordo, não os dois
        if (familia === "RET" && e.target.checked) L[OUTRA[k]].ativa = false;
        if (e.target.checked) { escolhida = k; if (!eBordo(k)) contar(k); }
        atualizar();
      });
      l.querySelector(".nome button").addEventListener("click", function () {
        if (!L[k].ativa) return;
        escolhida = k; atualizar(); tela.focus({ preventScroll: true });
      });
      l.querySelector(".pos").addEventListener("change", function (e) {
        var v = lerNumero(e.target.value);
        if (!isNaN(v)) { escolhida = k; mudar(k, v, 0); } else atualizar();
      });
      var t = l.querySelector(".troca");
      if (t) t.addEventListener("click", function () {
        var o = OUTRA[k];
        L[o] = Object.assign({}, L[k]);
        L[k].ativa = false;
        escolhida = o;
        atualizar();
      });
      div.appendChild(l);
    });
  }

  function atualizarLinhas() {
    document.querySelectorAll("#linhas > div").forEach(function (l) {
      var k = l.dataset.k, x = L[k];
      l.className = "linha" + (x.ativa ? "" : " inativa") + (k === escolhida ? " escolhida" : "");
      l.querySelector(".ativa").checked = x.ativa;
      var p = l.querySelector(".pos");
      p.value = fmt(x.pos);
      p.disabled = !x.ativa;
      var t = l.querySelector(".troca");
      if (t) t.style.visibility = x.ativa && !L[OUTRA[k]].ativa ? "visible" : "hidden";
      var d = l.querySelector(".dados");
      d.textContent = !x.ativa || x.n === undefined || eBordo(k) ? "" :
        x.n + " pontos a ± 2 mm, ruído " + fmt(x.ruido) + " mm" + (x.n < 30 ? " — poucos pontos" : "") +
        (x.arco ? "; arco visto: " + x.arco + "°" : "") +
        (x.trocos && x.trocos.length === 3 ? "; em três troços da peça: " + x.trocos.map(function (t) { return fmt(t); }).join(" | ") + " mm" : "");
    });
  }

  var ROTULOS = { h: "h, altura total", hmtf: "h − tf", hm2tf: "h − 2·tf", b: "b, largura (é um mínimo)",
                  tff: "tf, entre faces (lê-se por defeito)", tw: "tw, alma",
                  amaior: "aba maior (é um mínimo)", amenor: "aba menor (é um mínimo)", t: "t, espessura",
                  amaiord: "aba maior − t, por dentro (é um mínimo)", amenord: "aba menor − t, por dentro (é um mínimo)",
                  dmaior: "lado maior, entre faces", dmenor: "lado menor, entre faces",
                  dmaiorm: "lado maior, até ao bordo (é um mínimo)", dmenorm: "lado menor, até ao bordo (é um mínimo)" };
  Object.assign(ROTULOS, { hponta: "h, até à ponta da alma (é um mínimo)", sal: "saliência da aba (é um mínimo)", junta: "aba encostada (é um mínimo)",
                           esp2: "2·t + folga, as duas abas juntas" });
  function rotulo(ch) {
    if (familia === "LL" && ch === "sal") return "aba saliente − t (é um mínimo)";
    if (familia === "T" && ch === "t") return "t, aba";
    return familia === "CHS" && ch === "dmaior" ? "D, diâmetro exterior" : ROTULOS[ch]; }

  function atualizar() {
    desenharResultados();
    atualizarLinhas();
    var av = $("#avisos");
    av.replaceChildren();
    if (avisos.length) {
      var c = document.createElement("div");
      c.className = "caixa aviso";
      avisos.forEach(function (t) { var p = document.createElement("div"); p.textContent = t; c.appendChild(p); });
      av.appendChild(c);
    }
    desenhar();
  }

  function problemas(med) {
    var out = [];
    med.forEach(function (m) { if (!(m.valor > 0)) out.push(rotulo(m.chave) + ": as linhas estão trocadas."); });
    return out;
  }

  // Quando nada cabe: e se uma das faces for a outra do mesmo banzo?
  var hipotese = [];
  function htmlHipoteses() {
    hipotese = Nuvem.hipoteses(L, familia).map(function (h) {
      h.med = Nuvem.medir(h.linhas, familia);
      h.perfis = identificar(h.med).compativeis;
      return h;
    }).filter(function (h) { return h.perfis.length && h.perfis.length <= 6; });
    return hipotese.map(function (h, i) {
      var faces = h.trocas.map(function (k) {
        return "a face do banzo de " + (k[0] === "c" ? "cima" : "baixo") + " for a de " + NOMES[k][1];
      }).join(" e ");
      return '<div class="caixa sugestao"><strong>E se ' + faces + "?</strong> Com " + ROTULOS[h.med[0].chave].split(",")[0] +
        " = " + fmt(h.med[0].valor) + " cabem: " + h.perfis.map(function (p) { return p.des; }).join(", ") +
        '. Só vale se o desenho o confirmar. <button type="button" data-hip="' + i + '">Experimentar</button></div>';
    }).join("");
  }

  function espessuras(l) {
    function f(v) { return String(v).replace(".", ","); }
    return l.length > 4 ? f(l[0]) + " a " + f(l[l.length - 1]) + " (" + l.length + ")" : l.map(f).join(" | ");
  }

  function desenharResultados() {
    var med = Nuvem.medir(L, familia), mal = problemas(med), m = $("#medicoes"), div = $("#perfis"), html;
    m.innerHTML = med.length ? "<table><tbody>" + med.map(function (x) {
      return "<tr><td>" + rotulo(x.chave) + "</td><td><strong>" + fmt(x.valor) + " mm</strong></td></tr>";
    }).join("") + '</tbody></table><button type="button" id="levar">Levar para a página das medições</button>'
      : '<p class="suave">Ative pelo menos duas linhas do mesmo par.</p>';
    var bt = $("#levar");
    if (bt) bt.addEventListener("click", function () { levar(med); });
    if (mal.length || !med.length) {
      perfil = null;
      div.innerHTML = mal.length ? '<div class="caixa aviso">' + mal.join("<br>") + "</div>" : '<p class="suave">Sem medições.</p>';
      return;
    }
    var r = identificar(med), c = r.compativeis;
    var lista = c.length ? c.slice(0, 10) : r.excluidos;
    if (!perfil || !lista.some(function (x) { return x.des === perfil.des; })) perfil = lista[0] || null;
    else perfil = lista.filter(function (x) { return x.des === perfil.des; })[0];

    // um perfil que sai por menos de 2 mm não está realmente excluído
    var quase = c.length ? r.excluidos.filter(function (x) { return x.excesso < 2; }) : [];
    if (c.length === 1) html = "<p><strong>" + c[0].des + "</strong> é o único que cabe em todas as janelas" +
      (quase.length ? ", mas há excluídos por pouco" : "") + ".</p>";
    else if (c.length) {
      html = "<p><strong>A amostra não separa " + c.length + " perfis.</strong> O primeiro é o que melhor bate com os desvios habituais da nuvem.</p>";
      if (r.sugestao) html += '<div class="caixa sugestao"><strong>Para desempatar, meça: ' + r.sugestao.rotulo + "</strong><br>valores entre os compatíveis: " +
        r.sugestao.valores.slice(0, 8).map(function (v) { return fmt(v); }).join(" | ") + " mm</div>";
    } else {
      html = '<div class="caixa aviso">Nenhum perfil cabe em todas as janelas. Veja abaixo, a negrito, que medição exclui cada um: ' +
        "confirme essas linhas (face de fora ou de dentro) ou desative a menos fiável. Se houver pontos de peças vizinhas, recorte-os.</div>" + htmlHipoteses();
    }
    var porT = lista.some(function (x) { return x.espessuras; });
    html += "<table><thead><tr><th>Desenhar</th><th>Perfil</th>" + med.map(function (x) {
      return "<th>" + rotulo(x.chave).split(",")[0] + '<br><span class="suave">lido ' + fmt(x.valor) + "</span></th>";
    }).join("") + (porT ? "<th>t de catálogo<br><span class=\"suave\">mm</span></th>" : "") +
      '<th>Área<br><span class="suave">cm²</span></th></tr></thead><tbody>' + lista.map(function (x) {
      var ar = Identificar.textoArea(x, lista);
      return '<tr class="' + (x.des === perfil.des ? "desenhado" : "") + '"><td><input type="radio" name="perfil" value="' + x.des + '"' +
        (x.des === perfil.des ? " checked" : "") + ' aria-label="desenhar ' + x.des + '"></td><td><strong>' + x.des + "</strong></td>" +
        x.desvios.map(function (d) {
          var t = fmt(d.cat) + ' <span class="suave">(' + sinal(d.desvio) + ")</span>";
          return "<td>" + (d.ok ? t : "<strong>" + t + "</strong>") + "</td>";
        }).join("") + (porT ? "<td>" + espessuras(x.espessuras) + "</td>" : "") +
        "<td>" + ar.valor + (ar.nota ? ' <span class="suave">(' + ar.nota + ")</span>" : "") + "</td></tr>";
    }).join("") + "</tbody></table>" +
      (quase.length ? '<div class="caixa aviso"><strong>Excluídos por pouco:</strong> ' + quase.map(function (x) {
        return x.des + " (área " + Identificar.textoArea(x, [x]).valor + " cm²; " + x.fora.map(function (f) {
          return rotulo(f.chave).split(",")[0] + " de catálogo " + fmt(f.cat) + ", lido " + fmt(f.lido);
        }).join("; ") + ")";
      }).join(", ") + ". Confirme estas linhas antes de os pôr de parte.</div>" : "") +
      '<p class="suave">' + (porT ? Identificar.NOTA_AREA_TUBOS : Identificar.NOTA_AREA) + "</p>" +
      (c.length > 10 ? '<p class="suave">… e mais ' + (c.length - 10) + ".</p>" : "") +
      '<p class="suave">Entre parênteses, catálogo menos leitura.' + (familia === "L" ?
      " As abas medem-se até à ponta: confirme as linhas das pontas, onde os pontos soltos enganam.</p>" : familia !== "IH" && familia !== "U" ? "</p>" : " O tracejado no desenho mostra onde a nuvem costuma ler as faces de dentro do perfil escolhido (" +
      fmt(desvioDentro()) + " mm afastadas da posição de catálogo).</p>");
    div.innerHTML = html;
    div.querySelectorAll("[data-hip]").forEach(function (b) {
      b.addEventListener("click", function () { L = hipotese[b.dataset.hip].linhas; escolhida = null; perfil = null; atualizar(); });
    });
    div.querySelectorAll('input[name="perfil"]').forEach(function (i) {
      i.addEventListener("change", function () {
        perfil = lista.filter(function (x) { return x.des === i.value; })[0];
        div.querySelectorAll("tbody tr").forEach(function (tr) {
          tr.classList.toggle("desenhado", tr.contains(i));
        });
        desenhar();
      });
    });
  }

  function levar(med) {
    var m = memoria(), vals = {};
    med.forEach(function (x) { vals[x.chave] = { texto: fmt(x.valor), modo: "perp" }; });
    var fam = familia === "CHS" || familia === "RET" ? "TUBO" : familia;
    if (fam === "TUBO") m.forma = familia;
    m.familia = fam;
    m.valores = m.valores || {};
    m.valores[fam] = vals;
    try { localStorage.setItem(MEM_CHAVE, JSON.stringify(m)); } catch (e) {}
    location.href = "index.html";
  }

  // --- arranque ----------------------------------------------------------------------
  $("#ficheiro").addEventListener("change", function (e) { abrir(e.target.files[0]); e.target.value = ""; });
  var zona = $("#largada");
  document.addEventListener("dragover", function (e) { e.preventDefault(); zona.classList.add("sobre"); });
  document.addEventListener("dragleave", function (e) { if (!e.relatedTarget) zona.classList.remove("sobre"); });
  document.addEventListener("drop", function (e) {
    e.preventDefault(); zona.classList.remove("sobre");
    abrir(e.dataTransfer.files[0]);
  });
  $("#vistas").addEventListener("click", function (e) {
    if (S && e.target.dataset.vista) { enquadrar(e.target.dataset.vista); desenhar(); }
  });
  $("#recortar").addEventListener("click", function () { if (S) modoRecorte(!aRecortar); });
  $("#todos").addEventListener("click", function () { prep = prepTodo; recalcular(); });
  $("#rodar90").addEventListener("click", function () { acerto.trocar = !acerto.trocar; recalcular(); });
  $("#graus").addEventListener("change", function (e) {
    var v = lerNumero(e.target.value);
    if (isNaN(v)) { e.target.value = fmt(acerto.graus); return; }
    acerto.graus = v; recalcular();
  });
  $("#repor").addEventListener("click", recalcular);
  document.querySelectorAll('input[name="fam"]').forEach(function (i) {
    i.addEventListener("change", function () {
      forcada = i.value;
      // entre I/H e U as linhas são as mesmas; nas outras mudanças, recomeça-se
      if (grupo(familia) !== "outras" || grupo(forcada) !== "outras") { recalcular(); return; }
      familia = forcada; perfil = null;
      if (familia === "U" && !ladoAlma) ladoAlma = L.a1.pos > (L.e.pos + L.d.pos) / 2 ? 1 : -1;
      atualizar();
    });
  });
  window.addEventListener("resize", function () { if (S) { enquadrar(nomeVista); desenhar(); } });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", desenhar);
})();
