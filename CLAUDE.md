# Perfis da Nuvem — notas para o Claude

Página (HTML/CSS/JS puro, sem build e sem dependências) para identificar perfis
metálicos a partir de medições em nuvens de pontos. Projeto do Pedro Pinto
(EQS Engenharia), independente do `~/CLAUDE/Steel_Frames` mas com os catálogos de lá.
Interface, comentários e commits em português de Portugal; números com vírgula decimal.
Por decisão do utilizador (16/12/2026) o repositório é público e os seus textos não
identificam as obras dos levantamentos: dizem só «obra 1» e «obra 2», também nas
mensagens de commit.

## Estrutura e comandos

- Tudo se edita diretamente (não há `construir.js`): `index.html` carrega os `js/*.js`.
- Depois de qualquer alteração: `node testes/identificar.js` (tem de acabar em
  «Tudo bem»). Os testes usam os casos reais das duas obras de calibração: não os
  enfraquecer para fazer passar código.
- Catálogos (`js/perfis*.js`) são **cópias** do Steel_Frames (`src/js/`): não editar à mão;
  para atualizar, copiar de novo de lá e correr os testes.
- A lógica vive em `js/identificar.js` (sem DOM, exporta `Identificar` e funciona em node);
  `js/app.js` só faz interface. Manter esta separação.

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
- A largura **nunca decide para baixo** (minorante): 263 lidos excluem b = 260, mas 126
  lidos não escolhem entre 120 e 140.
- A sugestão de desempate escolhe a medição por fazer com mais valores distintos entre os
  compatíveis, com preferência pelas dimensões exteriores sobre as espessuras.
- Repositório **público desde 16/12/2026** (decisão do Pedro: o GitHub Pages do plano
  gratuito só existe em repositórios públicos), servido em
  https://philosadelphos.github.io/Perfis_Nuvem/. A página mantém o `noindex` e continua a
  não guardar nem enviar dados (as medições ficam no browser de quem a usa). Não acrescentar
  rastreadores nem fontes externas: funciona offline via `file://`.
- Famílias v1: I/H (IPE/HEA/HEB/HEM), U (UPN/UPE), L, T, tubos (CHS/SHS/RHS). Enformados a
  frio (ómega/C/Z) ficaram de fora de propósito: noutra iteração, se fizerem falta.
