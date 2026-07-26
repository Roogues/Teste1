/* Testes de integração: cartucho, PPU, DMA, APU e a ROM de demonstração. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { SNES, systemWithCode, stepCpu, pixel } = require('./helper');

/* ------------------------------------------------------------------ cartucho */

test('detecta LoROM pelo cabeçalho e mapeia o banco 0', () => {
  const sys = systemWithCode([0xea]);
  assert.strictEqual(sys.rom.mapping, 'LoROM');
  assert.strictEqual(sys.rom.mapAddress(0x00, 0x8000), 0);
  assert.strictEqual(sys.rom.mapAddress(0x80, 0x8000), 0, 'banco espelhado em $80');
  assert.strictEqual(sys.rom.mapAddress(0x00, 0x1000), -1, 'WRAM não é ROM');
});

test('detecta HiROM quando o cabeçalho está em $FFB0', () => {
  const data = new Uint8Array(0x20000);
  const h = 0xffb0;
  for (let i = 0; i < 21; i++) data[h + 0x10 + i] = 'HIROM DE TESTE       '.charCodeAt(i);
  data[h + 0x25] = 0x21;  // HiROM
  data[h + 0x27] = 0x0a;
  data[h + 0x29] = 0x01;
  data[h + 0x2e] = 0xff; data[h + 0x2f] = 0xff;
  data[h + 0x4c] = 0x00; data[h + 0x4d] = 0x80;
  const rom = new SNES.Rom(data);
  assert.strictEqual(rom.mapping, 'HiROM');
  assert.strictEqual(rom.mapAddress(0xc0, 0x0000), 0);
  assert.strictEqual(rom.mapAddress(0x40, 0x1234), 0x1234);
});

test('remove o cabeçalho de copiador de 512 bytes', () => {
  const base = new Uint8Array(0x8000);
  const h = 0x7fb0;
  for (let i = 0; i < 21; i++) base[h + 0x10 + i] = 'COM CABECALHO SMC    '.charCodeAt(i);
  base[h + 0x25] = 0x20; base[h + 0x29] = 0x01;
  base[h + 0x2e] = 0xff; base[h + 0x2f] = 0xff;
  base[h + 0x4c] = 0x00; base[h + 0x4d] = 0x80;
  const withHeader = new Uint8Array(0x8200);
  withHeader.set(base, 512);
  const rom = new SNES.Rom(withHeader);
  assert.ok(rom.hadCopierHeader);
  assert.strictEqual(rom.title, 'COM CABECALHO SMC');
});

test('SRAM da LoROM responde nos bancos $70-$7D', () => {
  const sys = systemWithCode([0xea], { ramSizeCode: 0x03 }); // 8 KB
  assert.strictEqual(sys.rom.sramSize, 8192);
  sys.bus.write(0x70, 0x0100, 0x42);
  assert.strictEqual(sys.bus.read(0x70, 0x0100), 0x42);
  assert.ok(sys.rom.sramDirty);
});

/* ----------------------------------------------------------------------- PPU */

test('VRAM incrementa conforme VMAIN e guarda a palavra escrita', () => {
  const sys = systemWithCode([0xea]);
  const ppu = sys.ppu;
  ppu.writeReg(0x2115, 0x80);   // incrementa após o byte alto, passo 1
  ppu.writeReg(0x2116, 0x00);
  ppu.writeReg(0x2117, 0x10);   // endereço $1000
  ppu.writeReg(0x2118, 0x34);
  ppu.writeReg(0x2119, 0x12);
  assert.strictEqual(ppu.vram[0x1000], 0x1234);
  assert.strictEqual(ppu.vramAddr, 0x1001);
});

test('CGRAM junta os dois bytes em uma cor BGR555', () => {
  const sys = systemWithCode([0xea]);
  const ppu = sys.ppu;
  ppu.writeReg(0x2121, 0x01);
  ppu.writeReg(0x2122, 0x1f);   // baixo
  ppu.writeReg(0x2122, 0x7c);   // alto
  assert.strictEqual(ppu.cgram[1], 0x7c1f);
  assert.strictEqual(ppu.cgramAddr, 0x02);
});

