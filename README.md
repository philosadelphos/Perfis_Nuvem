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

## Ajustar sobre a nuvem

A segunda página, `ajustar.html`, mede diretamente sobre uma amostra de pontos:

1. No CloudCompare, cortar 10 a 50 cm de uma só peça (I, H, U ou cantoneira), longe dos nós, e guardar em
   **LAS** (não LAZ), em metros. Não é preciso rodar a nuvem.
2. Abrir o ficheiro na página. Ela retira a inclinação, roda a secção e propõe as linhas:
   faces de fora e de dentro dos banzos, bordos e faces da alma.
3. Corrigir as linhas: arrastar, setas do teclado (0,1 mm; com Shift, 1 mm) ou escrever a
   posição. A linha fica onde for largada; com duplo clique encosta à face mais próxima (ou sempre,
   ligando «encostar à face ao largar»). **Confirmar sempre se cada face é
   a de fora ou a de dentro.**
4. Ler as medições e os perfis possíveis, e ver o contorno do perfil escolhido sobre os pontos.
   «Levar para a página das medições» passa os valores para a primeira página.

O ficheiro é lido no browser e não sai do computador.

Limites: a largura *b* pode sair por excesso quando as estações do levantamento não coincidem bem;
a espessura da alma muitas vezes não se lê, porque as duas faces se confundem; UPN e UPE da mesma
altura podem não se separar.

Nas cantoneiras as linhas são outras: face de fora, face de dentro e ponta de cada aba. Medem-se a
aba maior, a aba menor (leituras mínimas) e a espessura, quando se veem as duas faces de uma aba.
Uma aba medida a partir da face de **dentro** da outra lê-se sem a espessura, e compara-se com a aba do
catálogo menos *t*: 68 mm por dentro podem ser um L 80×80×8, e nunca um L 70. Para saber de que lado se
viu cada face, a página usa as **normais** gravadas no LAS (o CloudCompare guarda-as, se a nuvem as
tiver, e têm de estar orientadas para o scanner). Sem elas não adivinha: toma as faces por «de fora»,
que dá o perfil mais pequeno, e avisa. Se uma aba tiver muito menos pontos do que a outra, a linha da
ponta dela fica desligada.

Quando a amostra traz pontos de peças vizinhas, «Recortar pontos» guarda só os de dentro de um
retângulo desenhado na secção; «Repor todos os pontos» desfaz. Se nenhum perfil couber, a página
experimenta trocar a face de fora pela de dentro nos banzos de que só se vê uma face.

Nos tubos redondos ajusta-se uma circunferência: arrasta-se pela linha (diâmetro) ou pela cruz
(centro) e, com duplo clique, volta a ajustar-se aos pontos. A página diz que arco se vê e que diâmetro dá
cada terço da peça. Nos quadrados e retangulares medem-se as faces opostas; onde uma não se vê,
mede-se até ao bordo da vizinha, e a leitura é um mínimo. Visto só por duas ou três faces, um tubo
quadrado é igual a uma cantoneira ou a um U: nesse caso é preciso escolher a família à mão.

A tabela dos perfis possíveis mostra a **área da secção** e a diferença para a menor da lista. Nos
tubos sem espessura medida mostra a gama do catálogo, e não se comparam.

Nos **T** (laminados e meios perfis: ½ IPE, ½ HEA, ½ HEB) e nas **cantoneiras duplas**, costas com
costas, a secção fica com a aba deitada e mede-se até à ponta da alma, que é um bordo e por isso um
mínimo. Se só se vir a aba de um lado, mede-se a saliência desse lado. Nas duplas, a distância entre
as duas faces das abas encostadas inclui a folga da chapa de nó, e só diz o máximo da espessura. A
família só é escolhida sozinha quando a forma se vê bem; com peças vizinhas na amostra, recorte-as
ou escolha à mão.

## Janelas por tipo de medição

Cada medição tem uma janela própria, calibrada em duas obras medidas
em 2026 (obra 1, pilares HEA 220 conhecidos; obra 2, montantes HEA 100 e secções
confirmadas por verificação independente):

| Tipo | Janela por omissão | Porquê |
|---|---|---|
| Envolve uma face de dentro (h − t_f) | catálogo entre lido − 6,0 e lido + 1,0 | lê-se 2 a 5 mm por excesso (tinta + incidência oblíqua) |
| Entre duas faces de dentro (h − 2t_f) | catálogo entre lido − 10,0 e lido + 1,0 | o mesmo excesso, uma vez por cada face |
| Entre faces de fora (h, tubos) | ± 3,5 | sem desvio sistemático; alturas com referência de contacto leem ~+3 |
| Larguras e abas (**minorantes**) | entre lido − 1,5 e lido + 20 | a nuvem perde os bordos: a leitura é um mínimo (uma largura lida de 275 exclui b = 260 sozinha, desde que a banda medida seja a face da peça e não uma parede, um elemento encostado ou um corte da nuvem) |
| Espessuras num bordo, alma | ± 1,5 | |
| t_f entre as duas faces do banzo | catálogo entre lido − 1,0 e lido + 6,0 | é o desvio da face de dentro ao contrário: leu-se 4,0 a 6,4 em HEA 100, que têm 8 |

Os perfis compatíveis ordenam-se pela distância ao **desvio esperado** de cada tipo (−3 mm nas
medições com uma face de dentro, −6 mm com duas, +3 mm no t_f entre faces, 0 nas outras), e não a zero. Por isso
h − t_f = 127,4 põe o HEA 140 (124,5) à frente do HEB 140 (128), sem excluir nenhum.

As janelas editam-se na «Afinação» da página.

## Estrutura

- `index.html` — a página das medições (sem build, sem dependências)
- `ajustar.html` — a página do ajuste sobre a nuvem
- `css/estilo.css` (comum) e `css/ajustar.css`
- `js/nuvem.js` — leitura de LAS, eixo da peça, secção, faces, medições e contornos
- `js/ajustar.js` — a interface do ajuste
- `js/identificar.js` — a lógica (famílias, medições, janelas, correção de inclinação)
- `js/app.js` — a interface das medições
- `js/perfis.js`, `js/perfis-u.js`, `js/perfis-lt.js`, `js/perfis-tubulares.js` — catálogos
  copiados do Steel_Frames (EN 10365; UPN/UPE; L e T Masterferro; tubos EN 10219). Ao
  atualizar lá, copiar de novo.
- `js/seccao.js` — propriedades das secções (daqui sai a área), também copiado do Steel_Frames
- `testes/identificar.js` — `node testes/identificar.js` (casos reais das duas obras de calibração)
- `testes/nuvem.js` — `node testes/nuvem.js` (amostras sintéticas; corre também as reais se existir
  a pasta `../amostra_perfis`, fora do repositório)
