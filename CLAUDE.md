# Perfis da Nuvem — notas para o Claude

Página (HTML/CSS/JS puro, sem build e sem dependências) para identificar perfis
metálicos a partir de medições em nuvens de pontos. Projeto do Pedro Pinto
(EQS Engenharia), independente do `~/CLAUDE/Steel_Frames` mas com os catálogos de lá.
Interface, comentários e commits em português de Portugal; números com vírgula decimal.
Por decisão do utilizador (16/12/2026) o repositório é público e os seus textos não
identificam as obras dos levantamentos: dizem só «obra 1» e «obra 2», também nas
mensagens de commit.

## Estrutura e comandos

- Tudo se edita diretamente (não há `construir.js`): `index.html` (introduzir medições) e
  `ajustar.html` (ajustar sobre a nuvem) carregam os `js/*.js`; estilo comum em `css/estilo.css`.
- Depois de qualquer alteração: `node testes/identificar.js` e `node testes/nuvem.js` (têm de
  acabar em «Tudo bem»). Os testes usam os casos reais das duas obras de calibração: não os
  enfraquecer para fazer passar código.
- Catálogos (`js/perfis*.js`) e `js/seccao.js` (propriedades das secções) são **cópias** do Steel_Frames (`src/js/`): não editar à mão;
  para atualizar, copiar de novo de lá e correr os testes.
- A lógica vive em `js/identificar.js` (sem DOM, exporta `Identificar` e funciona em node);
  `js/app.js` só faz interface. Manter esta separação. O mesmo no ajuste: `js/nuvem.js`
  (LAS, eixo, secção, faces, medições, contornos) não toca no DOM; `js/ajustar.js` é a interface.
- **Nunca pôr amostras de obra no repositório** (é público): as reais vivem em
  `../amostra_perfis`, e `testes/nuvem.js` só as corre se lá estiverem.

## Decisões já tomadas (não reverter sem falar com o utilizador)

- **Semântica das medições**: cada medição declara as faces que a definem. Tipos de janela:
  `interior` (envolve uma face de dentro: assimétrica, catálogo até 6,0 mm abaixo e 1,0 acima
  da leitura), `exterior` (± 3,5), `minorante` (larguras/abas: −1,5 a +20 — a nuvem só perde
  bordo, a leitura é um mínimo), `espessura` (± 1,5). Origem: calibrações na obra 1
  (HEA 220 conhecidos: h−tf +2 a +5; banzo −4 a −9; alma −0,4) e na obra 2 (montantes HEA 100
  sem desvio nas faces de fora; faces de dentro +2,5 a +4; larguras sub-lidas até 17 mm).
- **Correção de inclinação** (peça a θ da horizontal, corte vertical pelo eixo):
  perpendicular = horizontal × sin θ = vertical × cos θ; recusa-se a correção quando o fator
  é < 0,1 (medição quase paralela às faces).
- **Só LAS no ajuste, sem LAZ** (17/12/2026): ler LAZ obrigava a incluir uma biblioteca.
- **O eixo da peça tira-se das normais**, não da direção principal dos pontos: em amostras de
  10 a 20 cm a PCA falha 40 a 90°. Depois afina-se com a inclinação residual das faces.
- **`tff` (tf entre as duas faces) é diferente de `tf` (num bordo)**: lê-se uns 3 mm por defeito
  (janela `entre_faces`, o `interior` ao contrário). A pontuação mede a distância ao desvio
  esperado de cada tipo (`Identificar.esperado`), não a zero.
- Com h e tf medidos, o ajuste não acrescenta h − tf: não é uma medição independente.
- As linhas propostas são só um ponto de partida: quando a face de fora ou de dentro é duvidosa,
  a página avisa, e um perfil excluído por menos de 2 mm aparece como «excluído por pouco».
- A largura **nunca decide para baixo** (minorante): 263 lidos excluem b = 260, mas 126
  lidos não escolhem entre 120 e 140.
