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
    espessura: 1.5,         // simétrica
    folga: 14.0             // cantoneiras duplas: maior afastamento entre as duas (chapa de nó)
  };

  function janela(tipo, af) {
    af = af || AFINACAO_OMISSAO;
    switch (tipo) {
      case "interior": return { abaixo: af.interior_abaixo, acima: af.interior_acima };
      case "interior2": return { abaixo: af.interior2_abaixo, acima: af.interior_acima };
      case "exterior": return { abaixo: af.exterior, acima: af.exterior };
      case "minorante": return { abaixo: af.minorante_abaixo, acima: af.minorante_acima };
      case "espessura": return { abaixo: af.espessura, acima: af.espessura };
      case "folga": return { abaixo: af.folga, acima: af.espessura };
      case "entre_faces": return { abaixo: af.interior_acima, acima: af.interior_abaixo };
    }
    throw new Error("tipo de janela desconhecido: " + tipo);
  }

  // Desvio esperado (catálogo − leitura, mm), limitado à janela em uso.
  var DESVIO_ESPERADO = { interior: -3.0, interior2: -6.0, entre_faces: 3.0, folga: -6.0 };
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
    var out = PERFIS_LT.T.linhas.map(function (l) {
      return { des: l[0], serie: "T", dims: { h: l[1], b: l[2], t: l[3], tw: l[3], r: l[4] } };
    });
    // meios perfis: um I ou H cortado a meio da alma
    ["IPE", "HEA", "HEB"].forEach(function (serie) {
      PERFIS[serie].linhas.forEach(function (l) {
        out.push({ des: "½ " + l[0], serie: "½ " + serie, dims: { h: l[1] / 2, b: l[2], t: l[4], tw: l[3], r: l[5] } });
      });
    });
    return out;
  }

  // Duas cantoneiras costas com costas. aj: aba encostada; as: aba saliente.
  function candidatosLL() {
    var out = [];
    PERFIS_LT.Liguais.linhas.forEach(function (l) {
      out.push({ des: "2 " + l[0], serie: "2 L iguais", dims: { aj: l[1], as: l[1], t: l[2], r: l[3] } });
    });
    PERFIS_LT.Ldesiguais.linhas.forEach(function (l) {
      out.push({ des: "2 " + l[0] + " (maiores juntas)", serie: "2 L desiguais", dims: { aj: l[1], as: l[2], t: l[3], r: l[4] } });
      out.push({ des: "2 " + l[0] + " (menores juntas)", serie: "2 L desiguais", dims: { aj: l[2], as: l[1], t: l[3], r: l[4] } });
    });
    return out;
  }

  function candidatosTubo() {
    var out = [], vistos = {};
    function f(v) { return String(v).replace(".", ","); }
    function junta(des, serie, dmaior, dmenor, t) {
      if (vistos[des]) return;
      vistos[des] = true;
      out.push({ des: des, serie: serie, dims: { dmaior: dmaior, dmenor: dmenor, t: t } });
    }
    if (typeof PERFIS_TUBULARES !== "undefined") {
      PERFIS_TUBULARES.CHS.linhas.forEach(function (l) {
        junta("CHS " + f(l[0]) + "×" + f(l[1]), "CHS", l[0], l[0], l[1]);
      });
      PERFIS_TUBULARES.SHS.linhas.forEach(function (l) {
        junta("SHS " + f(l[0]) + "×" + f(l[0]) + "×" + f(l[1]), "SHS", l[0], l[0], l[1]);
      });
      PERFIS_TUBULARES.RHS.linhas.forEach(function (l) {
        junta("RHS " + f(l[0]) + "×" + f(l[1]) + "×" + f(l[2]), "RHS",
              Math.max(l[0], l[1]), Math.min(l[0], l[1]), l[2]);
      });
    }
    return out;
  }

  // --- área da secção -------------------------------------------------------
  // Em cm², calculada em seccao.js (cópia do Steel_Frames, conferida com os fabricantes).
  var areas = null;
  function area(des) {
    if (!areas) {
      areas = {};
      [["todos", "propriedades"], ["todosU", "propriedadesU"], ["todosLT", "propriedadesLT"],
       ["todosTubos", "propriedadesTubo"]].forEach(function (x) {
        Seccao[x[0]]().forEach(function (p) { areas[p.nome] = Seccao[x[1]](p).A; });
      });
    }
    if (des.indexOf("½ ") === 0) return areas[des.slice(2)] / 2;
    if (des.indexOf("2 L") === 0) return 2 * areas[des.slice(2).replace(/ \(.*/, "")];
    return areas[des];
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
        { chave: "amaiord", rotulo: "aba maior − t, vista por dentro (minorante)",
          faces: "da face de DENTRO da outra aba até à ponta, quando a de fora não se vê: falta-lhe a espessura",
          tipo: "minorante", soNuvem: true, cat: function (d) { return d.amaior - d.t; } },
        { chave: "amenord", rotulo: "aba menor − t, vista por dentro (minorante)",
          faces: "o mesmo, na aba menor",
          tipo: "minorante", soNuvem: true, cat: function (d) { return d.amenor - d.t; } },
        { chave: "t", rotulo: "t, espessura",
          faces: "entre a face de fora e a de dentro da MESMA aba, ou num bordo",
          tipo: "espessura", cat: function (d) { return d.t; } }
      ]
    },
    T: {
      nome: "T laminados (EN 10055) e meios perfis (½ IPE, ½ HEA, ½ HEB)",
      nota: "No T laminado o banzo e a alma são inclinados (2 % e 1,5 %): h − t é aproximado. Nos meios perfis, h é metade da altura, sem descontar o corte.",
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
        { chave: "hponta", rotulo: "h, até à ponta da alma",
          faces: "da aba até onde a nuvem mostra a ponta da alma — é um mínimo",
          tipo: "minorante", cat: function (d) { return d.h; } },
        { chave: "sal", rotulo: "saliência da aba, de um só lado",
          faces: "da face da alma até à ponta da aba, quando só se vê um lado — é um mínimo",
          tipo: "minorante", cat: function (d) { return (d.b - d.tw) / 2; } },
        { chave: "t", rotulo: "t, espessura da aba",
          faces: "espessura da aba, entre faces ou num bordo",
          tipo: "espessura", cat: function (d) { return d.t; } },
        { chave: "tw", rotulo: "tw, espessura da alma",
          faces: "espessura da alma (no T laminado é igual à da aba)",
          tipo: "espessura", cat: function (d) { return d.tw; } }
      ]
    },
    LL: {
      nome: "Cantoneiras duplas, costas com costas",
      nota: "A folga entre as duas cantoneiras (chapa de nó) não se conhece: a espessura das duas abas juntas só diz o máximo de t.",
      candidatos: candidatosLL,
      medidas: [
        { chave: "junta", rotulo: "aba encostada (minorante)",
          faces: "da aba saliente até à ponta das abas encostadas — é um mínimo",
          tipo: "minorante", cat: function (d) { return d.aj; } },
        { chave: "sal", rotulo: "parte saliente da outra aba (minorante)",
          faces: "da face da aba encostada até à ponta da aba saliente: aba − t — é um mínimo",
          tipo: "minorante", cat: function (d) { return d.as - d.t; } },
        { chave: "esp2", rotulo: "as duas abas juntas, com a folga",
          faces: "entre as duas faces visíveis das abas encostadas: 2·t mais a folga da chapa",
          tipo: "folga", cat: function (d) { return 2 * d.t; } },
        { chave: "t", rotulo: "t, espessura de uma cantoneira",
          faces: "espessura de uma aba, entre faces ou num bordo",
          tipo: "espessura", cat: function (d) { return d.t; } }
      ]
    },
    TUBO: {
      nome: "Tubos (CHS, SHS, RHS — EN 10219)",
      formas: { CHS: "redondo", RET: "quadrado ou retangular" },
      candidatos: candidatosTubo,
      medidas: [
        { chave: "dmaior", rotulo: "maior dimensão exterior",
          faces: "entre faces OPOSTAS (as duas exteriores); no CHS, o diâmetro",
          tipo: "exterior", cat: function (d) { return d.dmaior; } },
        { chave: "dmenor", rotulo: "menor dimensão exterior",
          faces: "entre as outras duas faces opostas (no CHS e no SHS repete a maior)",
          tipo: "exterior", cat: function (d) { return d.dmenor; } },
        { chave: "dmaiorm", rotulo: "maior dimensão, de uma face até ao bordo",
          faces: "quando a face oposta não se vê: da face vista até onde a outra parede acaba — é um MÍNIMO",
          tipo: "minorante", cat: function (d) { return d.dmaior; } },
        { chave: "dmenorm", rotulo: "menor dimensão, de uma face até ao bordo",
          faces: "o mesmo, na outra direção",
          tipo: "minorante", cat: function (d) { return d.dmenor; } },
        { chave: "t", rotulo: "t, espessura da parede",
          faces: "num topo aberto ou furo (raro na nuvem)",
          tipo: "espessura", cat: function (d) { return d.t; } }
      ]
    }
  };

  // --- identificação --------------------------------------------------------
  // medidas: [{chave, valor (mm, JÁ corrigido da inclinação)}]
  // forma (só nos tubos): "CHS" ou "RET"; sem ela, contam todos.
  // Devolve { compativeis: [...], excluidos: [...], sugestao }; nos tubos sem espessura
  // medida, cada tamanho aparece uma só vez, com todas as suas espessuras.
  function identificar(familiaChave, medidas, af, forma) {
    var fam = FAMILIAS[familiaChave];
    if (!fam) throw new Error("família desconhecida: " + familiaChave);
    var defs = {};
    fam.medidas.forEach(function (m) { defs[m.chave] = m; });

    var avaliados = fam.candidatos().filter(function (c) {
      return !fam.formas || !fam.formas[forma] || (forma === "CHS") === (c.serie === "CHS");
    }).map(function (c) {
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
      [["tf", "tff"], ["amaior", "amaiord"], ["amenor", "amenord"], ["b", "sal"], ["h", "hponta"], ["dmaior", "dmaiorm"], ["dmenor", "dmenorm"]].forEach(function (g) {   // a mesma grandeza
        if (usadas[g[0]] || usadas[g[1]]) usadas[g[0]] = usadas[g[1]] = true;
      });
      if (forma === "CHS") usadas.dmenor = usadas.dmenorm = true;
      var melhor = null;
      fam.medidas.forEach(function (def) {
        if (usadas[def.chave] || def.soNuvem) return;    // à fita mede-se a aba inteira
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

    if (familiaChave === "TUBO" && !medidas.some(function (m) { return m.chave === "t"; })) {
      compativeis = porTamanho(compativeis);
      excluidos = porTamanho(excluidos);
    }
    [compativeis, excluidos].forEach(function (lista) {
      lista.forEach(function (a) {
        a.area = area(a.nomes ? a.nomes[0] : a.des);
        a.areaMax = a.nomes ? area(a.nomes[a.nomes.length - 1]) : a.area;
      });
    });
    return { compativeis: compativeis, excluidos: excluidos.slice(0, 5),
             sugestao: sugestao, total: avaliados.length };
  }

  // Junta os tubos do mesmo tamanho: des sem a espessura, espessuras e nomes por ordem crescente.
  function porTamanho(lista) {
    var grupos = {}, out = [];
    lista.forEach(function (a) {
      var des = a.des.slice(0, a.des.lastIndexOf("×")), g = grupos[des];
      if (!g) { g = grupos[des] = Object.assign({}, a, { des: des, todos: [] }); out.push(g); }
      g.todos.push(a);
    });
    out.forEach(function (g) {
      g.todos.sort(function (a, b) { return a.dims.t - b.dims.t; });
      g.espessuras = g.todos.map(function (a) { return a.dims.t; });
      g.nomes = g.todos.map(function (a) { return a.des; });
      g.dims = g.todos[0].dims;
      delete g.todos;
    });
    return out;
  }

  // Texto da área, com a diferença para a menor da lista: é o que diz qual das peças
  // tem menos secção. Sem a espessura dos tubos a comparação não tem sentido: só se dá a gama.
  // Devolve { valor, nota }.
  function textoArea(a, lista) {
    function f(v, c) { return v.toFixed(c).replace(".", ","); }
    var min = Math.min.apply(null, lista.map(function (x) { return x.area; }));
    var valor = a.areaMax > a.area ? f(a.area, 1) + " a " + f(a.areaMax, 1) : f(a.area, 1);
    var p = Math.round((a.area / min - 1) * 100);
    if (lista.length < 2 || lista.some(function (x) { return x.espessuras; })) return { valor: valor, nota: "" };
    return { valor: valor, nota: a.area === min ? "a menor" : "+" + p + " %" };
  }

  var NOTA_AREA_TUBOS = "A área vai da parede mais fina à mais grossa do catálogo: sem medir a espessura, não se pode " +
    "dizer qual dos tubos resiste mais.";
  var NOTA_AREA = "A área da secção ordena a resistência à tração e o peso próprio. Numa barra comprimida e esbelta " +
    "conta também a encurvadura, e a ordem pode ser outra.";

  return {
    NOTA_AREA: NOTA_AREA,
    NOTA_AREA_TUBOS: NOTA_AREA_TUBOS,
    area: area,
    textoArea: textoArea,
    AFINACAO_OMISSAO: AFINACAO_OMISSAO,
    FAMILIAS: FAMILIAS,
    janela: janela,
    esperado: esperado,
    corrigir: corrigir,
    identificar: identificar
  };
})();

if (typeof module !== "undefined" && module.exports) module.exports = Identificar;
