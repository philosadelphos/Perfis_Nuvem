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
    pv: ["Aba vertical, ponta", "bordo"]
  };
  var CURTOS = { fora: "fora", dentro: "dentro", bordo: "bordo", alma: "alma" };
  var OUTRA = { cf: "cd", cd: "cf", bf: "bd", bd: "bf", hf: "hd", hd: "hf", vf: "vd", vd: "vf" };
  var VISTAS = {
    L: [["tudo", "Secção toda"], ["hor", "Aba horizontal"], ["ver", "Aba vertical"]],
    outras: [["tudo", "Secção toda"], ["cima", "Banzo de cima"], ["baixo", "Banzo de baixo"], ["alma", "Alma"]]
  };
  function horizontal(k) { return /^(cf|cd|bf|bd|hf|hd|pv)$/.test(k); }
  function eBordo(k) { return NOMES[k][1] === "bordo"; }
  function linhasDe() { return familia === "L" ? Nuvem.LINHAS_L : Nuvem.LINHAS; }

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
    if (!forcada && r.familia === "L") {       // a cantoneira tem orientação própria
      S = Nuvem.seccao(prep, acerto, "L");
      r = Nuvem.propor(S, "L");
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

  function limites() {
    if (familia === "L") {
      var u = [L.hf.pos, L.hd.pos, L.pv.pos], v = [L.vf.pos, L.vd.pos, L.ph.pos];
      return { cima: Math.max.apply(null, u), baixo: Math.min.apply(null, u),
               esq: Math.min.apply(null, v), dir: Math.max.apply(null, v) };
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
    var gv = $("#vistas"), lista = VISTAS[familia === "L" ? "L" : "outras"];
    if (gv.dataset.de !== lista[1][0]) {
      gv.dataset.de = lista[1][0];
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
  var CORES = { fora: "--etq-exterior", dentro: "--etq-interior", bordo: "--etq-minorante", alma: "--etq-espessura" };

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
    linhasDe().forEach(function (k) { if (L[k].ativa) desenharLinha(k, a, W, H); });
    if (arrasto && arrasto.rec && arrasto.mexeu) desenharRecorte();
    escala(a);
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
    var mais = k === "cf" || k === "bd" || k === "d" || k === "a2";
    if (familia === "L") {
      var l = Nuvem.ladosL(L);
      mais = { hf: -l.sV, hd: l.sV, pv: l.sV, vf: -l.sH, vd: l.sH, ph: l.sH }[k] > 0;
    }
    var nome = familia === "L" && eBordo(k) ? "ponta" : CURTOS[NOMES[k][1]];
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
    var deitada = Math.abs(L.ph.pos - l.v) >= Math.abs(L.pv.pos - l.h);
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

  function desenharPerfil() {
    if (!perfil) return;
    if (familia === "L") { desenharL(); return; }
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
    var q = pontosDe(k).filter(function (x) { return Math.abs(x - L[k].pos) <= 2; });
    L[k].n = q.length;
    var m = q.reduce(function (a, b) { return a + b; }, 0) / (q.length || 1);
    L[k].ruido = Math.sqrt(q.reduce(function (a, b) { return a + (b - m) * (b - m); }, 0) / (q.length || 1));
  }
  function encostar(k) {
    if (eBordo(k)) return;                    // os bordos não são faces
    var q = pontosDe(k), perto = q.filter(function (x) { return Math.abs(x - L[k].pos) <= 8; });
    var p = Nuvem.picos(perto, 0.15).filter(function (f) { return Math.abs(f.pos - L[k].pos) <= 4; })
      .sort(function (a, b) { return Math.abs(a.pos - L[k].pos) - Math.abs(b.pos - L[k].pos); })[0];
    if (p) L[k].pos = p.pos;
  }
  function mudar(k, pos, comEncosto) {
    L[k].pos = pos;
    if (comEncosto && $("#encostar").checked) encostar(k);
    if (!eBordo(k)) contar(k);
    atualizar();
  }

  function linhaEm(x, y) {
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
    if (k) { arrasto.folga = L[k].pos - (horizontal(k) ? mundoU(p[1]) : mundoV(p[0])); escolhida = k; atualizar(); }
  });
  tela.addEventListener("pointermove", function (e) {
    if (!S) return;
    var p = posEvento(e);
    if (!arrasto) {
      if (aRecortar) return;
      var k = linhaEm(p[0], p[1]);
      tela.style.cursor = k ? (horizontal(k) ? "ns-resize" : "ew-resize") : "grab";
      return;
    }
    if (Math.abs(p[0] - arrasto.x) + Math.abs(p[1] - arrasto.y) > 2) arrasto.mexeu = true;
    if (!arrasto.mexeu) return;
    if (arrasto.rec) { arrasto.x2 = p[0]; arrasto.y2 = p[1]; desenhar(); return; }
    if (arrasto.k) {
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
    if (arrasto && arrasto.k && arrasto.mexeu) mudar(arrasto.k, L[arrasto.k].pos, true);
    arrasto = null;
  }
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
    var d = horizontal(escolhida) ? { ArrowUp: 1, ArrowDown: -1 }[e.key] : { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    mudar(escolhida, L[escolhida].pos + d * passo, false);
  });

  // --- painel ------------------------------------------------------------------------
  function construirLinhas() {
    var div = $("#linhas");
    div.replaceChildren();
    linhasDe().forEach(function (k) {
      var l = document.createElement("div");
      l.dataset.k = k;
      l.innerHTML = '<input type="checkbox" class="ativa" aria-label="usar: ' + NOMES[k][0] + '">' +
        '<span class="nome cor-' + NOMES[k][1] + '"><button type="button">' + NOMES[k][0] + "</button></span>" +
        (OUTRA[k] ? '<button type="button" class="troca">passar a ' + (NOMES[k][1] === "fora" ? "dentro" : "fora") + "</button>" : "<span></span>") +
        '<input type="text" inputmode="decimal" class="pos" aria-label="posição em mm: ' + NOMES[k][0] + '">' +
        '<span class="dados"></span>';
      l.querySelector(".ativa").addEventListener("change", function (e) {
        L[k].ativa = e.target.checked;
        if (e.target.checked) { escolhida = k; if (!eBordo(k)) contar(k); }
        atualizar();
      });
      l.querySelector(".nome button").addEventListener("click", function () {
        if (!L[k].ativa) return;
        escolhida = k; atualizar(); tela.focus({ preventScroll: true });
      });
      l.querySelector(".pos").addEventListener("change", function (e) {
        var v = lerNumero(e.target.value);
        if (!isNaN(v)) { escolhida = k; mudar(k, v, false); } else atualizar();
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
        x.n + " pontos a ± 2 mm, ruído " + fmt(x.ruido) + " mm" + (x.n < 30 ? " — poucos pontos" : "");
    });
  }

  var ROTULOS = { h: "h, altura total", hmtf: "h − tf", hm2tf: "h − 2·tf", b: "b, largura (é um mínimo)",
                  tff: "tf, entre faces (lê-se por defeito)", tw: "tw, alma",
                  amaior: "aba maior (é um mínimo)", amenor: "aba menor (é um mínimo)", t: "t, espessura" };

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
    med.forEach(function (m) { if (!(m.valor > 0)) out.push(ROTULOS[m.chave] + ": as linhas estão trocadas."); });
    return out;
  }

  // Quando nada cabe: e se uma das faces for a outra do mesmo banzo?
  var hipotese = [];
  function htmlHipoteses() {
    hipotese = Nuvem.hipoteses(L, familia).map(function (h) {
      h.med = Nuvem.medir(h.linhas, familia);
      h.perfis = Identificar.identificar(familia, h.med, afinacao()).compativeis;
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

  function desenharResultados() {
    var med = Nuvem.medir(L, familia), mal = problemas(med), m = $("#medicoes"), div = $("#perfis"), html;
    m.innerHTML = med.length ? "<table><tbody>" + med.map(function (x) {
      return "<tr><td>" + ROTULOS[x.chave] + "</td><td><strong>" + fmt(x.valor) + " mm</strong></td></tr>";
    }).join("") + '</tbody></table><button type="button" id="levar">Levar para a página das medições</button>'
      : '<p class="suave">Ative pelo menos duas linhas do mesmo par.</p>';
    var bt = $("#levar");
    if (bt) bt.addEventListener("click", function () { levar(med); });
    if (mal.length || !med.length) {
      perfil = null;
      div.innerHTML = mal.length ? '<div class="caixa aviso">' + mal.join("<br>") + "</div>" : '<p class="suave">Sem medições.</p>';
      return;
    }
    var r = Identificar.identificar(familia, med, afinacao()), c = r.compativeis;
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
        "confirme essas linhas (face de fora ou de dentro) ou desative a menos fiável.</div>" + htmlHipoteses();
    }
    html += "<table><thead><tr><th>Desenhar</th><th>Perfil</th>" + med.map(function (x) {
      return "<th>" + ROTULOS[x.chave].split(",")[0] + '<br><span class="suave">lido ' + fmt(x.valor) + "</span></th>";
    }).join("") + "</tr></thead><tbody>" + lista.map(function (x) {
      return '<tr class="' + (x.des === perfil.des ? "desenhado" : "") + '"><td><input type="radio" name="perfil" value="' + x.des + '"' +
        (x.des === perfil.des ? " checked" : "") + ' aria-label="desenhar ' + x.des + '"></td><td><strong>' + x.des + "</strong></td>" +
        x.desvios.map(function (d) {
          var t = fmt(d.cat) + ' <span class="suave">(' + sinal(d.desvio) + ")</span>";
          return "<td>" + (d.ok ? t : "<strong>" + t + "</strong>") + "</td>";
        }).join("") + "</tr>";
    }).join("") + "</tbody></table>" +
      (quase.length ? '<div class="caixa aviso"><strong>Excluídos por pouco:</strong> ' + quase.map(function (x) {
        return x.des + " (" + x.fora.map(function (f) {
          return ROTULOS[f.chave].split(",")[0] + " de catálogo " + fmt(f.cat) + ", lido " + fmt(f.lido);
        }).join("; ") + ")";
      }).join(", ") + ". Confirme estas linhas antes de os pôr de parte.</div>" : "") +
      (c.length > 10 ? '<p class="suave">… e mais ' + (c.length - 10) + ".</p>" : "") +
      '<p class="suave">Entre parênteses, catálogo menos leitura.' + (familia === "L" ?
      " As abas medem-se até à ponta: confirme as linhas das pontas, onde os pontos soltos enganam.</p>" : " O tracejado no desenho mostra onde a nuvem costuma ler as faces de dentro do perfil escolhido (" +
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
    m.familia = familia;
    m.valores = m.valores || {};
    m.valores[familia] = vals;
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
      // entre I/H e U as linhas são as mesmas; de e para cantoneira, recomeça-se
      if (familia === "L" || forcada === "L") { recalcular(); return; }
      familia = forcada; perfil = null;
      if (familia === "U" && !ladoAlma) ladoAlma = L.a1.pos > (L.e.pos + L.d.pos) / 2 ? 1 : -1;
      atualizar();
    });
  });
  window.addEventListener("resize", function () { if (S) { enquadrar(nomeVista); desenhar(); } });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", desenhar);
})();