test('OAM escreve em pares e a tabela alta byte a byte', () => {
  const sys = systemWithCode([0xea]);
  const ppu = sys.ppu;
  ppu.writeReg(0x2102, 0x00);
  ppu.writeReg(0x2103, 0x00);
  ppu.writeReg(0x2104, 0xaa);   // fica no latch
  ppu.writeReg(0x2104, 0xbb);   // grava o par
  assert.strictEqual(ppu.oam[0], 0xaa);
  assert.strictEqual(ppu.oam[1], 0xbb);

  ppu.writeReg(0x2102, 0x00);
  ppu.writeReg(0x2103, 0x01);   // endereço de palavra $100 = tabela alta
  ppu.writeReg(0x2104, 0x55);
  assert.strictEqual(ppu.oam[0x200], 0x55);
});

test('blank forçado pinta a linha inteira de preto opaco', () => {
  const sys = systemWithCode([0xea]);
  sys.ppu.writeReg(0x2100, 0x8f);
  sys.ppu.renderScanline(10);
  assert.deepStrictEqual(pixel(sys, 100, 10), [0, 0, 0]);
  assert.strictEqual(sys.frameBuffer[(10 * 256 + 100) * 4 + 3], 255);
});

test('brilho de $2100 escurece proporcionalmente', () => {
  const sys = systemWithCode([0xea]);
  const ppu = sys.ppu;
  ppu.cgram[0] = 0x7fff;              // backdrop branco
  ppu.writeReg(0x2100, 0x0f);         // brilho máximo
  ppu.renderScanline(0);
  const full = pixel(sys, 0, 0);
  ppu.writeReg(0x2100, 0x07);         // metade
  ppu.renderScanline(0);
  const half = pixel(sys, 0, 0);
  assert.strictEqual(full[0], 255);
  assert.ok(half[0] > 100 && half[0] < 160, `esperado ~50% de brilho, veio ${half[0]}`);
});

/* ----------------------------------------------------------------------- DMA */

test('DMA modo 0 copia da ROM para a CGRAM', () => {
  // Escreve $2121=0, configura o canal 0 e dispara com $420B.
  const code = [
    0xa9, 0x00, 0x8d, 0x21, 0x21,       // LDA #$00 : STA $2121
    0xa9, 0x00, 0x8d, 0x00, 0x43,       // LDA #$00 : STA $4300 (modo 0)
    0xa9, 0x22, 0x8d, 0x01, 0x43,       // LDA #$22 : STA $4301 (destino $2122)
    0xa9, 0x00, 0x8d, 0x02, 0x43,       // origem $9000
    0xa9, 0x90, 0x8d, 0x03, 0x43,
    0xa9, 0x00, 0x8d, 0x04, 0x43,       // banco 0
    0xa9, 0x04, 0x8d, 0x05, 0x43,       // 4 bytes
    0xa9, 0x00, 0x8d, 0x06, 0x43,
    0xa9, 0x01, 0x8d, 0x0b, 0x42,       // dispara canal 0
  ];
  const sys = systemWithCode(code);
  // Dados em $009000 → offset 0x1000 no arquivo LoROM.
  sys.rom.data.set([0x1f, 0x00, 0xe0, 0x7f], 0x1000);
  stepCpu(sys, code.length / 5 * 2);
  assert.strictEqual(sys.ppu.cgram[0], 0x001f, 'primeira cor');
  assert.strictEqual(sys.ppu.cgram[1], 0x7fe0, 'segunda cor');
});

/* ----------------------------------------------------------------------- APU */

test('a IPL ROM do SPC700 completa o handshake $AA/$BB', () => {
  const sys = systemWithCode([0x80, 0xfe]); // BRA *
  sys.runFrame();
  assert.strictEqual(sys.bus.read(0x00, 0x2140), 0xaa);
  assert.strictEqual(sys.bus.read(0x00, 0x2141), 0xbb);
});

