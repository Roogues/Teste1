# 🎮 SuperNova — Emulador de Super Nintendo com melhoria de imagem

Emulador de Super Nintendo (SNES / Super Famicom) que roda direto no navegador,
com um pipeline de tratamento de imagem em WebGL2 para deixar os jogos com
aparência melhor do que a original: ampliação inteligente, nitidez, brilho
difuso, correção de cor e emulação de TV de tubo.

## Como usar

Abra `snes/index.html` em um navegador moderno. Não precisa de instalação,
servidor ou dependências.

1. Clique em **✨ Demonstração** para ver uma cena de teste sem precisar de ROM.
2. Ou clique em **📂 Abrir ROM** (ou arraste o arquivo para a janela) para
   carregar `.sfc`, `.smc`, `.fig`, `.swc` ou um `.zip` contendo uma dessas.
3. Escolha um **perfil de imagem** na barra lateral e ajuste o que quiser.
4. Marque **Comparar antes / depois** para ver a metade esquerda sem tratamento
   e a direita tratada, com uma régua que você move.

Os arquivos são lidos localmente pelo navegador — nada é enviado para servidor
nenhum. Use apenas cópias de cartuchos que você possui; o emulador não vem com
jogos e não baixa nenhum.

## A melhoria de imagem

O quadro original do console tem 256×224 pixels. Ele passa por dois estágios em
WebGL2 antes de chegar à tela.

### Estágio 1 — ampliação

| Algoritmo | O que faz | Bom para |
|---|---|---|
| **Pixel puro** | Vizinho mais próximo, sem tratamento | Ver o jogo exatamente como era |
| **Suavizado (bilinear)** | Interpolação linear simples | Suavizar tudo, inclusive o que não devia |
| **Bilinear nítido** | Pixel quadrado com fronteira suave de 1 pixel de tela | Escalas não inteiras sem borrão nem pixels tortos |
| **Scale2x / EPX** | Regra clássica de canto: não inventa cores novas | Manter a paleta original com bordas menos escadeadas |
| **Scale3x** | Versão 3× da mesma ideia, com 9 sub-pixels | Telas grandes preservando o estilo pixel art |
| **xBR (bordas curvas)** | Detecção de borda em diagonal com interpolação — adaptação livre de escala das regras do xBR | Melhor resultado geral: curvas ficam curvas |
| **Antisserrilhado direcional** | Suavização guiada pelo gradiente local | Tirar só o serrilhado, sem mexer nas áreas planas |

A **escala interna** define o tamanho da textura intermediária (1× a 6×). Mais
escala dá mais detalhe nas bordas e custa mais GPU.

### Estágio 2 — acabamento

- **Nitidez** — máscara de desfoque (unsharp mask) para recuperar definição.
- **Brilho difuso** — halo em volta das áreas claras, como num tubo real.
- **Sangramento NTSC** — mistura de croma horizontal, imitando o sinal composto.
- **Scanlines** com espessura de feixe ajustável e ganho por luminância.
- **Máscara de fósforo** — grade de abertura (Trinitron), shadow mask ou slot mask.
- **Curvatura** do tubo e **vinheta**.
- **Cor** — saturação, contraste, brilho e gama.
- **Proporção** — 4:3 (como na TV da época), 8:7 (pixels quadrados) ou escala
  inteira (sem distorção nenhuma).

### Perfis prontos

| Perfil | Ideia |
|---|---|
| Original | Nada aplicado, 8:7, para referência |
| HD suave | xBR + nitidez leve + brilho difuso — o padrão |
| Nítido moderno | Bilinear nítido com cor realçada, sem efeito retrô |
| TV de tubo | Scanlines, máscara, curvatura, glow e sangramento NTSC |
| Arcade | Scale3x com slot mask e brilho forte |
| Pixel perfeito | Vizinho mais próximo em escala inteira, com scanline sutil |

## O que está emulado

- **CPU Ricoh 5A22 (65C816)** — os 256 opcodes, modos nativo e de emulação,
  acumulador/índices de 8 ou 16 bits, modo decimal, `MVN`/`MVP`, `WAI`/`STP`,
  NMI/IRQ/BRK/COP e contagem de ciclos mestre por acesso (6/8/12).
