/*
 * Perfis da Nuvem — lógica de identificação (sem DOM, testável em node).
 *
 * Identifica perfis laminados a partir de medições feitas em nuvens de pontos
 * (CloudCompare), onde quase nunca se mede a dimensão de catálogo em si:
 * mede-se h − tf (face de fora de um banzo e face de dentro do outro),
 * larguras que só pecam por defeito, espessuras em bordos acessíveis, etc.
 *
 * Cada tipo de medição tem uma "janela" própria, calibrada nas obras medidas
 * (duas obras medidas em 2026):
 *   interior   — envolve uma face de dentro: lê-se 2 a 5 mm por excesso
 *                (tinta nas duas superfícies + incidência oblíqua);
 *   interior2  — entre duas faces de dentro (h − 2tf): o mesmo excesso, a dobrar;
 *   exterior   — entre faces de fora: sem desvio sistemático;
 *   minorante  — larguras e abas: a nuvem perde os bordos, a leitura é um
 *                mínimo da dimensão real;
 *   espessura  — espessuras lidas em bordos;
 *   entre_faces — espessura do banzo tirada da distância entre a face de fora e a
 *                de dentro: é o desvio do «interior» ao contrário, lê-se por
 *                defeito (4,0 a 6,4 mm num HEA 100, que tem 8,0).
 *
 * A pontuação mede a distância ao desvio ESPERADO de cada tipo, não a zero:
 * h − tf = 127,4 é a leitura normal de um HEA 140 (124,5), não de um HEB 140 (128).
 *
 * Correção de inclinação: uma peça inclinada θ em relação à horizontal, medida
 * num corte vertical que contém o eixo, tem as faces paralelas ao eixo; a
 * distância perpendicular entre faces obtém-se da medição
 *   na horizontal:  d_perp = d_h × sin θ
 *   na vertical:    d_perp = d_v × cos θ
 * (θ = 90°, peça vertical: horizontal já é perpendicular; θ = 0°, peça
 * horizontal: vertical já é perpendicular.)
 */
"use strict";

