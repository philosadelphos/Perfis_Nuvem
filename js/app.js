/* Perfis da Nuvem — interface (DOM). A lógica está em identificar.js. */
"use strict";

(function () {
  var $ = function (sel) { return document.querySelector(sel); };

  // --- números à portuguesa -------------------------------------------------
  function lerNumero(texto) {
    if (texto === null || texto === undefined) return null;
    var t = String(texto).trim();
    if (t === "") return null;
    if (!/^-?\d+([.,]\d+)?$/.test(t)) return NaN;
    return parseFloat(t.replace(",", "."));
  }
  function fmt(v, casas) {
    if (v === null || v === undefined || isNaN(v)) return "—";
    return v.toFixed(casas === undefined ? 1 : casas).replace(".", ",");
  }

  // --- memória ---------------------------------------------------------------
  var MEM_CHAVE = "perfis_nuvem_v1";
  function guardar(estado) {
    try { localStorage.setItem(MEM_CHAVE, JSON.stringify(estado)); } catch (e) {}
  }
  function recuperar() {
    try { return JSON.parse(localStorage.getItem(MEM_CHAVE)) || {}; } catch (e) { return {}; }
  }

  var estado = recuperar();
  if (!estado.familia || !Identificar.FAMILIAS[estado.familia]) estado.familia = "IH";
  // quem já cá tinha afinação guardada recebe as janelas que entretanto apareceram
  estado.af = Object.assign({}, Identificar.AFINACAO_OMISSAO, estado.af);
  if (!estado.valores) estado.valores = {};   // por família: {chave: {texto, modo}}
  if (estado.theta === undefined) estado.theta = "";

  // --- construção do formulário ----------------------------------------------
  function construirFamilias() {
    var div = $("#familias");
    div.innerHTML = "";
    Object.keys(Identificar.FAMILIAS).forEach(function (ch) {
      var fam = Identificar.FAMILIAS[ch];
      var lab = document.createElement("label");
      lab.className = "familia";
      lab.innerHTML = '<input type="radio" name="familia" value="' + ch + '"' +
        (estado.familia === ch ? " checked" : "") + "> " + fam.nome;
      div.appendChild(lab);
    });
    div.addEventListener("change", function (e) {
      if (e.target.name === "familia") {
        estado.familia = e.target.value;
        construirMedidas();
        calcular();
      }
    });
  }

  function construirMedidas() {
    var fam = Identificar.FAMILIAS[estado.familia];
    var div = $("#medidas");
    div.innerHTML = "";
    $("#nota-familia").textContent = fam.nota || "";
    if (fam.formas) {
      var esc = document.createElement("p");
      esc.innerHTML = '<label>Forma: <select id="forma"><option value="">redondo, quadrado ou retangular</option>' +
        Object.keys(fam.formas).map(function (f) {
          return '<option value="' + f + '"' + (estado.forma === f ? " selected" : "") + ">" + fam.formas[f] + "</option>";
        }).join("") + "</select></label>";
      esc.querySelector("select").addEventListener("change", function (e) {
        estado.forma = e.target.value; guardar(estado); calcular();
      });
      div.appendChild(esc);
    }
    var vals = estado.valores[estado.familia] || {};
    fam.medidas.forEach(function (m) {
      var linha = document.createElement("div");
      linha.className = "medida";
      var v = vals[m.chave] || { texto: "", modo: "perp" };
      linha.innerHTML =
        '<div class="medida-cab"><span class="medida-rotulo">' + m.rotulo + "</span>" +
        '<span class="etq etq-' + m.tipo + '">' + nomeTipo(m.tipo) + "</span></div>" +
        '<div class="medida-faces">' + m.faces + "</div>" +
        '<div class="medida-campos">' +
        '<input type="text" inputmode="decimal" placeholder="mm" data-chave="' + m.chave +
        '" value="' + (v.texto || "") + '" class="valor">' +
        '<select data-modo="' + m.chave + '" class="modo">' +
        '<option value="perp"' + (v.modo === "perp" ? " selected" : "") + ">medida perpendicular à peça</option>" +
        '<option value="horiz"' + (v.modo === "horiz" ? " selected" : "") + ">medida na horizontal (peça inclinada)</option>" +
        '<option value="vert"' + (v.modo === "vert" ? " selected" : "") + ">medida na vertical (peça inclinada)</option>" +
        "</select>" +
        '<span class="corrigido" data-corr="' + m.chave + '"></span>' +
        "</div>";
      div.appendChild(linha);
    });
    div.querySelectorAll("input.valor, select.modo").forEach(function (el) {
      el.addEventListener("input", aoMudar);
      el.addEventListener("change", aoMudar);
    });
  }

  function nomeTipo(tipo) {
    return { interior: "face de dentro", interior2: "duas faces de dentro", exterior: "faces de fora",
             minorante: "minorante", espessura: "espessura", entre_faces: "entre faces", folga: "com folga" }[tipo] || tipo;
  }

  function aoMudar() {
    var vals = {};
    document.querySelectorAll("#medidas input.valor").forEach(function (inp) {
      var ch = inp.dataset.chave;
      var modo = document.querySelector('select[data-modo="' + ch + '"]').value;
      vals[ch] = { texto: inp.value, modo: modo };
    });
    estado.valores[estado.familia] = vals;
    estado.theta = $("#theta").value;
    guardar(estado);
    calcular();
  }

  // --- afinação ----------------------------------------------------------------
  var CAMPOS_AF = [
    ["interior_abaixo", "face de dentro: catálogo até … mm abaixo da leitura (tf entre faces: acima)"],
    ["interior_acima", "face de dentro: … mm acima (tf entre faces: abaixo)"],
    ["interior2_abaixo", "duas faces de dentro (h − 2tf): catálogo até … mm abaixo"],
    ["exterior", "faces de fora: ± … mm"],
    ["minorante_abaixo", "largura/aba: catálogo até … mm abaixo da leitura"],
    ["minorante_acima", "largura/aba: a nuvem pode sub-ler até … mm"],
    ["espessura", "espessuras: ± … mm"],
    ["folga", "cantoneiras duplas: folga entre as duas até … mm"]
  ];
  function construirAfinacao() {
    var div = $("#afinacao-campos");
    div.innerHTML = "";
    CAMPOS_AF.forEach(function (c) {
      var lab = document.createElement("label");
      lab.innerHTML = c[1] + ' <input type="text" inputmode="decimal" data-af="' + c[0] +
        '" value="' + fmt(estado.af[c[0]], 1) + '">';
      div.appendChild(lab);
    });
    div.addEventListener("input", function (e) {
      var ch = e.target.dataset.af;
      if (!ch) return;
      var v = lerNumero(e.target.value);
      if (v !== null && !isNaN(v) && v >= 0) {
        estado.af[ch] = v;
        guardar(estado);
        calcular();
      }
    });
    $("#repor-afinacao").addEventListener("click", function () {
      estado.af = Object.assign({}, Identificar.AFINACAO_OMISSAO);
      guardar(estado);
      construirAfinacao();
      calcular();
    });
  }

  // --- cálculo e resultados -------------------------------------------------
  function calcular() {
    var fam = Identificar.FAMILIAS[estado.familia];
    var vals = estado.valores[estado.familia] || {};
    var theta = lerNumero($("#theta").value);
    var medidas = [], avisos = [], usadas = [];

    fam.medidas.forEach(function (m) {
      var v = vals[m.chave];
      if (!v || v.texto === "") return;
      var num = lerNumero(v.texto);
      var corrEl = document.querySelector('[data-corr="' + m.chave + '"]');
      if (corrEl) corrEl.textContent = "";
      if (num === null || isNaN(num) || num <= 0) {
        if (v.texto !== "") avisos.push(m.rotulo + ": valor não lido («" + v.texto + "»)");
        return;
      }
      var valor = num;
      if (v.modo !== "perp") {
        if (theta === null || isNaN(theta)) {
          avisos.push(m.rotulo + ": falta a inclinação da peça para corrigir a medição");
          return;
        }
        var c = Identificar.corrigir(num, v.modo, theta);
        if (c.erro) { avisos.push(m.rotulo + ": " + c.erro); return; }
        valor = c.valor;
        if (corrEl) corrEl.textContent = "→ perpendicular: " + fmt(valor) + " mm (× " + fmt(c.fator, 3) + ")";
      }
      medidas.push({ chave: m.chave, valor: valor });
      usadas.push(m);
    });

    var div = $("#resultados");
    if (!medidas.length) {
      div.innerHTML = '<p class="suave">Introduza pelo menos uma medição.</p>' + htmlAvisos(avisos);
      return;
    }

    var r = Identificar.identificar(estado.familia, medidas, estado.af, estado.forma);
    var html = htmlAvisos(avisos);

    html += "<h3>" + (r.compativeis.length === 1 ? "1 compatível" :
      r.compativeis.length + " compatíveis") + " em " + r.total + "</h3>";
    if (r.compativeis.length) {
      html += '<table><thead><tr><th>Perfil</th>';
      medidas.forEach(function (med) {
        var def = fam.medidas.find(function (m) { return m.chave === med.chave; });
        html += "<th>" + def.rotulo.split(",")[0] + "<br><span class='suave'>lido " + fmt(med.valor) + "</span></th>";
      });
      var vistos = r.compativeis.slice(0, 15);
      html += "<th>Área<br><span class='suave'>cm²</span></th><th>desvio</th></tr></thead><tbody>";
      vistos.forEach(function (c) {
        html += "<tr><td><strong>" + c.des + "</strong>" + (c.espessuras ? "<br><span class='suave'>t " +
          fmt(c.espessuras[0], 1) + (c.espessuras.length > 1 ? " a " + fmt(c.espessuras[c.espessuras.length - 1], 1) : "") + "</span>" : "") + "</td>";
        c.desvios.forEach(function (d) {
          html += "<td>" + fmt(d.cat) + " <span class='suave'>(" + (d.desvio >= 0 ? "+" : "") + fmt(d.desvio) + ")</span></td>";
        });
        var ar = Identificar.textoArea(c, vistos);
        html += "<td>" + ar.valor + (ar.nota ? " <span class='suave'>(" + ar.nota + ")</span>" : "") + "</td>";
        html += "<td>" + fmt(c.score, 2) + "</td></tr>";
      });
      html += "</tbody></table><p class='suave'>" + (vistos[0].espessuras ? Identificar.NOTA_AREA_TUBOS : Identificar.NOTA_AREA) + "</p>";
      if (r.compativeis.length > 15) html += '<p class="suave">… e mais ' + (r.compativeis.length - 15) + ". Acrescente uma medição.</p>";
    } else {
      html += '<p>Nenhum perfil cabe nas janelas. Confirme as faces de cada medição (um valor que não bate em nenhum h de catálogo costuma ser h − tf lido como h) ou alargue a Afinação.</p>';
    }

    if (r.sugestao) {
      html += '<div class="caixa sugestao"><strong>Para desempatar, meça: ' + r.sugestao.rotulo +
        "</strong><br>valores entre os compatíveis: " +
        r.sugestao.valores.slice(0, 8).map(function (v) { return fmt(v); }).join(" | ") + " mm</div>";
    }

    if (r.excluidos.length && r.compativeis.length <= 3) {
      html += "<h3>Excluídos por pouco</h3><ul>";
      r.excluidos.forEach(function (e) {
        var f = e.fora[0];
        var j = f.janela;
        var excesso = f.desvio > j.acima ? f.desvio - j.acima : -j.abaixo - f.desvio;
        var lado = f.desvio > j.acima ? "acima" : "abaixo";
        html += "<li><strong>" + e.des + "</strong>: " + f.rotulo + " de catálogo " + fmt(f.cat) +
          " fica " + fmt(excesso) + " mm " + lado + " da janela</li>";
      });
      html += "</ul>";
    }
    div.innerHTML = html;
  }

  function htmlAvisos(avisos) {
    if (!avisos.length) return "";
    return '<div class="caixa aviso">' + avisos.join("<br>") + "</div>";
  }

  // --- arranque ----------------------------------------------------------------
  construirFamilias();
  construirMedidas();
  construirAfinacao();
  $("#theta").value = estado.theta || "";
  $("#theta").addEventListener("input", aoMudar);
  $("#limpar").addEventListener("click", function () {
    estado.valores[estado.familia] = {};
    guardar(estado);
    construirMedidas();
    calcular();
  });
  calcular();
})();