- **PPU** — modos de fundo 0 a 7, tiles de 8×8 e 16×16, 2/4/8 bpp, Mode 7 com
  matriz afim e EXTBG, deslocamento por tile (modos 2/4/6), sprites com as oito
  combinações de tamanho e limite de 32 por linha, janelas com as quatro lógicas,
  mosaico, color math (soma/subtração, meia intensidade, cor fixa), cor direta,
  brilho global e overscan de 239 linhas.
- **APU** — SPC700 completo com a IPL ROM de boot, os três timers, as portas de
  comunicação, e o S-DSP com 8 vozes: amostras BRR com os quatro filtros,
  envelopes ADSR e GAIN, ruído, modulação de pitch e eco com FIR de 8 taps.
- **Sistema** — mapeamento LoROM/HiROM/ExHiROM, SRAM com bateria, DMA (8 canais,
  todos os modos de transferência), HDMA direto e indireto, multiplicação e
  divisão por hardware, leitura automática dos controles e FastROM.

Extras: estados salvos, SRAM persistida no navegador, avanço rápido, controle
por teclado, gamepad e toque, e captura de tela em PNG já com o tratamento.

## Limitações conhecidas

São gaps reais, não "quase prontos":

- **Coprocessadores não são emulados** (SuperFX, SA-1, DSP-1, S-DD1, CX4…).
  Jogos como *Star Fox*, *Super Mario RPG* e *Yoshi's Island* não rodam — o
  emulador avisa na barra de status quando o cabeçalho declara um desses chips.
- **Modos de alta resolução (5 e 6) e pseudo-hires** são compostos em 256 pixels
  de largura, sem os 512 reais; entrelaçamento não é emulado.
- **Temporização por scanline**: o IRQ horizontal é aplicado no ponto certo da
  linha, mas efeitos que dependem de precisão de ciclo dentro da linha (alguns
  truques de rasterização) podem sair errados.
- **Áudio com interpolação linear** em vez da tabela gaussiana original do DSP —
  o timbre fica levemente mais brilhante que no console.
- Sem multitap, mouse, Super Scope ou netplay.

## Controles

| Teclado | SNES |
|---|---|
| ← ↑ → ↓ | direcional |
| Z / X | B / A |
| A / S | Y / X |
| Q / W | L / R |
| Enter | Start |
| Espaço | Select |
| Tab (segurando) | avanço rápido |
| P | pausa |
| F2 / F4 | salvar / carregar estado |

Gamepads USB/Bluetooth são detectados automaticamente (dois controles). Em
telas de toque aparecem botões na própria tela.

## Estrutura

| Arquivo | Descrição |
|---|---|
| `index.html` | Interface e carregamento dos módulos |
| `css/style.css` | Estilo da interface |
| `js/core/rom.js` | Cabeçalho do cartucho e mapeamento de memória |
| `js/core/cpu.js` | CPU 65C816 |
| `js/core/ppu.js` | Renderização de vídeo por scanline |
| `js/core/spc700.js` | CPU de som + IPL ROM + timers |
| `js/core/dsp.js` | S-DSP (vozes, BRR, envelopes, eco) |
| `js/core/apu.js` | Sincronização do APU e buffer de amostras |
| `js/core/bus.js` | Barramento, registradores, DMA e HDMA |
| `js/core/snes.js` | Escalonamento por scanline e estados salvos |
| `js/video/shaders.js` | Shaders GLSL dos filtros e do acabamento |
| `js/video/renderer.js` | Pipeline WebGL2 de dois passos |
| `js/audio/audio.js` | Saída de áudio e reamostragem |
| `js/demo/demo.js` | Gera a ROM de demonstração em tempo de execução |
| `js/ui/app.js` | Interface, controles e laço principal |
| `tests/` | Testes automatizados (Node) |

## Testes

```bash
cd snes
npm test          # ou: node --test "tests/*.test.js"
```

São 36 testes cobrindo instruções e flags do 65C816, mapeamento de cartuchos,
VRAM/CGRAM/OAM, sprites, janelas, color math, mosaico, DMA, o handshake da IPL
ROM do SPC700, o NMI de vblank, estados salvos e uma verificação de ponta a
ponta que roda a ROM de demonstração e confere os pixels do quadro gerado.