test('o APU produz amostras de áudio continuamente', () => {
  const sys = systemWithCode([0x80, 0xfe]);
  sys.runFrame();
  const perFrame = sys.apu.available();
  // 32000 amostras/s ÷ ~60 quadros ≈ 533 por quadro.
  assert.ok(perFrame > 450 && perFrame < 620, `amostras por quadro fora do esperado: ${perFrame}`);
});

/* ------------------------------------------------------------ NMI e vblank */

test('o vblank levanta o flag de NMI e chama o vetor quando habilitado', () => {
  //  CLC XCE  LDA #$81 STA $4200   (NMI ligado)  BRA *
  const sys = systemWithCode([0x18, 0xfb, 0xa9, 0x81, 0x8d, 0x00, 0x42, 0x80, 0xfe]);
  sys.rom.data[0x7fea] = 0x20;  // vetor NMI nativo -> $8020
  sys.rom.data[0x7feb] = 0x80;
  sys.rom.data[0x0020] = 0x40;  // RTI
  for (let i = 0; i < 8; i++) sys.cpu.step();
  assert.ok(sys.bus.nmiEnabled);

  let sawNmi = false;
  for (let line = 0; line < 262 && !sawNmi; line++) {
    sys.runScanline();
    if (sys.cpu.PC === 0x8020 || sys.bus.nmiFlag) sawNmi = true;
  }
  assert.ok(sawNmi, 'o NMI de vblank deveria ter acontecido');
});

/* ------------------------------------------------------- ROM de demonstração */

test('a ROM de demonstração desenha a cena completa', () => {
  const rom = new SNES.Rom(SNES.buildDemoRom());
  const sys = new SNES.System();
  sys.loadRom(rom);
  for (let i = 0; i < 5; i++) sys.runFrame();

  assert.strictEqual(sys.ppu.bgMode, 1, 'modo de fundo configurado pelo programa');
  assert.strictEqual(sys.ppu.mainScreen & 1, 1, 'BG1 na tela principal');
  assert.strictEqual(sys.ppu.forcedBlank, false);

  const [r, g, b] = pixel(sys, 186, 62);
  assert.ok(r > 200 && g > 180 && b < 180, `o sol deveria ser amarelo claro: ${r},${g},${b}`);

  const sky = pixel(sys, 4, 4);
  assert.ok(sky[2] > sky[0], 'o céu deve puxar para o azul');

  // O título é branco: procura pixels claros na faixa de texto.
  let brancos = 0;
  for (let y = 16; y < 32; y++) {
    for (let x = 70; x < 190; x++) {
      const p = pixel(sys, x, y);
      if (p[0] > 240 && p[1] > 240 && p[2] > 240) brancos++;
    }
  }
  assert.ok(brancos > 100, `o título deveria ter pixels brancos, achei ${brancos}`);

  // A cena tem variedade de cores (não é uma tela chapada).
  const cores = new Set();
  for (let y = 0; y < 224; y += 4) {
    for (let x = 0; x < 256; x += 4) cores.add(pixel(sys, x, y).join(','));
  }
  assert.ok(cores.size >= 10, `poucas cores distintas: ${cores.size}`);
});

/* -------------------------------------------------------------- save states */

test('estado salvo e recarregado reproduz o mesmo quadro', () => {
  const rom = new SNES.Rom(SNES.buildDemoRom());
  const sys = new SNES.System();
  sys.loadRom(rom);
  for (let i = 0; i < 3; i++) sys.runFrame();

  const state = JSON.parse(JSON.stringify(sys.saveState()));
  const antes = Array.from(sys.frameBuffer.subarray(0, 4096));

  for (let i = 0; i < 3; i++) sys.runFrame();
  sys.loadState(state);
  sys.runFrame();

  const depois = Array.from(sys.frameBuffer.subarray(0, 4096));
  assert.deepStrictEqual(depois, antes, 'o quadro após restaurar deve ser idêntico');
});