var Identificar = (function () {

  // --- janelas por omissão (mm); editáveis na Afinação da página -----------
  var AFINACAO_OMISSAO = {
    interior_abaixo: 6.0,   // catálogo pode estar até isto ABAIXO da leitura
    interior_acima: 1.0,    // ... e até isto acima
    interior2_abaixo: 10.0, // com duas faces de dentro (h − 2tf) o desvio é a dobrar
    exterior: 3.5,          // simétrica (alturas com referência de contacto leem +3)
    minorante_abaixo: 1.5,  // catálogo quase nunca está abaixo da leitura
    minorante_acima: 20.0,  // quanto a nuvem pode sub-ler uma largura (visto até 17)
    espessura: 1.5          // simétrica
  };

  function janela(tipo, af) {
    af = af || AFINACAO_OMISSAO;
    switch (tipo) {
      case "interior": return { abaixo: af.interior_abaixo, acima: af.interior_acima };
      case "interior2": return { abaixo: af.interior2_abaixo, acima: af.interior_acima };
      case "exterior": return { abaixo: af.exterior, acima: af.exterior };
      case "minorante": return { abaixo: af.minorante_abaixo, acima: af.minorante_acima };
      case "espessura": return { abaixo: af.espessura, acima: af.espessura };
      case "entre_faces": return { abaixo: af.interior_acima, acima: af.interior_abaixo };
    }
    throw new Error("tipo de janela desconhecido: " + tipo);
  }

  // Desvio esperado (catálogo − leitura, mm), limitado à janela em uso.
  var DESVIO_ESPERADO = { interior: -3.0, interior2: -6.0, entre_faces: 3.0 };
  function esperado(tipo, j) {
    return Math.min(j.acima, Math.max(-j.abaixo, DESVIO_ESPERADO[tipo] || 0));
  }

  // --- correção de inclinação ----------------------------------------------
  // modo: "perp" (já perpendicular), "horiz" ou "vert"; theta em graus.
  function corrigir(valor, modo, thetaGraus) {
    if (modo === "perp" || modo === undefined) return { valor: valor };
    var th = (thetaGraus || 0) * Math.PI / 180;
    if (modo === "horiz") {
      var s = Math.sin(th);
      if (s < 0.1) return { erro: "peça quase horizontal: a medição horizontal não atravessa a secção" };
      return { valor: valor * s, fator: s };
    }
    if (modo === "vert") {
      var c = Math.cos(th);
      if (c < 0.1) return { erro: "peça quase vertical: a medição vertical não atravessa a secção" };
      return { valor: valor * c, fator: c };
    }
    throw new Error("modo desconhecido: " + modo);
  }

  // --- catálogos num formato único -----------------------------------------
  // Cada candidato: { des, serie, dims: {...} }
  function candidatosIH() {
    var out = [];
    ["IPE", "HEA", "HEB", "HEM"].forEach(function (serie) {
      if (!PERFIS[serie]) return;
      PERFIS[serie].linhas.forEach(function (l) {
        out.push({ des: l[0], serie: serie, dims: { h: l[1], b: l[2], tw: l[3], tf: l[4], r: l[5] } });
      });
    });
    return out;
  }

  function candidatosU() {
    var out = [];
    ["UPN", "UPE"].forEach(function (serie) {
      if (!PERFIS_U[serie]) return;
      PERFIS_U[serie].linhas.forEach(function (l) {
        // inc: inclinação da face de dentro do banzo (só no UPN), para o desenho
        var inc = serie === "UPN" ? (l[1] <= 300 ? 0.08 : 0.05) : 0;
        out.push({ des: l[0], serie: serie, dims: { h: l[1], b: l[2], tw: l[3], tf: l[4], r: l[5], inc: inc } });
      });
    });
    return out;
  }

  function candidatosL() {
    var out = [];
    PERFIS_LT.Liguais.linhas.forEach(function (l) {
      out.push({ des: l[0], serie: "L iguais", dims: { amaior: l[1], amenor: l[1], t: l[2], r: l[3] } });
    });
    PERFIS_LT.Ldesiguais.linhas.forEach(function (l) {
      out.push({ des: l[0], serie: "L desiguais", dims: { amaior: l[1], amenor: l[2], t: l[3], r: l[4] } });
    });
    return out;
  }

  function candidatosT() {
    return PERFIS_LT.T.linhas.map(function (l) {
      return { des: l[0], serie: "T", dims: { h: l[1], b: l[2], t: l[3] } };
    });
  }

  function candidatosTubo() {
    var out = [], vistos = {};
    function junta(des, serie, dmaior, dmenor, t) {
      if (vistos[des]) return;
      vistos[des] = true;
      out.push({ des: des, serie: serie, dims: { dmaior: dmaior, dmenor: dmenor, t: t } });
    }
    if (typeof PERFIS_TUBULARES !== "undefined") {
      PERFIS_TUBULARES.CHS.linhas.forEach(function (l) {
        junta("CHS " + l[0] + "×" + l[1], "CHS", l[0], l[0], l[1]);
      });
      PERFIS_TUBULARES.SHS.linhas.forEach(function (l) {
        junta("SHS " + l[0] + "×" + l[0] + "×" + l[1], "SHS", l[0], l[0], l[1]);
      });
      PERFIS_TUBULARES.RHS.linhas.forEach(function (l) {
        junta("RHS " + l[0] + "×" + l[1] + "×" + l[2], "RHS",
              Math.max(l[0], l[1]), Math.min(l[0], l[1]), l[2]);
      });
    }
    return out;
  }

  // --- medições possíveis por família --------------------------------------
  // Cada medição: chave, rótulo, descrição das faces (como se mede no CC),
  // tipo de janela e função que dá o valor de catálogo.
  var FAMILIAS = {
    IH: {
      nome: "I e H laminados (IPE, HEA, HEB, HEM)",
      candidatos: candidatosIH,
      medidas: [
        { chave: "hmtf", rotulo: "h − tf, entre faces",
          faces: "face de FORA de um banzo ↔ face de DENTRO do outro (a leitura típica do chão: a face de cima está tapada pela madre, pelo painel ou pela parede)",
          tipo: "interior", cat: function (d) { return d.h - d.tf; } },
        { chave: "h", rotulo: "h, altura total",
          faces: "as duas faces de FORA — só quando a peça se vê dos dois lados, ou com referência de contacto (painel → face inferior; madre → face do banzo)",
          tipo: "exterior", cat: function (d) { return d.h; } },
        { chave: "hm2tf", rotulo: "h − 2·tf, entre faces de dentro",
          faces: "as duas faces de DENTRO dos banzos (raro: vão livre entre banzos)",
          tipo: "interior2", cat: function (d) { return d.h - 2 * d.tf; } },
        { chave: "b", rotulo: "b, largura do banzo (minorante)",
          faces: "largura vista do banzo — a nuvem perde os bordos: a leitura é um MÍNIMO (lê 95 num banzo de 100)",
          tipo: "minorante", cat: function (d) { return d.b; } },
        { chave: "tf", rotulo: "tf, espessura do banzo",
          faces: "espessura lida num bordo acessível do banzo (beirado, topo)",
          tipo: "espessura", cat: function (d) { return d.tf; } },
        { chave: "tff", rotulo: "tf, entre as duas faces do banzo",
          faces: "distância entre a face de FORA e a face de DENTRO do mesmo banzo, vistas de lados diferentes — lê-se uns 3 mm por DEFEITO",
          tipo: "entre_faces", cat: function (d) { return d.tf; } },
        { chave: "tw", rotulo: "tw, espessura da alma",
          faces: "espessura da alma, vista de topo ou num furo/recorte",
          tipo: "espessura", cat: function (d) { return d.tw; } }
      ]
    },
    U: {
      nome: "U laminados (UPN, UPE)",
      nota: "No UPN a face de dentro do banzo é inclinada (8 %): tf é a meio do banzo, e h − tf e tf lidos são aproximados.",
      candidatos: candidatosU,
      medidas: [
        { chave: "hmtf", rotulo: "h − tf, entre faces",
          faces: "face de FORA de um banzo ↔ face de DENTRO do outro",
          tipo: "interior", cat: function (d) { return d.h - d.tf; } },
        { chave: "h", rotulo: "h, altura total",
          faces: "as duas faces de FORA",
          tipo: "exterior", cat: function (d) { return d.h; } },
        { chave: "hm2tf", rotulo: "h − 2·tf, entre faces de dentro",
          faces: "as duas faces de DENTRO dos banzos",
          tipo: "interior2", cat: function (d) { return d.h - 2 * d.tf; } },
        { chave: "b", rotulo: "b, largura do banzo (minorante)",
          faces: "largura vista do banzo — leitura é um mínimo",
          tipo: "minorante", cat: function (d) { return d.b; } },
        { chave: "tf", rotulo: "tf, espessura do banzo",
          faces: "espessura num bordo acessível (no UPN, valor a meio do banzo)",
          tipo: "espessura", cat: function (d) { return d.tf; } },
        { chave: "tff", rotulo: "tf, entre as duas faces do banzo",
          faces: "distância entre a face de FORA e a face de DENTRO do mesmo banzo, vistas de lados diferentes — lê-se uns 3 mm por DEFEITO",
          tipo: "entre_faces", cat: function (d) { return d.tf; } },
        { chave: "tw", rotulo: "tw, espessura da alma",
          faces: "espessura da alma",
          tipo: "espessura", cat: function (d) { return d.tw; } }
      ]
    },
    L: {
      nome: "Cantoneiras (abas iguais e desiguais)",
      candidatos: candidatosL,
      medidas: [
        { chave: "amaior", rotulo: "aba maior (minorante)",
          faces: "comprimento visto da aba maior — a nuvem perde 1 a 3 mm em cada bordo livre",
          tipo: "minorante", cat: function (d) { return d.amaior; } },
        { chave: "amenor", rotulo: "aba menor (minorante)",
          faces: "comprimento visto da aba menor (nas abas iguais, repete a maior)",
          tipo: "minorante", cat: function (d) { return d.amenor; } },
        { chave: "t", rotulo: "t, espessura",
          faces: "entre a face de fora e a de dentro da MESMA aba, ou num bordo",
          tipo: "espessura", cat: function (d) { return d.t; } }
      ]
    },
    T: {
      nome: "T laminados (EN 10055)",
      nota: "No T laminado o banzo e a alma são inclinados (2 % e 1,5 %): h − t é aproximado.",
      candidatos: candidatosT,
      medidas: [
        { chave: "hmt", rotulo: "h − t, entre faces",
          faces: "face de DENTRO da aba ↔ ponta da alma (a leitura típica quando a aba está encostada a outra peça)",
          tipo: "interior", cat: function (d) { return d.h - d.t; } },
        { chave: "h", rotulo: "h, altura total",
          faces: "topo da aba ↔ ponta da alma (as duas vistas)",
          tipo: "exterior", cat: function (d) { return d.h; } },
        { chave: "b", rotulo: "b, largura da aba (minorante)",
          faces: "largura vista da aba — leitura é um mínimo",
          tipo: "minorante", cat: function (d) { return d.b; } },
        { chave: "t", rotulo: "t, espessura",
          faces: "espessura da aba ou da alma num bordo",
          tipo: "espessura", cat: function (d) { return d.t; } }
      ]
    },
    TUBO: {
      nome: "Tubos (CHS, SHS, RHS — EN 10219)",
      candidatos: candidatosTubo,
      medidas: [
        { chave: "dmaior", rotulo: "maior dimensão exterior",
          faces: "entre faces OPOSTAS (as duas exteriores); no CHS, o diâmetro",
          tipo: "exterior", cat: function (d) { return d.dmaior; } },
        { chave: "dmenor", rotulo: "menor dimensão exterior",
          faces: "entre as outras duas faces opostas (no CHS e no SHS repete a maior)",
          tipo: "exterior", cat: function (d) { return d.dmenor; } },
        { chave: "t", rotulo: "t, espessura da parede",
          faces: "num topo aberto ou furo (raro na nuvem)",
          tipo: "espessura", cat: function (d) { return d.t; } }
      ]
    }
  };

  // --- identificação --------------------------------------------------------
  // medidas: [{chave, valor (mm, JÁ corrigido da inclinação)}]
  // Devolve { compativeis: [...], excluidos: [...], sugestao }
  function identificar(familiaChave, medidas, af) {
    var fam = FAMILIAS[familiaChave];
    if (!fam) throw new Error("família desconhecida: " + familiaChave);
    var defs = {};
    fam.medidas.forEach(function (m) { defs[m.chave] = m; });

    var avaliados = fam.candidatos().map(function (c) {
      var desvios = [], fora = [], score = 0;
      medidas.forEach(function (med) {
        var def = defs[med.chave];
        var cat = def.cat(c.dims);
        var j = janela(def.tipo, af);
        var d = cat - med.valor;        // positivo: catálogo acima da leitura
        var ok = d >= -j.abaixo && d <= j.acima;
        var meia = Math.max((j.abaixo + j.acima) / 2, 0.5);
        desvios.push({ chave: med.chave, rotulo: def.rotulo, lido: med.valor,
                       cat: cat, desvio: d, ok: ok, janela: j });
        if (!ok) fora.push(desvios[desvios.length - 1]);
        score += Math.pow((d - esperado(def.tipo, j)) / meia, 2);
      });
      score = medidas.length ? Math.sqrt(score / medidas.length) : 0;
      return { des: c.des, serie: c.serie, dims: c.dims,
               desvios: desvios, fora: fora, score: score };
    });

    var compativeis = avaliados.filter(function (a) { return a.fora.length === 0; });
    compativeis.sort(function (a, b) { return a.score - b.score; });

    var excluidos = avaliados.filter(function (a) { return a.fora.length > 0; });
    excluidos.forEach(function (a) {
      a.excesso = a.fora.reduce(function (s, f) {
        var j = f.janela;
        var e = f.desvio > j.acima ? f.desvio - j.acima : -j.abaixo - f.desvio;
        return s + e;
      }, 0);
    });
    excluidos.sort(function (a, b) { return a.excesso - b.excesso; });

    // sugestão: a medida por fazer que mais separa os compatíveis
    var sugestao = null;
    if (compativeis.length > 1) {
      var usadas = {};
      medidas.forEach(function (m) { usadas[m.chave] = true; });
      if (usadas.tf || usadas.tff) usadas.tf = usadas.tff = true;   // a mesma grandeza
      var melhor = null;
      fam.medidas.forEach(function (def) {
        if (usadas[def.chave]) return;
        var vals = {};
        compativeis.forEach(function (c) {
          vals[def.cat(c.dims).toFixed(1)] = true;
        });
        var distintos = Object.keys(vals).map(Number).sort(function (a, b) { return a - b; });
        var gama = distintos.length > 1 ? distintos[distintos.length - 1] - distintos[0] : 0;
        var pontos = distintos.length + gama / 100;
        // preferir dimensões exteriores às espessuras, em igualdade
        if (def.tipo !== "espessura") pontos += 0.5;
        if (!melhor || pontos > melhor.pontos) {
          melhor = { def: def, distintos: distintos, pontos: pontos };
        }
      });
      if (melhor && melhor.distintos.length > 1) {
        sugestao = { chave: melhor.def.chave, rotulo: melhor.def.rotulo,
                     valores: melhor.distintos };
      }
    }

    return { compativeis: compativeis, excluidos: excluidos.slice(0, 5),
             sugestao: sugestao, total: avaliados.length };
  }

  return {
    AFINACAO_OMISSAO: AFINACAO_OMISSAO,
    FAMILIAS: FAMILIAS,
    janela: janela,
    esperado: esperado,
    corrigir: corrigir,
    identificar: identificar
  };
})();

if (typeof module !== "undefined" && module.exports) module.exports = Identificar;
