/*
 * Perfis da Nuvem — amostras de nuvem de pontos (sem DOM, testável em node).
 *
 * Lê um LAS, encontra o eixo da peça, roda a nuvem para a secção e procura as
 * faces: banzos e alma de um I, H ou U; abas de uma cantoneira; paredes de um
 * tubo quadrado ou retangular; aba e alma de um T ou de duas cantoneiras. Nos tubos redondos ajusta um cilindro.
 *
 * Eixo: todas as faces de um perfil são paralelas ao eixo, logo o eixo é a
 * direção perpendicular a todas as normais locais. A direção principal dos
 * pontos (PCA) não serve: numa amostra curta a maior dimensão é a da secção.
 * O resultado afina-se com a inclinação residual das próprias faces.
 *
 * Referencial da secção (mm, centrado na amostra):
 *   u — perpendicular aos banzos (direção de h), virado para cima;
 *   v — paralelo aos banzos (direção de b);
 *   s — ao longo do eixo.
 */
"use strict";

var Nuvem = (function () {

  var MAX_PONTOS = 40000;   // acima disto, a amostra é reduzida por igual

  // --- leitura de LAS ---------------------------------------------------------
  // Normais gravadas no ficheiro (o CloudCompare guarda-as em campos extra, NormalX, NormalY e
  // NormalZ). Devolve [{ p: posição no registo, d: precisão dupla }] ou null.
  var BASE_LAS = [20, 28, 26, 34, 57, 63, 30, 36, 38, 59, 67];
  function camposNormais(dv, cabecalho, inicio, formato, tamanho) {
    function texto(p, n) {
      var x = "";
      for (var i = 0; i < n && dv.getUint8(p + i); i++) x += String.fromCharCode(dv.getUint8(p + i));
      return x;
    }
    var p = cabecalho, nv = dv.getUint32(100, true), onde = BASE_LAS[formato], c = [null, null, null];
    if (onde === undefined) return null;
    for (var k = 0; k < nv && p + 54 <= inicio; k++) {
      var longo = dv.getUint16(p + 20, true);
      if (p + 54 + longo > inicio) return null;
      if (texto(p + 2, 16) === "LASF_Spec" && dv.getUint16(p + 18, true) === 4) {
        for (var q = p + 54; q + 192 <= p + 54 + longo; q += 192) {
          var tipo = dv.getUint8(q + 2), nome = /^n(?:ormal)?[ _]?([xyz])$/i.exec(texto(q + 4, 32).trim());
          var bytes = tipo ? [1, 1, 2, 2, 4, 4, 8, 8, 4, 8][(tipo - 1) % 10] * Math.ceil(tipo / 10) : dv.getUint8(q + 3);
          if (nome && (tipo === 9 || tipo === 10)) c["xyz".indexOf(nome[1].toLowerCase())] = { p: onde, d: tipo === 10 };
          onde += bytes;
        }
      }
      p += 54 + longo;
    }
    return c[0] && c[1] && c[2] && onde <= tamanho ? c : null;
  }

  // As normais só servem para saber de que lado se viu a face se apontarem para o scanner. Se
  // nenhuma olhar para baixo, podem ter sido orientadas por convenção (o «+Z» que o CloudCompare
  // propõe ao calculá-las), e aí diriam «de fora» a uma face vista por dentro: não se usam.
  function normaisOrientadas(M, n) {
    var baixo = 0;
    for (var i = 0; i < n; i++) if (M[3 * i + 2] < -0.02) baixo++;
    return baixo >= 0.005 * n;
  }

  function lerLAS(buffer) {
    var dv = new DataView(buffer);
    if (buffer.byteLength < 227 || dv.getUint32(0, false) !== 0x4C415346) {
      throw new Error("o ficheiro não é um LAS");
    }
    var menor = dv.getUint8(25);
    var inicio = dv.getUint32(96, true);
    var formato = dv.getUint8(104);
    var tamanho = dv.getUint16(105, true);
    if (formato & 0xC0) {
      throw new Error("o ficheiro está comprimido (LAZ): guarde-o como LAS no CloudCompare");
    }
    var n = dv.getUint32(107, true);
    if (menor >= 4 && buffer.byteLength >= 255) {
      var n14 = dv.getUint32(247, true) + dv.getUint32(251, true) * 4294967296;
      if (n14 > 0) n = n14;
    }
    if (!n) throw new Error("o ficheiro não tem pontos");
    if (tamanho < 20 || inicio + n * tamanho > buffer.byteLength) {
      throw new Error("o ficheiro está incompleto");
    }
    var esc = [131, 139, 147].map(function (p) { return dv.getFloat64(p, true); });
    var off = [155, 163, 171].map(function (p) { return dv.getFloat64(p, true); });
    var passo = Math.max(1, n / MAX_PONTOS);
    var m = Math.floor(n / passo);
    // origem no primeiro ponto, em inteiros: não se perde precisão com coordenadas grandes
    var o = [0, 4, 8].map(function (d) { return dv.getInt32(inicio + d, true); });
    var xyz = new Float64Array(3 * m);
    var campos = camposNormais(dv, dv.getUint16(94, true), inicio, formato, tamanho), nor = campos && new Float32Array(3 * m);
    for (var i = 0; i < m; i++) {
      var p = inicio + Math.floor(i * passo) * tamanho;
      for (var k = 0; k < 3; k++) {
        xyz[3 * i + k] = (dv.getInt32(p + 4 * k, true) - o[k]) * esc[k] * 1000;   // mm
        if (nor) nor[3 * i + k] = campos[k].d ? dv.getFloat64(p + campos[k].p, true) : dv.getFloat32(p + campos[k].p, true);
      }
    }
    if (nor && !normaisOrientadas(nor, m)) nor = null;
    return { xyz: xyz, n: m, total: n, nor: nor,
             origem: o.map(function (v, k) { return v * esc[k] + off[k]; }) };
  }

  // --- álgebra --------------------------------------------------------------
  function escalar(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function externo(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function unitario(a) {
    var m = Math.sqrt(escalar(a, a));
    return [a[0] / m, a[1] / m, a[2] / m];
  }

  // Valores e vetores próprios de uma matriz simétrica 3×3 (Jacobi), por ordem crescente.
  function proprios(M) {
    var A = [M[0].slice(), M[1].slice(), M[2].slice()];
    var V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    var pares = [[0, 1], [0, 2], [1, 2]];
    for (var volta = 0; volta < 30; volta++) {
      var fora = Math.abs(A[0][1]) + Math.abs(A[0][2]) + Math.abs(A[1][2]);
      if (fora <= 1e-14 * (Math.abs(A[0][0]) + Math.abs(A[1][1]) + Math.abs(A[2][2]))) break;
      for (var q = 0; q < 3; q++) {
        var i = pares[q][0], j = pares[q][1];
        if (A[i][j] === 0) continue;
        var th = (A[j][j] - A[i][i]) / (2 * A[i][j]);
        var t = (th >= 0 ? 1 : -1) / (Math.abs(th) + Math.sqrt(th * th + 1));
        var c = 1 / Math.sqrt(t * t + 1), s = t * c, k, x, y;
        for (k = 0; k < 3; k++) { x = A[k][i]; y = A[k][j]; A[k][i] = c * x - s * y; A[k][j] = s * x + c * y; }
        for (k = 0; k < 3; k++) { x = A[i][k]; y = A[j][k]; A[i][k] = c * x - s * y; A[j][k] = s * x + c * y; }
        for (k = 0; k < 3; k++) { x = V[k][i]; y = V[k][j]; V[k][i] = c * x - s * y; V[k][j] = s * x + c * y; }
      }
    }
    return [0, 1, 2].map(function (k) {
      return { valor: A[k][k], vetor: [V[0][k], V[1][k], V[2][k]] };
    }).sort(function (a, b) { return a.valor - b.valor; });
  }

  function mediana(lista) {
    if (!lista.length) return NaN;
    var l = Array.prototype.slice.call(lista).sort(function (a, b) { return a - b; });
    var m = l.length >> 1;
    return l.length % 2 ? l[m] : (l[m - 1] + l[m]) / 2;
  }

  function quantil(lista, f) {
    var l = Array.prototype.slice.call(lista).sort(function (a, b) { return a - b; });
    var x = f * (l.length - 1), i = Math.floor(x);
    return i + 1 < l.length ? l[i] + (x - i) * (l[i + 1] - l[i]) : l[i];
  }

  // --- normais locais ---------------------------------------------------------
  // Plano dos k vizinhos mais próximos; a procura faz-se numa grelha de cubos.
  function normais(xyz, n, k) {
    var min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity], i, d;
    for (i = 0; i < n; i++) for (d = 0; d < 3; d++) {
      var x = xyz[3 * i + d];
      if (x < min[d]) min[d] = x;
      if (x > max[d]) max[d] = x;
    }
    var dim = max.map(function (m, e) { return Math.max(m - min[e], 1); });
    // lado do cubo: parte de uma estimativa e encolhe até haver poucos pontos por cubo
    var area = dim[0] * dim[1] + dim[0] * dim[2] + dim[1] * dim[2];
    var lado = Math.max(Math.sqrt(area / n * k / 3), 1), nc, grelha;
    function cel(i, d) { return Math.floor((xyz[3 * i + d] - min[d]) / lado); }
    for (;;) {
      nc = dim.map(function (m) { return Math.floor(m / lado) + 1; });
      grelha = new Map();
      for (i = 0; i < n; i++) {
        var ch = (cel(i, 0) * nc[1] + cel(i, 1)) * nc[2] + cel(i, 2);
        var g = grelha.get(ch);
        if (g) g.push(i); else grelha.set(ch, [i]);
      }
      if (n / grelha.size <= 6 || lado < 0.5) break;
      lado *= 0.7;
    }
    var nrm = new Float64Array(3 * n), rug = new Float64Array(n);
    for (i = 0; i < n; i++) {
      var c = [cel(i, 0), cel(i, 1), cel(i, 2)], viz = [], anel = 1;
      for (; anel <= 6; anel++) {
        viz = [];
        for (var a = Math.max(0, c[0] - anel); a <= Math.min(nc[0] - 1, c[0] + anel); a++)
          for (var b = Math.max(0, c[1] - anel); b <= Math.min(nc[1] - 1, c[1] + anel); b++)
            for (var e = Math.max(0, c[2] - anel); e <= Math.min(nc[2] - 1, c[2] + anel); e++) {
              var lst = grelha.get((a * nc[1] + b) * nc[2] + e);
              if (!lst) continue;
              for (var j = 0; j < lst.length; j++) {
                var p = lst[j];
                var dx = xyz[3 * p] - xyz[3 * i], dy = xyz[3 * p + 1] - xyz[3 * i + 1], dz = xyz[3 * p + 2] - xyz[3 * i + 2];
                viz.push([dx * dx + dy * dy + dz * dz, dx, dy, dz]);
              }
            }
        if (viz.length >= k) break;
      }
      if (viz.length < 4) { rug[i] = 1; continue; }
      viz.sort(function (p, q) { return p[0] - q[0]; });
      if (viz.length > k) viz.length = k;
      var m = [0, 0, 0], C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], r, s;
      viz.forEach(function (q) { m[0] += q[1]; m[1] += q[2]; m[2] += q[3]; });
      m = m.map(function (v) { return v / viz.length; });
      viz.forEach(function (q) {
        var w = [q[1] - m[0], q[2] - m[1], q[3] - m[2]];
        for (r = 0; r < 3; r++) for (s = 0; s < 3; s++) C[r][s] += w[r] * w[s];
      });
      var pr = proprios(C), soma = pr[0].valor + pr[1].valor + pr[2].valor;
      nrm[3 * i] = pr[0].vetor[0]; nrm[3 * i + 1] = pr[0].vetor[1]; nrm[3 * i + 2] = pr[0].vetor[2];
      rug[i] = soma > 0 ? pr[0].valor / soma : 1;
    }
    return { nrm: nrm, rug: rug };
  }

  // --- eixo da peça --------------------------------------------------------------
  function eixoPelasNormais(N, n) {
    var lim = quantil(N.rug, 0.6), idx = [], i;
    for (i = 0; i < n; i++) if (N.rug[i] <= lim) idx.push(i);
    var peso = new Float64Array(n).fill(1), pr = null;
    for (var volta = 0; volta < 25; volta++) {
      var M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
      idx.forEach(function (i) {
        for (var r = 0; r < 3; r++) for (var s = 0; s < 3; s++) {
          M[r][s] += peso[i] * N.nrm[3 * i + r] * N.nrm[3 * i + s];
        }
      });
      pr = proprios(M);
      var a = pr[0].vetor;
      idx.forEach(function (i) {
        var q = (N.nrm[3 * i] * a[0] + N.nrm[3 * i + 1] * a[1] + N.nrm[3 * i + 2] * a[2]) / 0.05;
        peso[i] = 1 / Math.pow(1 + q * q, 2);
      });
    }
    // com uma só direção de faces, o eixo fica por determinar
    return { eixo: pr[0].vetor, firmeza: pr[1].valor / (pr[2].valor || 1) };
  }

  // --- secção -----------------------------------------------------------------
  function nitidez(q) {
    var min = Infinity, max = -Infinity, i;
    for (i = 0; i < q.length; i++) { if (q[i] < min) min = q[i]; if (q[i] > max) max = q[i]; }
    var h = new Float64Array(Math.ceil(max - min) + 2), s = 0;
    for (i = 0; i < q.length; i++) h[Math.floor(q[i] - min)]++;
    for (i = 0; i < h.length; i++) s += h[i] * h[i];
    return s;
  }

  function rodar(p, q, t) {
    var c = Math.cos(t), s = Math.sin(t), n = p.length;
    var a = new Float64Array(n), b = new Float64Array(n);
    for (var i = 0; i < n; i++) { a[i] = p[i] * c + q[i] * s; b[i] = -p[i] * s + q[i] * c; }
    return [a, b];
  }

  function melhorRotacao(p, q) {
    function valor(g) {
      var r = rodar(p, q, g * Math.PI / 180);
      return nitidez(r[0]) + nitidez(r[1]);
    }
    function procura(de, ate, passo) {
      var melhor = de, top = -1;
      for (var g = de; g <= ate + 1e-9; g += passo) {
        var v = valor(g);
        if (v > top) { top = v; melhor = g; }
      }
      return melhor;
    }
    var g = procura(-45, 44.5, 0.5);
    return procura(g - 0.5, g + 0.5, 0.05);
  }

  // Nuvem no referencial (u, v, s) dado, centrada na mediana.
  function projetar(nuvem, base) {
    var n = nuvem.n, X = nuvem.xyz, sai = [base.u, base.v, base.a].map(function (d) {
      var q = new Float64Array(n);
      for (var i = 0; i < n; i++) q[i] = X[3 * i] * d[0] + X[3 * i + 1] * d[1] + X[3 * i + 2] * d[2];
      var m = (quantil(q, 0.01) + quantil(q, 0.99)) / 2;
      for (i = 0; i < n; i++) q[i] -= m;
      return q;
    });
    return { u: sai[0], v: sai[1], s: sai[2] };
  }

  function componentes(N, n, dir) {
    var c = new Float64Array(n);
    for (var i = 0; i < n; i++) {
      c[i] = Math.abs(N.nrm[3 * i] * dir[0] + N.nrm[3 * i + 1] * dir[1] + N.nrm[3 * i + 2] * dir[2]);
    }
    return c;
  }

  // Componente com sinal das normais do ficheiro segundo uma direção.
  function aoLongo(M, n, dir) {
    var c = new Float32Array(n);
    for (var i = 0; i < n; i++) c[i] = M[3 * i] * dir[0] + M[3 * i + 1] * dir[1] + M[3 * i + 2] * dir[2];
    return c;
  }

  // --- picos (faces) ------------------------------------------------------------
  // Densidade suavizada de uma lista de posições, em passos de 0,25 mm.
  var PASSO = 0.25;
  function densidade(q, sigma) {
    if (!q.length) return { min: 0, d: new Float64Array(1) };
    var min = Infinity, max = -Infinity, i, j;
    for (i = 0; i < q.length; i++) { if (q[i] < min) min = q[i]; if (q[i] > max) max = q[i]; }
    min -= 5; max += 5;
    var nb = Math.ceil((max - min) / PASSO) + 1, h = new Float64Array(nb), d = new Float64Array(nb);
    for (i = 0; i < q.length; i++) h[Math.round((q[i] - min) / PASSO)]++;
    var m = Math.ceil(3 * sigma / PASSO), w = [], sw = 0;
    for (j = -m; j <= m; j++) { w.push(Math.exp(-0.5 * Math.pow(j * PASSO / sigma, 2))); sw += w[j + m]; }
    for (i = 0; i < nb; i++) {
      if (!h[i]) continue;
      for (j = -m; j <= m; j++) if (i + j >= 0 && i + j < nb) d[i + j] += h[i] * w[j + m] / sw;
    }
    return { min: min, d: d };
  }

  // Posição da face junto a «pos»: mediana dos pontos a menos de 2 mm, repetida até parar.
  function encostar(q, pos, meia) {
    meia = meia || 2;
    var sel = [];
    for (var volta = 0; volta < 12; volta++) {
      sel = [];
      for (var i = 0; i < q.length; i++) if (Math.abs(q[i] - pos) <= meia) sel.push(q[i]);
      if (sel.length < 5) return null;
      var novo = mediana(sel);
      if (Math.abs(novo - pos) < 0.01) { pos = novo; break; }
      pos = novo;
    }
    var m = sel.reduce(function (a, b) { return a + b; }, 0) / sel.length;
    var dp = Math.sqrt(sel.reduce(function (a, b) { return a + (b - m) * (b - m); }, 0) / sel.length);
    return { pos: pos, n: sel.length, ruido: dp };
  }

  function picos(q, minimoRel) {
    var D = densidade(q, 0.8), d = D.d, max = 0, i, out = [];
    for (i = 0; i < d.length; i++) if (d[i] > max) max = d[i];
    for (i = 1; i < d.length - 1; i++) {
      if (d[i] >= d[i - 1] && d[i] > d[i + 1] && d[i] >= minimoRel * max) {
        var e = encostar(q, D.min + i * PASSO);
        if (e && e.n >= 10) { e.altura = d[i]; out.push(e); }
      }
    }
    // funde os picos a menos de 2,5 mm (fica o mais alto)
    out.sort(function (a, b) { return b.altura - a.altura; });
    var fica = [];
    out.forEach(function (p) {
      if (fica.every(function (f) { return Math.abs(f.pos - p.pos) >= 2.5; })) fica.push(p);
    });
    return fica.sort(function (a, b) { return a.pos - b.pos; });
  }

  // --- preparação: referencial da secção ------------------------------------------
  function baseDe(a, u) {            // eixo a, direção u (perpendicular aos banzos)
    var e = escalar(a, u);
    u = unitario([u[0] - e * a[0], u[1] - e * a[1], u[2] - e * a[2]]);
    if (u[2] < -0.05 || (Math.abs(u[2]) <= 0.05 && u[0] + 0.01 * u[1] < 0)) u = u.map(function (x) { return -x; });
    return { a: a, u: u, v: externo(a, u) };
  }
  function rodarBase(base, graus) {
    var g = graus * Math.PI / 180, c = Math.cos(g), s = Math.sin(g);
    return { a: base.a,
             u: base.u.map(function (x, i) { return x * c + base.v[i] * s; }),
             v: base.u.map(function (x, i) { return -x * s + base.v[i] * c; }) };
  }
  function filtrar(q, cond) {
    var out = [];
    for (var i = 0; i < q.length; i++) if (cond(i)) out.push(q[i]);
    return out;
  }

  // As duas faces mais povoadas a mais de 40 mm uma da outra.
  function parAfastado(q) {
    var pk = picos(q, 0.02).sort(function (a, b) { return b.n - a.n; });
    if (!pk.length) return null;
    for (var i = 1; i < pk.length; i++) {
      if (Math.abs(pk[i].pos - pk[0].pos) >= 40) return [pk[0], pk[i]];
    }
    return null;
  }

  // Reta q = a + b·x + c·y por mínimos quadrados (x, y centrados); devolve declives.
  function declives(q, x, y, idx) {
    var n = idx.length, mq = 0, mx = 0, my = 0;
    idx.forEach(function (i) { mq += q[i]; mx += x[i]; my += y[i]; });
    mq /= n; mx /= n; my /= n;
    var xx = 0, yy = 0, xy = 0, qx = 0, qy = 0;
    idx.forEach(function (i) {
      var a = x[i] - mx, b = y[i] - my, d = q[i] - mq;
      xx += a * a; yy += b * b; xy += a * b; qx += a * d; qy += b * d;
    });
    var det = xx * yy - xy * xy;
    if (det <= 1e-6 * xx * yy) return null;
    return { x: (qx * yy - qy * xy) / det, y: (qy * xx - qx * xy) / det, xx: xx, yy: yy };
  }

  function preparar(nuvem) {
    if (nuvem.n < 200) throw new Error("a amostra tem poucos pontos (" + nuvem.n + "): são precisos pelo menos 200");
    var N = normais(nuvem.xyz, nuvem.n, 16);
    var e = eixoPelasNormais(N, nuvem.n), a = e.eixo;
    if (a[2] < 0) a = a.map(function (x) { return -x; });
    var base = baseDe(a, externo(a, Math.abs(a[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0]));
    var P = projetar(nuvem, base);
    base = rodarBase(base, melhorRotacao(P.u, P.v));

    // h é a direção com duas faces povoadas e afastadas (os banzos)
    function forca(b) {
      var Q = projetar(nuvem, b), c = componentes(N, nuvem.n, b.u);
      var par = parAfastado(filtrar(Q.u, function (i) { return c[i] > 0.8; }));
      return par ? par[1].n : 0;
    }
    var b1 = baseDe(a, base.u), b2 = baseDe(a, base.v);
    base = forca(b1) >= forca(b2) ? b1 : b2;

    // afinação: as faces ficam paralelas ao eixo, e a mais comprida define a rotação
    var residual = null;
    for (var volta = 0; volta < 4; volta++) {
      P = projetar(nuvem, base);
      var R = retas(nuvem, N, base, P);
      if (!R) break;
      residual = Math.max(Math.abs(R.tu), Math.abs(R.tv)) * 180 / Math.PI;
      var an = unitario(base.a.map(function (x, i) { return x + R.tu * base.u[i] + R.tv * base.v[i]; }));
      var un = base.u.map(function (x, i) { return x - R.rot * base.v[i]; });
      if (volta < 3) base = baseDe(an, un);
    }
    return { nuvem: nuvem, N: N, base: base, firmeza: e.firmeza, residual: residual };
  }

  function retas(nuvem, N, base, P) {
    var cu = componentes(N, nuvem.n, base.u), cv = componentes(N, nuvem.n, base.v);
    var tu = 0, pu = 0, tv = 0, pv = 0, rot = 0, braco = 0;
    function junta(q, t, c, face, eBanzo) {
      var idx = [];
      for (var i = 0; i < nuvem.n; i++) if (c[i] > 0.8 && Math.abs(q[i] - face.pos) <= 3) idx.push(i);
      if (idx.length < 40) return;
      var d = declives(q, P.s, t, idx);
      if (!d) return;
      if (eBanzo) { tu += d.x * d.xx; pu += d.xx; } else { tv += d.x * d.xx; pv += d.xx; }
      if (d.yy > braco) { braco = d.yy; rot = eBanzo ? d.y : -d.y; }
    }
    var par = parAfastado(filtrar(P.u, function (i) { return cu[i] > 0.8; }));
    function maior(q, c) {
      return picos(filtrar(q, function (i) { return c[i] > 0.8; }), 0.1)
        .sort(function (a, b) { return b.n - a.n; })[0];
    }
    if (!par) {                    // cantoneira: a maior face de cada direção
      var fu = maior(P.u, cu), fv = maior(P.v, cv);
      if (!fu && !fv) return null;
      if (fu) junta(P.u, P.v, cu, fu, true);
      if (fv) junta(P.v, P.u, cv, fv, false);
      return { tu: pu ? tu / pu : 0, tv: pv ? tv / pv : 0, rot: rot };
    }
    par.forEach(function (f) { junta(P.u, P.v, cu, f, true); });
    var ma = (par[0].pos + par[1].pos) / 2, vao = Math.abs(par[0].pos - par[1].pos);
    var w = picos(filtrar(P.v, function (i) { return cv[i] > 0.8 && Math.abs(P.u[i] - ma) < 0.35 * vao; }), 0.3)
      .sort(function (a, b) { return b.n - a.n; })[0];
    if (w && w.n >= 100) junta(P.v, P.u, cv, w, false);
    return { tu: pu ? tu / pu : 0, tv: pv ? tv / pv : 0, rot: rot };
  }

  // Secção com um acerto manual: { trocar: rodar 90°, graus: rotação fina }
  // Numa cantoneira não há banzos: u é a direção mais próxima da vertical.
  function seccao(prep, acerto, familia) {
    acerto = acerto || {};
    var base = prep.base;
    if (familia === "CHS") {          // num cilindro a rotação não conta, mas o eixo afina-se melhor
      if (prep.cilindro === undefined) prep.cilindro = cilindro(prep);
      if (prep.cilindro) base = prep.cilindro;
    }
    if ((familia === "L" || familia === "RET") && Math.abs(base.v[2]) > Math.abs(base.u[2])) base = baseDe(base.a, base.v);
    if (familia === "T" || familia === "LL") {     // a aba fica deitada no desenho
      if (!prep.baseT) prep.baseT = orientarT(prep);
      base = prep.baseT;
    }
    if (acerto.trocar) base = baseDe(base.a, base.v);
    if (acerto.graus) base = rodarBase(base, acerto.graus);
    var P = projetar(prep.nuvem, base), nor = prep.nuvem.nor;
    return { u: P.u, v: P.v, s: P.s, n: prep.nuvem.n, base: base,
             // com sinal, só se o ficheiro trouxer as normais: para que lado olha cada ponto
             nu: nor ? aoLongo(nor, prep.nuvem.n, base.u) : null,
             nv: nor ? aoLongo(nor, prep.nuvem.n, base.v) : null,
             cu: componentes(prep.N, prep.nuvem.n, base.u),
             cv: componentes(prep.N, prep.nuvem.n, base.v),
             inclinacao: Math.asin(Math.min(1, Math.abs(base.a[2]))) * 180 / Math.PI,
             residual: prep.residual, firmeza: prep.firmeza };
  }

  // Fica só com os pontos dentro de um retângulo da secção (para tirar peças vizinhas).
  function recortar(prep, S, u0, u1, v0, v1) {
    var X = prep.nuvem.xyz, M = prep.nuvem.nor, fica = [], i;
    for (i = 0; i < S.n; i++) if (S.u[i] >= u0 && S.u[i] <= u1 && S.v[i] >= v0 && S.v[i] <= v1) fica.push(i);
    var xyz = new Float64Array(3 * fica.length), nor = M && new Float32Array(3 * fica.length);
    if (nor) fica.forEach(function (j, k) { for (var e = 0; e < 3; e++) nor[3 * k + e] = M[3 * j + e]; });
    fica.forEach(function (j, k) { xyz[3 * k] = X[3 * j]; xyz[3 * k + 1] = X[3 * j + 1]; xyz[3 * k + 2] = X[3 * j + 2]; });
    return preparar({ xyz: xyz, nor: nor, n: fica.length, total: fica.length, origem: prep.nuvem.origem });
  }

  // --- linhas ------------------------------------------------------------------
  // I, H e U — cf, cd: banzo de cima, face de fora e de dentro; bf, bd: banzo de baixo;
  //            e, d: bordos da largura; a1, a2: as duas faces da alma.
  // L        — hf, hd: aba horizontal, face de fora e de dentro; ph: ponta dessa aba;
  //            vf, vd, pv: o mesmo na aba vertical (horizontal e vertical no desenho).
  // CHS      — di: diâmetro; ou, ov: centro (altura e lado).
  // RET      — tc, tb, te, td: faces de cima, de baixo, esquerda e direita; xc, xb, xe, xd: no
  //            lugar de uma face que não se vê, o bordo até onde vão as paredes vizinhas.
  // T e LL   — mf, md: aba, face de fora e de dentro; e, d: pontas da aba; a1, a2: faces da alma
  //            (na cantoneira dupla, as das duas abas encostadas); pa: ponta da alma.
  var LINHAS_T = ["mf", "md", "e", "d", "a1", "a2", "pa"];
  var LINHAS_C = ["di", "ou", "ov"];
  var LINHAS_R = ["tc", "xc", "tb", "xb", "te", "xe", "td", "xd"];
  var LINHAS_L = ["hf", "hd", "ph", "vf", "vd", "pv"];
  var LINHAS = ["cf", "cd", "bd", "bf", "e", "d", "a1", "a2"];

  // Face vizinha de «face», do outro lado da espessura: tem de se destacar do fundo.
  function conta(q, pos, meia) {
    var c = 0;
    for (var i = 0; i < q.length; i++) if (Math.abs(q[i] - pos) <= meia) c++;
    return c;
  }
  function companheira(q, face, perto, longe, minimo) {
    var melhor = null;
    [-1, 1].forEach(function (lado) {
      var viz = filtrar(q, function (i) {
        var x = (q[i] - face.pos) * lado;
        return x >= perto - 1 && x <= longe + 1;
      });
      if (viz.length < minimo) return;
      var fundo = viz.length * 4 / (longe - perto + 2);     // pontos esperados em ± 2 mm
      picos(viz, 0.3).forEach(function (p) {
        var x = (p.pos - face.pos) * lado;
        if (x < perto || x > longe || p.n < minimo || p.n < 3 * fundo) return;
        // tem de haver um vale entre as duas: senão é só a cauda do ruído da primeira
        var vale = conta(q, (face.pos + p.pos) / 2, 0.75);
        if (vale > 0.5 * conta(q, p.pos, 0.75)) return;
        if (!melhor || p.n > melhor.n) melhor = p;
      });
    });
    return melhor;
  }

  // Bordos de uma face: onde a densidade de pontos cai para metade da normal.
  // Os quantis não servem: os pontos soltos para lá do bordo alargam a leitura.
  function bordos(v) {
    var D = densidade(v, 1.5), cheios = [], i;
    for (i = 0; i < D.d.length; i++) if (D.d[i] > 0) cheios.push(D.d[i]);
    var lim = quantil(cheios, 0.6) / 2, de = 0, ate = D.d.length - 1;
    // de cada lado, o primeiro sítio com densidade que se mantém durante 3 mm
    function firme(i, passo) {
      for (var j = 0; j < 3 / PASSO; j++) if (!(D.d[i + passo * j] >= lim)) return false;
      return true;
    }
    while (de < ate && !firme(de, 1)) de++;
    while (ate > de && !firme(ate, -1)) ate--;
    if (ate <= de) return { de: quantil(v, 0.02), ate: quantil(v, 0.98) };
    return { de: D.min + de * PASSO, ate: D.min + ate * PASSO };
  }

  function propor(S, familia) {
    if (familia === "L") return proporL(S) || vaziaL(S);
    if (familia === "CHS") return proporC(S) || vaziaC(S);
    if (familia === "RET") return proporR(S) || vaziaR(S);
    if (familia === "T" || familia === "LL") return proporT(S, familia) || vaziaT(S, familia);
    if (!familia) {
      var c = proporC(S);
      if (c && c.claro) return c;
      var q = proporR(S);
      if (q && q.claro) return q;
    }
    var r = proporBanzos(S);
    if (!familia && r.fraco) {        // sem dois banzos claros: será um T, ou uma cantoneira?
      var ts = [S, trocada(S)].map(function (x) { return proporT(x); }).filter(function (x) { return x && x.claro; })
        .sort(function (a, b) { return b.valor - a.valor; });
      if (ts.length) return ts[0];
      var l = proporL(S);
      if (l) return l;
    }
    return r;
  }

  function proporBanzos(S) {
    var L = {}, avisos = [], n = S.n, i;
    LINHAS.forEach(function (k) { L[k] = { pos: 0, ativa: false }; });
    function poe(k, f) { L[k] = { pos: f.pos, ativa: true, n: f.n, ruido: f.ruido }; }

    var par = parAfastado(filtrar(S.u, function (i) { return S.cu[i] > 0.8; }));
    if (!par) {
      var a = quantil(S.u, 0.02), b = quantil(S.u, 0.98);
      L.cf = { pos: b, ativa: true }; L.bf = { pos: a, ativa: true };
      L.e = { pos: quantil(S.v, 0.02), ativa: true }; L.d = { pos: quantil(S.v, 0.98), ativa: true };
      avisos.push("Não encontrei dois banzos: rode a secção 90° ou ponha as linhas à mão.");
      return { linhas: L, familia: "IH", ladoAlma: 0, avisos: avisos, fraco: true };
    }
    par.sort(function (p, q) { return q.pos - p.pos; });
    var meio = (par[0].pos + par[1].pos) / 2, vao = par[0].pos - par[1].pos;

    // largura: a maior das bandas vistas nas faces dos banzos
    var larg = null;
    function banda(f) {
      var v = filtrar(S.v, function (i) { return Math.abs(S.u[i] - f.pos) <= 2 && S.cu[i] > 0.7; });
      if (v.length < 30) return null;
      var B = bordos(v);
      return { de: B.de, ate: B.ate, v: v };
    }
    par.forEach(function (f) {
      f.banda = banda(f);
      if (f.banda && (!larg || f.banda.ate - f.banda.de > larg.ate - larg.de)) larg = f.banda;
    });
    // o topo da aba de uma cantoneira parece um banzo, mas só tem a largura da espessura
    function tam(f) { return f.banda ? f.banda.ate - f.banda.de : 0; }
    var estreito = Math.min(tam(par[0]), tam(par[1])) < 0.4 * Math.max(tam(par[0]), tam(par[1]));
    if (!larg) larg = { de: quantil(S.v, 0.02), ate: quantil(S.v, 0.98) };
    var centro = (larg.de + larg.ate) / 2, b0 = larg.ate - larg.de;

    // alma
    function naAlma(i) {
      return Math.abs(S.u[i] - meio) < 0.3 * vao && S.v[i] > larg.de - 35 && S.v[i] < larg.ate + 35;
    }
    var w = picos(filtrar(S.v, function (i) { return naAlma(i) && S.cv[i] > 0.8; }), 0.3)
      .sort(function (p, q) { return q.n - p.n; })[0], w2 = null;
    if (w && w.n < 40) w = null;
    var emU = !!w && Math.abs(w.pos - centro) > 0.22 * b0;
    if (w) w2 = companheira(filtrar(S.v, naAlma), w, 3.5, 25, emU ? 8 : 25);
    var lado = emU ? (w.pos > centro ? 1 : -1) : 0;
    if (w) {
      var alm = w2 ? [w, w2] : [w];
      alm.sort(function (p, q) { return p.pos - q.pos; });
      poe("a1", alm[0]);
      if (w2) poe("a2", alm[1]);
      else L.a1.ativa = false;
    }

    // banzos: faces de fora e de dentro
    var sos = [];
    par.forEach(function (f, k) {
      var nome = k === 0 ? "c" : "b", fora = k === 0 ? 1 : -1;
      var B = f.banda || larg;
      var c = companheira(filtrar(S.u, function (i) {
        return S.v[i] >= B.de && S.v[i] <= B.ate && (!w || Math.abs(S.v[i] - w.pos) > 0.18 * b0) &&
               (S.u[i] - meio) * fora > 0.25 * vao;
      }), f, 3.5, 35, 20);
      if (c) {
        var cFora = (c.pos - f.pos) * fora > 0;
        poe(nome + "f", cFora ? c : f);
        poe(nome + "d", cFora ? f : c);
        return;
      }
      // uma só face: a de dentro é interrompida pela alma, a de fora é contínua
      f.meio = 1;
      if (!emU && f.banda) {
        var vc = w ? w.pos : centro, meia = 0.06 * b0;
        f.meio = conta(f.banda.v, vc, meia) / (f.banda.v.length * 2 * meia / b0);
      } else if (emU) {
        avisos.push("Banzo de " + (k === 0 ? "cima" : "baixo") + ": só vejo uma face; confirme se é a de fora ou a de dentro.");
      }
      f.nome = nome;
      sos.push(f);
    });
    // o scanner raramente vê duas faces de dentro e nenhuma de fora: na dúvida, a mais contínua é a de fora
    if (sos.length === 2 && sos[0].meio < 0.3 && sos[1].meio < 0.3) {
      (sos[0].meio >= sos[1].meio ? sos[0] : sos[1]).meio = 1;
      avisos.push("As faces dos dois banzos aparecem interrompidas a meio: confirme qual é a de fora.");
    }
    sos.forEach(function (f) { poe(f.nome + (f.meio < 0.3 ? "d" : "f"), f); });

    L.e = { pos: larg.de, ativa: true };
    L.d = { pos: larg.ate, ativa: true };
    if (emU) {                               // num U, um dos bordos é a face de fora da alma
      var bordo = lado > 0 ? L.d : L.e;
      if (w2) bordo.pos = lado > 0 ? Math.max(w.pos, w2.pos) : Math.min(w.pos, w2.pos);
      else {
        bordo.pos = w.pos; bordo.ativa = false;
        avisos.push("Só vejo uma face da alma: se vir a de fora, ative o bordo " + (lado > 0 ? "direito" : "esquerdo") +
                    " e ponha-o lá para medir b.");
      }
    }
    if (emU && !w2 && sos.length === 2) {
      avisos.push("Se a peça for um tubo, escolha «Tubo quadrado ou retangular»: visto de três lados, parece um U.");
    }
    // linhas inativas ficam perto de onde fariam sentido
    [["cf", "cd", 9], ["bf", "bd", -9]].forEach(function (t) {
      if (!L[t[1]].ativa) L[t[1]].pos = L[t[0]].pos - t[2];
      if (!L[t[0]].ativa) L[t[0]].pos = L[t[1]].pos + t[2];
    });
    if (!w) { L.a1.pos = centro - 4; L.a2.pos = centro + 4; }
    else if (!w2) L.a2.pos = L.a1.pos + 7;
    return { linhas: L, familia: emU ? "U" : "IH", ladoAlma: lado, avisos: avisos,
             fraco: estreito };
  }

  // --- cantoneiras -----------------------------------------------------------------
  // Troços contínuos de uma face, ao longo da outra direção.
  function bandas(v) {
    if (v.length < 20) return [];
    // com poucos pontos, as linhas de varrimento deixam falhas: suaviza-se mais
    var ralo = v.length < 200, D = densidade(v, ralo ? 3 : 1.5), cheios = [], i, out = [], de = -1;
    for (i = 0; i < D.d.length; i++) if (D.d[i] > 0) cheios.push(D.d[i]);
    var lim = quantil(cheios, 0.75) / 3;
    for (i = 0; i <= D.d.length; i++) {
      var ha = i < D.d.length && D.d[i] >= lim;
      if (ha && de < 0) de = i;
      if (!ha && de >= 0) { out.push({ de: D.min + de * PASSO, ate: D.min + (i - 1) * PASSO }); de = -1; }
    }
    var junto = [];
    out.forEach(function (b) {
      var u = junto[junto.length - 1];
      if (u && b.de - u.ate < (ralo ? 9 : 5)) u.ate = b.ate; else junto.push(b);
    });
    return junto.filter(function (b) {
      b.n = conta(v, (b.de + b.ate) / 2, (b.ate - b.de) / 2);
      // a densidade suavizada só desce a 1/3 depois do bordo: 0,43 desvios-padrão de uma gaussiana
      b.alem = 0.43 * (ralo ? 3 : 1.5);
      return b.ate - b.de >= 8 && b.n >= (ralo ? 12 : 20);
    });
  }

  function facesDe(q, outro, c) {
    var out = [];
    picos(filtrar(q, function (i) { return c[i] > 0.8; }), 0.03)
      .sort(function (a, b) { return b.n - a.n; }).slice(0, 8).forEach(function (f) {
        bandas(filtrar(outro, function (i) { return c[i] > 0.7 && Math.abs(q[i] - f.pos) <= 1.5; }))
          .forEach(function (b) { out.push({ pos: f.pos, n: f.n, ruido: f.ruido, b: b }); });
      });
    return out;
  }

  // Para que lado olha uma face, segundo as normais do ficheiro: 1, −1 ou 0 (não se sabe).
  function sentido(q, outro, nq, f) {
    if (!nq) return 0;
    var mais = 0, menos = 0;
    for (var i = 0; i < q.length; i++) {
      if (Math.abs(q[i] - f.pos) > 2 || outro[i] < f.b.de || outro[i] > f.b.ate || Math.abs(nq[i]) < 0.7) continue;
      if (nq[i] > 0) mais++; else menos++;
    }
    return mais + menos < 12 || Math.max(mais, menos) < 0.8 * (mais + menos) ? 0 : mais > menos ? 1 : -1;
  }

  // Duas faces perpendiculares que se encontram num canto: H em u = cte, V em v = cte.
  // «folga»: quanto falta à face para chegar ao plano da outra (negativa: passa para lá).
  function proporL(S) {
    var H = facesDe(S.u, S.v, S.cu), V = facesDe(S.v, S.u, S.cv), melhor = null;
    H.forEach(function (h) {
      V.forEach(function (v) {
        var sH = Math.abs(v.pos - h.b.de) < Math.abs(v.pos - h.b.ate) ? 1 : -1;
        var sV = Math.abs(h.pos - v.b.de) < Math.abs(h.pos - v.b.ate) ? 1 : -1;
        var gH = sH > 0 ? h.b.de - v.pos : v.pos - h.b.ate, gV = sV > 0 ? v.b.de - h.pos : h.pos - v.b.ate;
        var cH = h.b.ate - h.b.de, cV = v.b.ate - v.b.de;
        // uma aba pode tapar o início da outra, mas não passa do canto mais do que a espessura
        if (gH < -22 || gV < -22 || gH > Math.min(50, 3 * cH) || gV > Math.min(50, 3 * cV)) return;
        if (cH + gH > 230 || cV + gV > 230) return;
        var valor = h.b.n * v.b.n / (1 + (gH * gH + gV * gV) / 200);
        if (!melhor || valor > melhor.valor) melhor = { valor: valor, h: h, v: v, sH: sH, sV: sV, gH: gH, gV: gV };
      });
    });
    if (!melhor) return null;

    var L = {}, avisos = [], h = melhor.h, v = melhor.v, sH = melhor.sH, sV = melhor.sV;
    LINHAS_L.forEach(function (k) { L[k] = { pos: 0, ativa: false }; });
    function poe(k, f) { L[k] = { pos: f.pos, ativa: true, n: f.n, ruido: f.ruido }; }
    // a outra face da mesma aba, longe do canto e da ponta
    function outra(q, o, f) {
      var m = 0.2 * (f.b.ate - f.b.de);
      var c = companheira(filtrar(q, function (i) { return o[i] > f.b.de + m && o[i] < f.b.ate - m; }), f, 3, 22, 12);
      // a espessura das cantoneiras anda entre 1/20 e 1/5 da aba
      return c && Math.abs(c.pos - f.pos) <= Math.max(5, 0.2 * (f.b.ate - f.b.de) + 2) ? c : null;
    }
    var h2 = outra(S.u, S.v, h), v2 = outra(S.v, S.u, v);
    // as normais do ficheiro dizem-no sem dúvida: a face de dentro olha para o lado da outra aba.
    // Uma segunda face do lado errado é então ruído, ou outra peça
    var nH = sentido(S.u, S.v, S.nu, h) * sV, nV = sentido(S.v, S.u, S.nv, v) * sH;
    function oposta(q, o, nq, f, f2, lado, n) {
      return (f.pos - f2.pos) * lado * n > 0 && sentido(q, o, nq, { pos: f2.pos, b: f.b }) * lado === -n;
    }
    if (nH && h2 && !oposta(S.u, S.v, S.nu, h, h2, sV, nH)) h2 = null;
    if (nV && v2 && !oposta(S.v, S.u, S.nv, v, v2, sH, nV)) v2 = null;
    // sem normais, e com uma só face de cada aba, a forma do canto não chega: nas amostras reais a
    // curva lê-se igual por fora e por dentro. Só é certo que, se uma face passa para lá do plano da
    // outra, essa outra é a de dentro. Na dúvida fica «fora», que dá o perfil mais pequeno
    var hDentro = melhor.gV < -2, vDentro = melhor.gH < -2;
    if (h2) hDentro = (h.pos - h2.pos) * sV > 0;
    if (v2) vDentro = (v.pos - v2.pos) * sH > 0;
    // com as duas faces numa aba, a face única da outra é de fora se passar por cima da
    // espessura até ao canto; se parar antes (na concordância), é a de dentro
    if (v2 && !h2) hDentro = ((sH > 0 ? h.b.de : h.b.ate) - (v.pos + v2.pos) / 2) * sH > 0;
    if (h2 && !v2) vDentro = ((sV > 0 ? v.b.de : v.b.ate) - (h.pos + h2.pos) / 2) * sV > 0;
    if (nH) hDentro = nH > 0;
    if (nV) vDentro = nV > 0;
    poe(hDentro ? "hd" : "hf", h); if (h2) poe(hDentro ? "hf" : "hd", h2);
    poe(vDentro ? "vd" : "vf", v); if (v2) poe(vDentro ? "vf" : "vd", v2);
    if (!h2) L[hDentro ? "hf" : "hd"].pos = h.pos + (hDentro ? -5 : 5) * sV;
    if (!v2) L[vDentro ? "vf" : "vd"].pos = v.pos + (vDentro ? -5 : 5) * sH;
    L.ph = { pos: (sH > 0 ? h.b.ate : h.b.de) - sH * h.b.alem, ativa: true };
    L.pv = { pos: (sV > 0 ? v.b.ate : v.b.de) - sV * v.b.alem, ativa: true };
    // uma aba quase sem pontos: onde eles acabam não é a ponta da aba
    var dH = h.b.n / (h.b.ate - h.b.de), dV = v.b.n / (v.b.ate - v.b.de);
    [["horizontal", h, dH / dV, "ph"], ["vertical", v, dV / dH, "pv"]].forEach(function (x) {
      if (x[2] >= 0.15) return;
      L[x[3]].ativa = false;
      avisos.push("A aba " + x[0] + " tem só " + x[1].b.n + " pontos: o sítio onde acabam pode não ser a ponta, e deixei essa linha desligada. " +
        "Ligue-a se no desenho vir o fim da aba.");
    });
    if (hDentro && !h2) avisos.push("Da aba horizontal só vejo a face de dentro: a aba vertical mede-se a partir dela e compara-se com a aba do catálogo menos a espessura.");
    if (vDentro && !v2) avisos.push("Da aba vertical só vejo a face de dentro: a aba horizontal mede-se a partir dela e compara-se com a aba do catálogo menos a espessura.");
    if ((!h2 && !nH) || (!v2 && !nV)) avisos.push("Não consigo confirmar se as faces são as de fora ou as de dentro, porque " +
      (S.nu ? "as normais do ficheiro não são claras" : "o ficheiro não traz normais que o digam") +
      ". Se a peça foi vista do lado de dentro do canto, passe as faces a «dentro»: muda o perfil.");
    if (!h2 && !v2) avisos.push("Só vejo uma face de cada aba: a espessura fica por medir.");
    if (!h2 && !v2 && nH <= 0 && nV <= 0) avisos.push("Se a peça for um tubo, escolha «Tubo quadrado ou retangular»: visto só por duas faces, parece uma cantoneira.");
    return { linhas: L, familia: "L", ladoAlma: 0, sH: sH, sV: sV, avisos: avisos,
             pontos: h.b.n + v.b.n };
  }

  function vaziaL(S) {
    var a = quantil(S.u, 0.02), b = quantil(S.u, 0.98), c = quantil(S.v, 0.02), d = quantil(S.v, 0.98);
    return { linhas: { hf: { pos: a, ativa: true }, hd: { pos: a + 5, ativa: false }, ph: { pos: d, ativa: false },
                       vf: { pos: c, ativa: true }, vd: { pos: c + 5, ativa: false }, pv: { pos: b, ativa: false } },
             familia: "L", ladoAlma: 0, sH: 1, sV: 1,
             avisos: ["Não encontrei duas abas que se encontrem num canto: recorte os pontos das peças vizinhas ou ponha as linhas à mão."] };
  }

  // Para que lado do canto vão as abas, segundo as linhas atuais.
  function ladosL(L) {
    function face(f, d) { return L[f].ativa || !L[d].ativa ? L[f].pos : L[d].pos; }
    return { sH: L.ph.pos >= face("vf", "vd") ? 1 : -1, sV: L.pv.pos >= face("hf", "hd") ? 1 : -1,
             h: face("hf", "hd"), v: face("vf", "vd") };
  }

  // --- T e cantoneiras duplas -------------------------------------------------------------
  function trocada(S) {              // a mesma secção rodada 90°
    return { u: S.v, v: S.u, s: S.s, n: S.n, cu: S.cv, cv: S.cu };
  }
  function orientarT(prep) {
    var S = seccao(prep, {}, ""), a = proporT(S), b = proporT(trocada(S));
    function valor(x) { return x ? x.valor * (x.claro ? 10 : 1) : 0; }
    return valor(b) > valor(a) ? baseDe(prep.base.a, prep.base.v) : prep.base;
  }

  // Uma aba (faces em u = cte) com uma ou duas faces de alma perto do meio, que partem dela.
  function proporT(S, familia) {
    var H = facesDe(S.u, S.v, S.cu), V = facesDe(S.v, S.u, S.cv), niveis = [], melhor = null;
    H.forEach(function (f) {         // a face de dentro vem em dois troços: juntam-se
      var x = niveis.filter(function (y) { return y.pos === f.pos; })[0];
      if (!x) niveis.push(x = { pos: f.pos, n: f.n, ruido: f.ruido, de: f.b.de, ate: f.b.ate, nb: 0 });
      x.de = Math.min(x.de, f.b.de); x.ate = Math.max(x.ate, f.b.ate); x.nb += f.b.n;
    });
    niveis.forEach(function (h) {
      var larg = h.ate - h.de;
      if (larg > 330) return;
      [-1, 1].forEach(function (lado) {
        var almas = V.filter(function (v) {
          var g = lado > 0 ? v.b.de - h.pos : h.pos - v.b.ate;
          return g >= -4 && g <= Math.min(30, 8 + 1.5 * (v.b.ate - v.b.de)) && v.pos > h.de - 20 && v.pos < h.ate + 20;
        });
        var grupos = almas.map(function (v) { return [v]; });
        almas.forEach(function (v, i) {
          almas.forEach(function (w, j) {
            var d = Math.abs(v.pos - w.pos);
            if (j > i && d >= 2.5 && d <= Math.min(40, 0.45 * larg)) grupos.push(v.pos < w.pos ? [v, w] : [w, v]);
          });
        });
        grupos.forEach(function (a) {
          var eixo = (a[0].pos + a[a.length - 1].pos) / 2, nv = 0, meia = (a[a.length - 1].pos - a[0].pos) / 2;
          a.forEach(function (v) { nv += v.b.n; });
          var se = eixo - meia - h.de, sd = h.ate - eixo - meia;     // saliências
          var desvio = Math.min(Math.abs(se - sd), 30);
          var valor = h.nb * nv / (1 + desvio * desvio / 200);
          if (!melhor || valor > melhor.valor) melhor = { valor: valor, h: h, a: a, lado: lado, se: se, sd: sd, eixo: eixo, larg: larg };
        });
      });
    });
    if (!melhor) return null;

    var L = {}, avisos = [], m = melhor, h = m.h, a = m.a, dois = a.length === 2;
    LINHAS_T.forEach(function (k) { L[k] = { pos: 0, ativa: false }; });
    function poe(k, f) { L[k] = { pos: f.pos, ativa: true, n: f.n, ruido: f.ruido }; }
    var esq = m.se >= 6, dir = m.sd >= 6, claro = m.se >= 0.2 * m.larg && m.sd >= 0.2 * m.larg;
    var alta;

    // alma: uma só face mostra o lado para onde a aba se vê
    if (dois) { poe("a1", a[0]); poe("a2", a[1]); }
    else {
      var k = esq && !dir ? "a1" : dir && !esq ? "a2" : m.se < m.sd ? "a1" : "a2";
      poe(k, a[0]);
      L[k === "a1" ? "a2" : "a1"].pos = a[0].pos + (k === "a1" ? 6 : -6);
    }
    var esp = dois ? a[1].pos - a[0].pos : 0;
    L.pa = { pos: m.lado > 0 ? Math.max.apply(null, a.map(function (v) { return v.b.ate; }))
                             : Math.min.apply(null, a.map(function (v) { return v.b.de; })), ativa: true };

    // aba: a face de fora é contínua por cima da alma, a de dentro é interrompida
    var c = companheira(filtrar(S.u, function (i) {
      return S.v[i] > h.de + 3 && S.v[i] < h.ate - 3 && Math.abs(S.v[i] - m.eixo) > esp / 2 + 6;
    }), h, 3, 25, 12);
    if (c && Math.abs(c.pos - h.pos) > Math.max(6, 0.2 * m.larg)) c = null;
    var dentro;
    if (c) dentro = (h.pos - c.pos) * m.lado > 0;
    else if (!esq || !dir) dentro = true;
    else {
      var meiaAlma = Math.max(2.5, esp / 2 - 1), aba = filtrar(S.v, function (i) { return Math.abs(S.u[i] - h.pos) <= 2 && S.cu[i] > 0.7; });
      dentro = conta(aba, m.eixo, meiaAlma) / (2 * meiaAlma) < 0.35 * conta(aba, (h.de + h.ate) / 2, m.larg / 2) / m.larg;
    }
    poe(dentro ? "md" : "mf", h); if (c) poe(dentro ? "mf" : "md", c);
    else L[dentro ? "mf" : "md"].pos = h.pos + (dentro ? -6 : 6) * m.lado;

    // pontas da aba: junto ao bordo de uma aba fina as normais misturam-se, e conta-se sem elas
    var ub = [h.pos, c ? c.pos : h.pos], naAba = filtrar(S.v, function (i) {
      return S.u[i] > Math.min(ub[0], ub[1]) - 2 && S.u[i] < Math.max(ub[0], ub[1]) + 2;
    });
    var minimo = 0.35 * 2 * conta(naAba, (h.de + h.ate) / 2, m.larg / 2) / m.larg, limite = 3 + 0.1 * m.larg;
    function ponta(x, s) {
      var fim = x;
      while (Math.abs(fim - x) < limite && conta(naAba, fim + s, 1) >= minimo) fim += s;
      return fim;
    }
    if (esq) h.de = ponta(h.de, -1);
    if (dir) h.ate = ponta(h.ate, 1);
    m.larg = h.ate - h.de;

    L.e = { pos: esq ? h.de : 2 * m.eixo - h.ate, ativa: esq };
    L.d = { pos: dir ? h.ate : 2 * m.eixo - h.de, ativa: dir };

    // só é claro se as proporções forem de um T ou de uma dupla e as linhas explicarem os pontos
    alta = Math.abs(L.pa.pos - h.pos);
    claro = claro && m.larg >= 0.6 * alta && m.larg <= 3 * alta && explicadosT(S, L) >= 0.7;

    // num T a aba pouco passa da altura; numa dupla de abas iguais tem pelo menos o dobro. Desfazem
    // o engano a alma fina (½ HEA: 5 a 6 % da aba) e a alma grossa (duplas com as abas maiores juntas)
    var f = familia || ((m.larg > 1.7 * alta ? !dois || esp > 0.07 * m.larg : dois && esp > 0.17 * m.larg) ? "LL" : "T");
    if (familia && !claro) avisos.push("A aba e a alma não se veem bem: confirme no desenho que a aba está deitada (senão, rode 90°) e recorte as peças vizinhas.");
    if (!dois) avisos.push("Só vejo uma face da alma: a espessura dela fica por medir.");
    if (!esq || !dir) avisos.push("Só vejo a aba de um lado da alma: mede-se a saliência desse lado.");
    if (dentro && !c) avisos.push("Da aba só vejo a face de dentro: a altura lê-se curta da espessura da aba.");
    if (!familia) avisos.push(f === "T" ? "Se forem duas cantoneiras costas com costas, escolha «Cantoneira dupla»." :
      "Pelas proporções parecem duas cantoneiras costas com costas; se for um T, escolha «T».");
    return { linhas: L, familia: f, ladoAlma: 0, avisos: avisos, valor: m.valor, claro: claro };
  }
  function explicadosT(S, L) {       // parte dos pontos a 2 mm das linhas, dentro dos seus troços
    var us = [L.pa.pos].concat(["mf", "md"].filter(function (k) { return L[k].ativa; }).map(function (k) { return L[k].pos; }));
    var u0 = Math.min.apply(null, us) - 2, u1 = Math.max.apply(null, us) + 2, n = 0, i;
    function perto(k, x) { return L[k].ativa && Math.abs(x - L[k].pos) <= 2; }
    for (i = 0; i < S.n; i++) {
      var u = S.u[i], v = S.v[i];
      if ((perto("mf", u) || perto("md", u)) && v > L.e.pos - 2 && v < L.d.pos + 2) n++;
      else if ((perto("a1", v) || perto("a2", v)) && u > u0 && u < u1) n++;
    }
    return n / S.n;
  }
  function vaziaT(S, familia) {
    var a = quantil(S.u, 0.02), b = quantil(S.u, 0.98), c = quantil(S.v, 0.02), d = quantil(S.v, 0.98), m = (c + d) / 2;
    return { linhas: { mf: { pos: b, ativa: true }, md: { pos: b - 6, ativa: false }, e: { pos: c, ativa: true }, d: { pos: d, ativa: true },
                       a1: { pos: m - 3, ativa: false }, a2: { pos: m + 3, ativa: false }, pa: { pos: a, ativa: true } },
             familia: familia, ladoAlma: 0,
             avisos: ["Não encontrei uma aba com a alma a meio: recorte os pontos das peças vizinhas, rode 90° ou ponha as linhas à mão."] };
  }
  function medirT(L, familia) {
    var out = [], dupla = familia === "LL";
    function dist(a, b) { return L[a].ativa && L[b].ativa ? Math.abs(L[a].pos - L[b].pos) : null; }
    function junta(chave, valor) { if (valor !== null) out.push({ chave: chave, valor: valor }); }
    var h = dist("pa", "mf"), hm = dist("pa", "md");
    junta(dupla ? "junta" : "hponta", h !== null ? h : hm);     // a ponta da alma é um bordo: lê-se curta
    var b = dist("e", "d"), sal = [];
    if (b !== null && !dupla) junta("b", b);
    else {
      [["e", "a1"], ["d", "a2"]].forEach(function (p) { var x = dist(p[0], p[1]); if (x !== null) sal.push(x); });
      if (sal.length) junta("sal", sal.reduce(function (x, y) { return x + y; }, 0) / sal.length);
    }
    junta(dupla ? "esp2" : "tw", dist("a1", "a2"));
    junta("t", dist("mf", "md"));
    return out;
  }

  // --- tubos redondos ------------------------------------------------------------------
  function resolver(M, b) {          // sistema linear pequeno, com escolha de pivô
    var n = b.length, A = M.map(function (l, i) { return l.concat(b[i]); }), i, j, k;
    for (i = 0; i < n; i++) {
      var p = i;
      for (j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j;
      if (Math.abs(A[p][i]) < 1e-12) return null;
      var tmp = A[i]; A[i] = A[p]; A[p] = tmp;
      for (j = 0; j < n; j++) if (j !== i) {
        var f = A[j][i] / A[i][i];
        for (k = i; k <= n; k++) A[j][k] -= f * A[i][k];
      }
    }
    return A.map(function (l, i) { return l[n] / l[i]; });
  }

  // Ajuste do círculo (e do cilindro, com a inclinação do eixo) aos pontos a menos de «meia»
  // da circunferência; os mais afastados pesam menos.
  function ajustarCirculo(S, c, meia, comEixo, dentro) {
    var np = comEixo ? 5 : 3, x = { u: c.u, v: c.v, r: c.r, tu: 0, tv: 0 };
    for (var volta = 0; volta < 40; volta++) {
      var M = [], b = new Array(np).fill(0), n = 0, i, j, k;
      for (j = 0; j < np; j++) M.push(new Array(np).fill(0));
      for (i = 0; i < S.n; i++) {
        if (dentro && !dentro(i)) continue;
        var s = S.s[i] / 100, du = S.u[i] - x.u - x.tu * s, dv = S.v[i] - x.v - x.tv * s;
        var d = Math.sqrt(du * du + dv * dv), e = d - x.r;
        if (Math.abs(e) > meia || d < 1e-6) continue;
        var w = Math.pow(1 - e * e / (meia * meia), 2), a = [du / d, dv / d, 1, du / d * s, dv / d * s];
        for (j = 0; j < np; j++) { b[j] += w * a[j] * e; for (k = 0; k < np; k++) M[j][k] += w * a[j] * a[k]; }
        n++;
      }
      if (n < 20) return null;
      var p = resolver(M, b);
      if (!p || !(Math.abs(p[2]) < 100)) return null;
      x.u += p[0]; x.v += p[1]; x.r += p[2];
      if (comEixo) { x.tu += p[3]; x.tv += p[4]; }
      if (Math.abs(p[0]) + Math.abs(p[1]) + Math.abs(p[2]) < 0.001) break;
    }
    return x.r > 5 && x.r < 400 ? x : null;
  }

  // Pontos sobre a circunferência, ruído e arco visto (graus).
  function dadosCirculo(S, c) {
    var setor = new Float64Array(72), n = 0, s = 0, s2 = 0, obl = 0;
    for (var i = 0; i < S.n; i++) {
      var du = S.u[i] - c.u, dv = S.v[i] - c.v, d = Math.sqrt(du * du + dv * dv), e = d - c.r;
      if (Math.abs(e) > 2) continue;
      // a normal local tem de apontar para o centro: uma parede tangente não conta
      if ((S.cu[i] * Math.abs(du) + S.cv[i] * Math.abs(dv)) / d < 0.9) continue;
      setor[Math.floor((Math.atan2(du, dv) / Math.PI + 1) * 36) % 72]++;
      n++; s += e; s2 += e * e;
      if (Math.max(S.cu[i], S.cv[i]) < 0.94) obl++;
    }
    var lim = Math.max(2, 0.1 * n / 72);
    return { n: n, ruido: n ? Math.sqrt(Math.max(0, s2 / n - s * s / n / n)) : 0,
             obliquos: n ? obl / n : 0,     // normais fora das duas direções da secção: só as curvas as têm
             arco: 5 * setor.filter(function (x) { return x >= lim; }).length };
  }

  // Círculo com mais pontos: trios ao acaso (sempre a mesma sequência) e depois mínimos quadrados.
  function procurarCirculo(S) {
    var semente = 7, passo = Math.max(1, Math.floor(S.n / 2500)), melhor = null, i;
    function acaso() { semente = (semente * 1103515245 + 12345) % 2147483648; return Math.floor(semente / 2147483648 * S.n); }
    for (var t = 0; t < 900; t++) {
      var a = acaso(), b = acaso(), c = acaso();
      var bx = S.v[b] - S.v[a], by = S.u[b] - S.u[a], cx = S.v[c] - S.v[a], cy = S.u[c] - S.u[a];
      var d = 2 * (bx * cy - by * cx);
      if (Math.abs(d) < 50) continue;
      var x = (cy * (bx * bx + by * by) - by * (cx * cx + cy * cy)) / d;
      var y = (bx * (cx * cx + cy * cy) - cx * (bx * bx + by * by)) / d, r = Math.sqrt(x * x + y * y);
      if (r < 8 || r > 330) continue;
      x += S.v[a]; y += S.u[a];
      var n = 0;
      for (i = 0; i < S.n; i += passo) {
        var dv = S.v[i] - x, du = S.u[i] - y, m = Math.sqrt(du * du + dv * dv);
        if (Math.abs(m - r) <= 1.5 && S.cu[i] * Math.abs(du) + S.cv[i] * Math.abs(dv) > 0.9 * m) n++;
      }
      if (!melhor || n > melhor.n) melhor = { n: n, u: y, v: x, r: r };
    }
    if (!melhor) return null;
    var f = ajustarCirculo(S, melhor, 5);
    return f && ajustarCirculo(S, f, 2.5);
  }

  function cilindro(prep) {
    var base = prep.base;
    for (var volta = 0; volta < 3; volta++) {
      var P = projetar(prep.nuvem, base);
      var S = { u: P.u, v: P.v, s: P.s, n: prep.nuvem.n,
                cu: componentes(prep.N, prep.nuvem.n, base.u), cv: componentes(prep.N, prep.nuvem.n, base.v) };
      var c = procurarCirculo(S);
      c = c && ajustarCirculo(S, c, 3, true);
      if (!c || Math.abs(c.tu) + Math.abs(c.tv) > 30) return null;
      base = baseDe(unitario(base.a.map(function (x, i) {
        return x + c.tu / 100 * base.u[i] + c.tv / 100 * base.v[i];
      })), base.u);
      if (Math.abs(c.tu) + Math.abs(c.tv) < 0.02) break;
    }
    return base;
  }

  function proporC(S) {
    var c = procurarCirculo(S);
    if (!c) return null;
    var d = dadosCirculo(S, c), avisos = [];
    if (d.n < 30) return null;
    // o diâmetro em três troços da peça: a diferença entre eles diz quanto vale a leitura
    var s1 = quantil(S.s, 0.34), s2 = quantil(S.s, 0.66);
    var tr = [[-Infinity, s1], [s1, s2], [s2, Infinity]].map(function (t) {
      var x = ajustarCirculo(S, c, 2.5, false, function (i) { return S.s[i] >= t[0] && S.s[i] < t[1]; });
      return x ? 2 * x.r : NaN;
    }).filter(function (x) { return x > 0; });
    if (d.arco < 120) avisos.push("Só se veem " + d.arco + "° da circunferência: o diâmetro fica pouco seguro.");
    if (tr.length === 3) {
      tr.sort(function (a, b) { return a - b; });
      if (tr[2] - tr[0] > 3) avisos.push("O diâmetro muda " + (tr[2] - tr[0]).toFixed(1).replace(".", ",") + " mm ao longo da amostra: recorte os pontos soltos ou use outro troço.");
    }
    return { linhas: { di: { pos: 2 * c.r, ativa: true, n: d.n, ruido: d.ruido, arco: d.arco, trocos: tr },
                       ou: { pos: c.u, ativa: true }, ov: { pos: c.v, ativa: true } },
             familia: "CHS", ladoAlma: 0, avisos: avisos, claro: d.n >= 0.8 * S.n && d.arco >= 80 && d.obliquos >= 0.25 };
  }
  function vaziaC(S) {
    var a = quantil(S.u, 0.02), b = quantil(S.u, 0.98), c = quantil(S.v, 0.02), d = quantil(S.v, 0.98);
    return { linhas: { di: { pos: Math.max(b - a, d - c), ativa: true }, ou: { pos: (a + b) / 2, ativa: true }, ov: { pos: (c + d) / 2, ativa: true } },
             familia: "CHS", ladoAlma: 0, avisos: ["Não encontrei uma circunferência: recorte os pontos das peças vizinhas ou ajuste o círculo à mão."] };
  }

  // Volta a ajustar o círculo a partir das linhas atuais; null se não houver pontos que cheguem.
  function encostarCirculo(S, L) {
    var c = { u: L.ou.pos, v: L.ov.pos, r: L.di.pos / 2 };
    c = ajustarCirculo(S, c, 6);
    return c && ajustarCirculo(S, c, 2.5);
  }

  // --- tubos quadrados e retangulares ------------------------------------------------------
  // Escolhe as paredes que formam um só retângulo: cada uma tem de caber entre as vizinhas
  // e acabar perto delas. Onde falta uma parede, fica o bordo das vizinhas.
  function proporR(S) {
    var H = facesDe(S.u, S.v, S.cu), V = facesDe(S.v, S.u, S.cv);
    function opcoes(F) {            // uma parede, ou duas opostas
      var out = [];
      F.forEach(function (f, i) {
        out.push([f]);
        F.forEach(function (o, j) {
          if (j <= i || Math.abs(f.pos - o.pos) < 15 || Math.abs(f.pos - o.pos) > 420) return;
          var comum = Math.min(f.b.ate, o.b.ate) - Math.max(f.b.de, o.b.de);
          if (comum < 0.4 * Math.min(f.b.ate - f.b.de, o.b.ate - o.b.de)) return;
          out.push(f.pos < o.pos ? [f, o] : [o, f]);
        });
      });
      return out;
    }
    // distância do fim da parede f à parede vizinha p: entre −3 e 1/3 do lado (e até 30 mm)
    function liga(f, p, fim, lado) {
      var g = fim > 0 ? p.pos - f.b.ate : f.b.de - p.pos;
      return g >= -3 && g <= Math.min(30, 0.35 * lado) ? g : null;
    }
    var melhor = null;
    opcoes(H).forEach(function (hs) {
      opcoes(V).forEach(function (vs) {
        // com uma só parede numa direção, diz-se de que lado está
        (vs.length === 2 ? [0] : [-1, 1]).forEach(function (lv) {
          (hs.length === 2 ? [0] : [-1, 1]).forEach(function (lh) {
            var esq = vs.length === 2 ? vs[0] : lv < 0 ? vs[0] : null, dir = vs.length === 2 ? vs[1] : lv > 0 ? vs[0] : null;
            var bai = hs.length === 2 ? hs[0] : lh < 0 ? hs[0] : null, cim = hs.length === 2 ? hs[1] : lh > 0 ? hs[0] : null;
            var x0 = esq ? esq.pos : Math.min.apply(null, hs.map(function (f) { return f.b.de; }));
            var x1 = dir ? dir.pos : Math.max.apply(null, hs.map(function (f) { return f.b.ate; }));
            var y0 = bai ? bai.pos : Math.min.apply(null, vs.map(function (f) { return f.b.de; }));
            var y1 = cim ? cim.pos : Math.max.apply(null, vs.map(function (f) { return f.b.ate; }));
            var lx = x1 - x0, ly = y1 - y0, folga = 0, cantos = 0, certo = lx >= 15 && ly >= 15 && lx <= 420 && ly <= 420;
            hs.forEach(function (f) {
              if (f.b.de < x0 - 3 || f.b.ate > x1 + 3) certo = false;
              [[esq, -1], [dir, 1]].forEach(function (p) {
                if (!p[0] || !certo) return;
                var g = liga(f, p[0], p[1], lx);
                if (g !== null) { folga += g; cantos++; }
              });
            });
            vs.forEach(function (f) {
              if (f.b.de < y0 - 3 || f.b.ate > y1 + 3) certo = false;
              [[bai, -1], [cim, 1]].forEach(function (p) {
                if (!p[0] || !certo) return;
                var g = liga(f, p[0], p[1], ly);
                if (g !== null) { folga += g; cantos++; }
              });
            });
            if (!certo || cantos < hs.length + vs.length) return;
            var n = 0;
            hs.concat(vs).forEach(function (f) { n += f.b.n; });
            if (!melhor || n > melhor.n) {
              melhor = { n: n, cim: cim, bai: bai, esq: esq, dir: dir, x0: x0, x1: x1, y0: y0, y1: y1,
                         faces: hs.length + vs.length, folga: folga / cantos };
            }
          });
        });
      });
    });
    if (!melhor) return null;
    var L = {}, avisos = [], m = melhor, faltam = [];
    [["c", m.cim, m.y1, "de cima"], ["b", m.bai, m.y0, "de baixo"], ["e", m.esq, m.x0, "da esquerda"], ["d", m.dir, m.x1, "da direita"]].forEach(function (x) {
      var f = x[1];
      L["t" + x[0]] = f ? { pos: f.pos, ativa: true, n: f.n, ruido: f.ruido } : { pos: x[2], ativa: false };
      L["x" + x[0]] = { pos: x[2], ativa: !f };
      if (!f) faltam.push(x[3]);
    });
    if (faltam.length) {
      avisos.push((faltam.length > 1 ? "Não se veem as faces " : "Não se vê a face ") + faltam.join(" e ") +
        ": aí mede-se até ao bordo da parede vizinha, e a leitura é um mínimo.");
    }
    var md = medirR(L), ex = md.filter(function (x) { return x.chave === "dmaior"; })[0],
        mi = md.filter(function (x) { return x.chave === "dmenorm"; })[0];
    if (ex && mi && ex.valor - mi.valor < 20) {
      avisos.push("Se o tubo não for quadrado, o lado medido até ao bordo pode ser afinal o maior.");
    }
    if (md.length === 2 && /m$/.test(md[1].chave) && md[1].valor < 0.8 * md[0].valor) {
      avisos.push("Os dois lados leem-se muito diferentes: se o mais curto estiver em parte tapado, desative o seu bordo.");
    }
    // as quatro paredes, todas bem vistas e com os cantos arredondados: não é outra coisa
    var fs = [m.cim, m.bai, m.esq, m.dir].filter(Boolean), maisN = Math.max.apply(null, fs.map(function (f) { return f.b.n; }));
    return { linhas: L, familia: "RET", ladoAlma: 0, avisos: avisos,
             claro: fs.length === 4 && m.n >= 0.4 * S.n && m.folga > 2.5 && fs.every(function (f, i) {
               return f.b.n >= 0.2 * maisN && f.b.ate - f.b.de >= 0.6 * (i < 2 ? m.x1 - m.x0 : m.y1 - m.y0);
             }) };
  }
  function vaziaR(S) {
    var p = { c: quantil(S.u, 0.98), b: quantil(S.u, 0.02), e: quantil(S.v, 0.02), d: quantil(S.v, 0.98) }, L = {};
    ["c", "b", "e", "d"].forEach(function (k) {
      L["t" + k] = { pos: p[k], ativa: true }; L["x" + k] = { pos: p[k], ativa: false };
    });
    return { linhas: L, familia: "RET", ladoAlma: 0,
             avisos: ["Não encontrei paredes que formem um retângulo: recorte os pontos das peças vizinhas ou ponha as linhas à mão."] };
  }

  // Lado do tubo em cada direção: { valor, exato (entre duas faces), de, ate } ou null.
  function ladoR(L, menos, mais) {
    var a = L["t" + menos].ativa ? "t" : L["x" + menos].ativa ? "x" : "", b = L["t" + mais].ativa ? "t" : L["x" + mais].ativa ? "x" : "";
    if (!a || !b) return null;
    var de = L[a + menos].pos, ate = L[b + mais].pos;
    return { valor: ate - de, exato: a === "t" && b === "t", de: de, ate: ate };
  }
  function medirR(L) {
    var l = [ladoR(L, "b", "c"), ladoR(L, "e", "d")].filter(Boolean).sort(function (a, b) { return b.valor - a.valor; });
    return l.map(function (x, i) { return { chave: (i ? "dmenor" : "dmaior") + (x.exato ? "" : "m"), valor: x.valor }; });
  }

  // --- medições a partir das linhas ---------------------------------------------
  // Devolve só medições independentes (com h e tf, h − tf não acrescenta nada).
  function medir(L, familia) {
    var out = [];
    if (familia === "L") return medirL(L);
    if (familia === "RET") return medirR(L);
    if (familia === "T" || familia === "LL") return medirT(L, familia);
    if (familia === "CHS") return L.di.ativa ? [{ chave: "dmaior", valor: L.di.pos }] : [];
    function dist(a, b) { return L[a].ativa && L[b].ativa ? L[a].pos - L[b].pos : null; }
    function media(x, y) { return x === null ? y : y === null ? x : (x + y) / 2; }
    var h = dist("cf", "bf"), m = media(dist("cf", "bd"), dist("cd", "bf")), i = dist("cd", "bd");
    if (h !== null) out.push({ chave: "h", valor: h });
    else if (m !== null) out.push({ chave: "hmtf", valor: m });
    else if (i !== null) out.push({ chave: "hm2tf", valor: i });
    var b = dist("d", "e");
    if (b !== null) out.push({ chave: "b", valor: Math.abs(b) });
    var tf = media(dist("cf", "cd"), dist("bd", "bf"));
    if (tf !== null) out.push({ chave: "tff", valor: tf });
    var tw = dist("a2", "a1");
    if (tw !== null) out.push({ chave: "tw", valor: Math.abs(tw) });
    return out;
  }

  // Hipóteses a experimentar quando nenhum perfil cabe: nos banzos de que só se vê uma
  // face, trocar a de fora pela de dentro. Devolve [{ trocas: ["cf", …], linhas }].
  function hipoteses(L, familia) {
    if (familia !== "IH" && familia !== "U") return [];
    var sos = [["cf", "cd"], ["bf", "bd"]].filter(function (p) { return L[p[0]].ativa !== L[p[1]].ativa; })
      .map(function (p) { return L[p[0]].ativa ? p : [p[1], p[0]]; });
    var grupos = sos.map(function (p) { return [p]; });
    if (sos.length === 2) grupos.push(sos);
    return grupos.map(function (g) {
      var M = {};
      LINHAS.forEach(function (k) { M[k] = Object.assign({}, L[k]); });
      g.forEach(function (p) { M[p[1]] = Object.assign({}, L[p[0]]); M[p[0]].ativa = false; });
      return { trocas: g.map(function (p) { return p[1]; }), linhas: M };
    });
  }

  // Cada aba mede-se da face da outra (a de fora, se se vir) até à ponta. A partir da de dentro
  // falta-lhe a espessura: são as medidas «amaiord» e «amenord», que se comparam com a aba − t.
  function medirL(L) {
    var out = [], abas = [], esp = [];
    if (L.hf.ativa && L.hd.ativa) esp.push(Math.abs(L.hf.pos - L.hd.pos));
    if (L.vf.ativa && L.vd.ativa) esp.push(Math.abs(L.vf.pos - L.vd.pos));
    [["ph", "vf", "vd"], ["pv", "hf", "hd"]].forEach(function (x) {
      if (!L[x[0]].ativa || (!L[x[1]].ativa && !L[x[2]].ativa)) return;
      var dentro = !L[x[1]].ativa, valor = Math.abs(L[x[0]].pos - L[dentro ? x[2] : x[1]].pos);
      // para saber qual é a maior, soma-se a espessura (a medida, ou 1/10 da aba)
      abas.push({ valor: valor, sufixo: dentro ? "d" : "", inteira: valor + (dentro ? (esp.length ? esp[0] : valor / 10) : 0) });
    });
    abas.sort(function (a, b) { return b.inteira - a.inteira; });
    abas.forEach(function (a, i) { out.push({ chave: (i ? "amenor" : "amaior") + a.sufixo, valor: a.valor }); });
    if (esp.length) out.push({ chave: "t", valor: esp.reduce(function (a, b) { return a + b; }, 0) / esp.length });
    return out;
  }

  // --- contorno de um perfil I, H, U, L ou tubo (CHS: d.d; RET: d.bv segundo v, d.hu segundo u, raio d.r) ---------------------------------------------
  // Pontos [v, u] com origem: u = 0 a meia altura; v = 0 no eixo da alma (I, H) ou na
  // face de fora da alma (U, com as abas para v positivo). No L, a origem é o canto de
  // fora, com a aba d.ah segundo v e a aba d.av segundo u.
  function contorno(familia, d) {
    var h = d.h / 2, r = d.r || 0, p = [], k;
    function arco(cx, cy, de, ate) {
      for (var j = 0; j <= 6; j++) {
        var t = (de + (ate - de) * j / 6) * Math.PI / 180;
        p.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]);
      }
    }
    if (familia === "IH") {
      var b = d.b / 2, w = d.tw / 2, i = h - d.tf;
      p.push([-b, h], [b, h], [b, i]);
      arco(w + r, i - r, 90, 180);
      arco(w + r, -i + r, 180, 270);
      p.push([b, -i], [b, -h], [-b, -h], [-b, -i]);
      arco(-w - r, -i + r, 270, 360);
      arco(-w - r, i - r, 0, 90);
      p.push([-b, i]);
      return p;
    }
    if (familia === "L") {
      p.push([0, 0], [d.ah, 0], [d.ah, d.t]);
      arco(d.t + r, d.t + r, 270, 180);
      p.push([d.t, d.av], [0, d.av]);
      return p;
    }
    if (familia === "T") {            // origem a meio da face de fora da aba; a alma para u positivo
      var m = d.tw / 2;
      p.push([-d.b / 2, 0], [d.b / 2, 0], [d.b / 2, d.t]);
      arco(m + r, d.t + r, 270, 180);
      p.push([m, d.h], [-m, d.h]);
      arco(-m - r, d.t + r, 360, 270);
      p.push([-d.b / 2, d.t]);
      return p;
    }
    if (familia === "CHS") {
      for (k = 0; k < 72; k++) p.push([d.d / 2 * Math.cos(k * Math.PI / 36), d.d / 2 * Math.sin(k * Math.PI / 36)]);
      return p;
    }
    if (familia === "RET") {
      var x = d.bv / 2 - r, y = d.hu / 2 - r;
      arco(x, y, 0, 90); arco(-x, y, 90, 180); arco(-x, -y, 180, 270); arco(x, -y, 270, 360);
      return p;
    }
    var inc = d.inc || 0;
    function esp(x) { return d.tf + (d.b / 2 - x) * inc; }
    p.push([0, h], [d.b, h], [d.b, h - esp(d.b)]);
    k = h - esp(d.tw + r);
    arco(d.tw + r, k - r, 90, 180);
    arco(d.tw + r, -k + r, 180, 270);
    p.push([d.b, -h + esp(d.b)], [d.b, -h], [0, -h]);
    return p;
  }

  return {
    preparar: preparar, seccao: seccao, propor: propor, medir: medir, contorno: contorno,
    recortar: recortar, ladosL: ladosL, hipoteses: hipoteses,
    LINHAS: LINHAS, LINHAS_L: LINHAS_L, LINHAS_C: LINHAS_C, LINHAS_T: LINHAS_T, LINHAS_R: LINHAS_R,
    encostarCirculo: encostarCirculo, dadosCirculo: dadosCirculo, ladoR: ladoR,
    lerLAS: lerLAS, proprios: proprios, mediana: mediana, quantil: quantil,
    normais: normais, eixoPelasNormais: eixoPelasNormais, melhorRotacao: melhorRotacao,
    projetar: projetar, componentes: componentes, densidade: densidade,
    encostar: encostar, picos: picos, escalar: escalar, externo: externo,
    unitario: unitario, rodar: rodar, PASSO: PASSO
  };
})();

if (typeof module !== "undefined" && module.exports) module.exports = Nuvem;
