/* Testes de sprites, janelas e color math do PPU. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { systemWithCode, pixel } = require('./helper');

/* Prepara um PPU com um sprite 8x8 sólido usando a cor 1 da paleta 0 de OBJ. */
function setupSprite(sys, { x = 32, y = 40, priority = 2, palette = 0 } = {}) {
  const ppu = sys.ppu;
  ppu.writeReg(0x2100, 0x0f);      // sem blank, brilho máximo
  ppu.writeReg(0x2101, 0x00);      // sprites 8x8 / 16x16, base de caracteres $0000

  // Caractere 0: todas as linhas com o bitplane 0 ligado => índice de cor 1.
  for (let row = 0; row < 8; row++) ppu.vram[row] = 0x00ff;

  // Cor 1 da primeira paleta de sprites (CGRAM 129) = vermelho puro.
  ppu.cgram[128 + palette * 16 + 1] = 0x001f;

  ppu.oam[0] = x & 0xff;
  ppu.oam[1] = y;
  ppu.oam[2] = 0x00;                                   // tile 0
  ppu.oam[3] = (palette << 1) | (priority << 4);
  ppu.oam[0x200] = 0x00;                               // x alto = 0, tamanho pequeno

  ppu.writeReg(0x212c, 0x10);      // tela principal: só OBJ
}

test('um sprite aparece na posição indicada por OAM', () => {
  const sys = systemWithCode([0xea]);
  setupSprite(sys, { x: 32, y: 40 });
  sys.ppu.renderScanline(42);
  assert.deepStrictEqual(pixel(sys, 34, 42), [255, 0, 0], 'pixel dentro do sprite');
  assert.deepStrictEqual(pixel(sys, 20, 42), [0, 0, 0], 'fora do sprite fica o backdrop');
});

test('o sprite não é desenhado em linhas fora da sua altura', () => {
  const sys = systemWithCode([0xea]);
  setupSprite(sys, { x: 32, y: 40 });
  sys.ppu.renderScanline(60);
  assert.deepStrictEqual(pixel(sys, 34, 60), [0, 0, 0]);
});

test('o espelhamento horizontal inverte o desenho do sprite', () => {
  const sys = systemWithCode([0xea]);
  setupSprite(sys, { x: 32, y: 40 });
  // Caractere com apenas a coluna 0 acesa.
  for (let row = 0; row < 8; row++) sys.ppu.vram[row] = 0x0080;
  sys.ppu.renderScanline(42);
  assert.deepStrictEqual(pixel(sys, 32, 42), [255, 0, 0]);

  sys.ppu.oam[3] |= 0x40; // espelha em X
  sys.ppu.renderScanline(42);
  assert.deepStrictEqual(pixel(sys, 32, 42), [0, 0, 0]);
  assert.deepStrictEqual(pixel(sys, 39, 42), [255, 0, 0]);
});

test('sprite de índice menor fica na frente quando há sobreposição', () => {
  const sys = systemWithCode([0xea]);
  setupSprite(sys, { x: 32, y: 40 });
  // Segundo sprite, mesma posição, cor 2 (azul) na paleta 0 de OBJ.
  sys.ppu.cgram[128 + 2] = 0x7c00;
  for (let row = 0; row < 8; row++) sys.ppu.vram[16 + row] = 0x00ff; // tile 1, bitplane 1
  sys.ppu.oam[4] = 32;
  sys.ppu.oam[5] = 40;
  sys.ppu.oam[6] = 0x01;
  sys.ppu.oam[7] = 0x20;
  sys.ppu.renderScanline(42);
  assert.deepStrictEqual(pixel(sys, 34, 42), [255, 0, 0], 'o sprite 0 vence o sprite 1');
});

test('a janela 1 recorta a camada quando habilitada em $212E', () => {
  const sys = systemWithCode([0xea]);
  setupSprite(sys, { x: 32, y: 40 });
  sys.ppu.writeReg(0x2125, 0x02);  // WOBJSEL: OBJ usa a janela 1
  sys.ppu.writeReg(0x2126, 30);    // WH0 = esquerda
  sys.ppu.writeReg(0x2127, 36);    // WH1 = direita
  sys.ppu.writeReg(0x212e, 0x10);  // recorta OBJ na tela principal

  sys.ppu.renderScanline(42);
  assert.deepStrictEqual(pixel(sys, 34, 42), [0, 0, 0], 'dentro da janela o sprite some');
  assert.deepStrictEqual(pixel(sys, 38, 42), [255, 0, 0], 'fora da janela continua visível');
});

test('color math soma a cor fixa à tela principal', () => {
  const sys = systemWithCode([0xea]);
  const ppu = sys.ppu;
  ppu.writeReg(0x2100, 0x0f);
  ppu.cgram[0] = 0x0010;            // backdrop com vermelho médio
  ppu.writeReg(0x212c, 0x00);       // nenhuma camada: fica só o backdrop
  ppu.writeReg(0x2131, 0x20);       // color math habilitado no backdrop
  ppu.writeReg(0x2132, 0x9f);       // cor fixa: azul no máximo (bit 7 = B)

  ppu.renderScanline(5);
  const [, , b] = pixel(sys, 10, 5);
  assert.ok(b > 200, `o azul da cor fixa deveria ter sido somado, veio ${b}`);
});

test('mosaico repete o pixel em blocos', () => {
  const sys = systemWithCode([0xea]);
  const ppu = sys.ppu;
  ppu.writeReg(0x2100, 0x0f);
  ppu.writeReg(0x2105, 0x00);       // modo 0
  ppu.writeReg(0x212c, 0x01);       // BG1 na tela principal

  // Tilemap em $0000 apontando para tiles diferentes por coluna.
  ppu.writeReg(0x2107, 0x00);
  ppu.bgCharBase[0] = 0x1000;
  for (let i = 0; i < 32; i++) ppu.vram[i] = i & 1;   // alterna tile 0 e 1
  // Tile 0 transparente, tile 1 com a cor 1.
  for (let row = 0; row < 8; row++) ppu.vram[0x1000 + 8 + row] = 0xffff;
  ppu.cgram[1] = 0x7fff;

  ppu.writeReg(0x2106, 0x00);       // sem mosaico
  ppu.renderScanline(0);
  const semMosaico = pixel(sys, 0, 0);

  ppu.writeReg(0x2106, 0xf1);       // mosaico 16 no BG1
  ppu.renderScanline(0);
  const comMosaico = pixel(sys, 12, 0);
  // Com mosaico de 16 pixels, a coluna 12 recebe a cor da coluna 0.
  assert.deepStrictEqual(comMosaico, semMosaico);
});