- A sugestão de desempate escolhe a medição por fazer com mais valores distintos entre os
  compatíveis, com preferência pelas dimensões exteriores sobre as espessuras.
- Repositório **público desde 16/12/2026** (decisão do Pedro: o GitHub Pages do plano
  gratuito só existe em repositórios públicos), servido em
  https://philosadelphos.github.io/Perfis_Nuvem/. A página mantém o `noindex` e continua a
  não guardar nem enviar dados (as medições ficam no browser de quem a usa). Não acrescentar
  rastreadores nem fontes externas: funciona offline via `file://`.
- O ajuste sobre a nuvem trata I/H, U, cantoneiras simples e duplas, T e tubos (17/12/2026); cada
  grupo tem as suas linhas (`LINHAS`, `LINHAS_L`, `LINHAS_T`, `LINHAS_C`, `LINHAS_R`).
- **T e duplas**: a ponta da alma é um bordo, logo `hponta` e `junta` são minorantes. Nas duplas a
  folga não se conhece: 2·t + folga tem a janela `folga` (catálogo até 14 mm abaixo). Só se
  reconhecem sozinhos com proporções plausíveis e ≥ 70 % dos pontos explicados pelas linhas.
- **Tubos**: só os redondos se reconhecem sozinhos (≥ 80 % dos pontos no círculo: nas amostras reais
  os tubos dão 89 a 98 % e as outras peças até 73 %). Um tubo quadrado visto por duas ou três faces
  é igual a uma cantoneira ou a um U: a página avisa, não adivinha. Sem espessura medida, cada
  tamanho aparece uma só vez, com a gama de espessuras.
- **Área na tabela** (pedido do Pedro): vem de `js/seccao.js`, cópia do Steel_Frames. Não se comparam
  áreas de tubos sem a espessura medida. A área ordena a tração, não a encurvadura: a nota fica.
- **Cantoneira, face de fora ou de dentro** (17/12/2026): decidem as normais do LAS (campos extra
  NormalX/Y/Z), se estiverem orientadas para o scanner; com todas viradas para cima (o «+Z» do
  CloudCompare) ignoram-se. A forma do canto **não serve**: em 19 amostras reais a curva leu-se igual
  por fora e por dentro. Sem normais fica «fora» (perfil mais pequeno, lado da segurança) e avisa-se;
  com as duas faces numa aba, a face única da outra é de fora se passar por cima da espessura até ao
  canto, e de dentro se parar antes.
- **Aba medida da face de dentro** = aba − t: chaves `amaiord`/`amenord`, também minorantes. Um L 80×80×8
  visto por dentro lê 68 e já foi tomado por L 70.
- As pontas das abas descontam 0,43 σ da suavização (os casos sintéticos liam 0,7 mm a mais). Só nas
  cantoneiras simples; T, duplas e tubos ficaram como estavam.
- Aba com menos de 15 % da densidade de pontos da outra: ponta desligada, com aviso.
- Uma amostra com banzo ou chapa encostados à cantoneira não se separa sozinha: é para isso que
  serve o recorte. Não tentar adivinhar a peça nesses casos.
- **As linhas ficam onde o utilizador as larga** (pedido do Pedro, 17/12/2026): o encosto automático, a
  4 mm, desfazia o ajuste fino nas peças pequenas. Encostar é a pedido (duplo clique) ou com a caixa
  ligada, e aí só a 10 pixéis.
- Trocar a face de fora pela de dentro é sempre **proposta** ao utilizador, nunca feita sozinha.
- **h − 2tf tem janela própria** (`interior2`: catálogo até 10 mm abaixo da leitura, desvio esperado
  −6), por envolver duas faces de dentro (decisão do Pedro, 17/12/2026). h − tf fica nos 6 mm.
- Famílias: I/H (IPE/HEA/HEB/HEM), U (UPN/UPE), L, 2 L, T e meios perfis, tubos (CHS/SHS/RHS). Enformados a
  frio (ómega/C/Z) ficaram de fora de propósito: noutra iteração, se fizerem falta.
