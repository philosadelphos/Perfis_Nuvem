# Perfis da Nuvem

Página para identificar perfis metálicos a partir de **medições em nuvens de pontos**
(CloudCompare), onde quase nunca se mede a dimensão do catálogo: mede-se **h − t_f** (a face
de fora de um banzo e a face de *dentro* do outro, porque a de cima está tapada pela madre,
pelo painel ou pela parede), larguras que só pecam por defeito, espessuras em bordos.

Projeto independente do [Steel_Frames](https://github.com/philosadelphos/Steel_Frames), de
onde vêm os catálogos; ferramenta de apoio ao PC2CAD (EQS Engenharia, Pedro Pinto).

## ➜ Abrir a página

**https://philosadelphos.github.io/Perfis_Nuvem/** (GitHub Pages, atualiza a cada push
para a `main`).

Em alternativa, no computador: abrir o `index.html` desta pasta no browser (duplo clique;
funciona sem servidor e sem internet). O GitHub mostra sempre o *código* dos ficheiros
(`blob/main/index.html` é o fonte, não a página).

O repositório passou a **público** em 16/12/2026, por decisão do Pedro: no plano gratuito
o Pages não existe em repositórios privados. A página tem `noindex` (fora dos motores de
busca) e não guarda nem envia dados — as medições ficam só no browser de quem a usa.

## Usar

Abrir o `index.html` no browser (funciona em local, sem servidor e sem internet).

1. Escolher a família (I/H, U, cantoneiras, T, tubos).
2. Introduzir as medições, **dizendo de cada uma como foi feita**: perpendicular à peça, na
   horizontal ou na vertical. Para peças inclinadas, dar a inclinação θ em relação à
   horizontal: a página corrige a medição para a perpendicular
   (horizontal × sin θ; vertical × cos θ).
3. Ler os perfis compatíveis, os excluídos por pouco (e porquê) e a **medição que melhor
   desempata** os que restam.

## Janelas por tipo de medição

Cada medição tem uma janela própria, calibrada em duas obras medidas
em 2026 (obra 1, pilares HEA 220 conhecidos; obra 2, montantes HEA 100 e secções
confirmadas por verificação independente):

| Tipo | Janela por omissão | Porquê |
|---|---|---|
| Envolve uma face de dentro (h − t_f, h − 2t_f) | catálogo entre lido − 6,0 e lido + 1,0 | lê-se 2 a 5 mm por excesso (tinta + incidência oblíqua) |
| Entre faces de fora (h, tubos) | ± 3,5 | sem desvio sistemático; alturas com referência de contacto leem ~+3 |
| Larguras e abas (**minorantes**) | entre lido − 1,5 e lido + 20 | a nuvem perde os bordos: a leitura é um mínimo (uma largura lida de 275 exclui b = 260 sozinha, desde que a banda medida seja a face da peça e não uma parede, um elemento encostado ou um corte da nuvem) |
| Espessuras | ± 1,5 | |

As janelas editam-se na «Afinação» da página.

## Estrutura

- `index.html` — a página (sem build, sem dependências)
- `js/identificar.js` — a lógica (famílias, medições, janelas, correção de inclinação)
- `js/app.js` — a interface
- `js/perfis.js`, `js/perfis-u.js`, `js/perfis-lt.js`, `js/perfis-tubulares.js` — catálogos
  copiados do Steel_Frames (EN 10365; UPN/UPE; L e T Masterferro; tubos EN 10219). Ao
  atualizar lá, copiar de novo.
- `testes/identificar.js` — `node testes/identificar.js` (casos reais das duas obras de calibração)
