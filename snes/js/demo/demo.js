/* =========================================================================
   demo.js — Gera uma ROM de demonstração em tempo de execução.

   A imagem (paisagem com sol, montanhas, água e o título) é desenhada em
   16 cores, fatiada em tiles 4bpp e montada num cartucho LoROM junto com um
   programa 65816 que faz o upload por DMA e liga o BG1 no modo 1.
   Serve para experimentar os filtros sem precisar de uma ROM comercial e
   também como teste de integração de CPU + DMA + PPU.
   ========================================================================= */
(function (global) {
  'use strict';
  const SNES = (global.SNES = global.SNES || {});

  const IMG_W = 256, IMG_H = 224;
  const TILES_X = 32, TILES_Y = 28;

  // Paleta de 16 cores em BGR555.
  const bgr = (r, g, b) => ((b >> 3) << 10) | ((g >> 3) << 5) | (r >> 3);
  const PALETTE = [
    bgr(0, 0, 0),        // 0 transparente/preto
    bgr(24, 30, 82),     // 1 céu alto
    bgr(52, 62, 130),    // 2 céu médio
    bgr(112, 92, 168),   // 3 céu baixo
    bgr(240, 168, 92),   // 4 halo do sol
    bgr(255, 224, 132),  // 5 sol
    bgr(38, 34, 68),     // 6 montanha distante
    bgr(58, 50, 96),     // 7 montanha próxima
    bgr(28, 24, 52),     // 8 sombra da montanha
    bgr(236, 240, 250),  // 9 neve
    bgr(30, 60, 110),    // 10 água escura
    bgr(52, 110, 170),   // 11 água clara
    bgr(120, 190, 230),  // 12 reflexo
    bgr(255, 255, 255),  // 13 texto
    bgr(255, 92, 140),   // 14 destaque
    bgr(94, 232, 214),   // 15 destaque 2
  ];

  /* Letras 5x7 usadas no título, uma linha de bits por caractere. */
  const FONT = {
    S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
    U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
    P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
    E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
    R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
    N: ['10001', '11001', '10101', '10101', '10011', '10001', '10001'],
    O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
    V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
    A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  };

  /* Desenha a imagem de demonstração como índices de paleta (0-15). */
  function drawImage() {
    const px = new Uint8Array(IMG_W * IMG_H);
    const set = (x, y, c) => {
      if (x >= 0 && x < IMG_W && y >= 0 && y < IMG_H) px[y * IMG_W + x] = c;
    };

    // Céu em faixas + sol com halo.
    const sunX = 186, sunY = 62, sunR = 26;
    for (let y = 0; y < IMG_H; y++) {
      for (let x = 0; x < IMG_W; x++) {
        let c = y < 50 ? 1 : y < 90 ? 2 : 3;
        const d = Math.hypot(x - sunX, y - sunY);
        if (d < sunR) c = 5;
        else if (d < sunR + 14) c = 4;
        set(x, y, c);
      }
    }

    // Montanhas: duas cadeias com topos nevados e sombra em diagonal.
    const ridge = (baseY, height, color, shadow, snow) => {
      for (let x = 0; x < IMG_W; x++) {
        const t = x / IMG_W;
        const h = height * (0.55 + 0.45 * Math.sin(t * 7.2 + baseY) * Math.cos(t * 3.1));
        const top = Math.round(baseY - Math.abs(h));
        for (let y = top; y < IMG_H; y++) {
          // O lado direito do pico fica na sombra.
          const slopeShadow = ((x + y) % 2 === 0) && x > IMG_W / 2 ? shadow : color;
          set(x, y, y < top + 6 && snow ? 9 : slopeShadow);
        }
      }
    };
    ridge(150, 64, 6, 8, true);
    ridge(172, 40, 7, 8, false);

    // Água com ondas horizontais e reflexo do sol.
    for (let y = 178; y < IMG_H; y++) {
      for (let x = 0; x < IMG_W; x++) {
        const wave = Math.sin(x * 0.18 + y * 0.55) + Math.sin(x * 0.06 - y * 0.3);
        let c = wave > 0.7 ? 11 : 10;
        if (Math.abs(x - sunX) < 12 + (y - 178) * 0.7 && wave > 0.2) c = 12;
        set(x, y, c);
      }
    }

    // Título "SUPERNOVA" em pixels grandes (escala 2, com sombra).
    const text = 'SUPERNOVA';
    const scale = 2;
    const charW = 6 * scale;
    let tx = Math.round((IMG_W - text.length * charW) / 2);
    const ty = 16;
    for (const ch of text) {
      const glyph = FONT[ch];
      for (let row = 0; row < glyph.length; row++) {
        for (let col = 0; col < 5; col++) {
          if (glyph[row][col] !== '1') continue;
          for (let dy = 0; dy < scale; dy++) {
            for (let dx = 0; dx < scale; dx++) {
              set(tx + col * scale + dx + 1, ty + row * scale + dy + 1, 8);   // sombra
              set(tx + col * scale + dx, ty + row * scale + dy, 13);          // letra
            }
          }
        }
      }
      tx += charW;
    }

    // Faixa colorida embaixo: mostra bordas duras entre cores saturadas.
    for (let x = 0; x < IMG_W; x++) {
      const c = [13, 14, 15, 5, 11][Math.floor(x / 52) % 5];
      for (let y = IMG_H - 10; y < IMG_H - 4; y++) set(x, y, c);
    }

    // Círculos e diagonais: material clássico para comparar filtros.
    for (let i = 0; i < 5; i++) {
      const cx = 24 + i * 26, cy = 205, r = 7;
      for (let y = -r; y <= r; y++) {
        for (let x = -r; x <= r; x++) {
          if (x * x + y * y <= r * r) set(cx + x, cy + y, 13 + (i % 3));
        }
      }
    }
    for (let i = 0; i < 40; i++) set(200 + i, 200 + Math.floor(i / 2), 15);

    return px;
  }

  /* Converte a imagem em tiles 4bpp no formato do SNES (planos intercalados). */
  function toTiles(px) {
    const count = TILES_X * TILES_Y;
    const out = new Uint8Array(count * 32);
    for (let ty = 0; ty < TILES_Y; ty++) {
      for (let tx = 0; tx < TILES_X; tx++) {
        const tile = ty * TILES_X + tx;
        for (let row = 0; row < 8; row++) {
          let p0 = 0, p1 = 0, p2 = 0, p3 = 0;
          for (let col = 0; col < 8; col++) {
            const c = px[(ty * 8 + row) * IMG_W + tx * 8 + col] & 0x0f;
            const bit = 7 - col;
            p0 |= ((c >> 0) & 1) << bit;
            p1 |= ((c >> 1) & 1) << bit;
            p2 |= ((c >> 2) & 1) << bit;
            p3 |= ((c >> 3) & 1) << bit;
          }
          const base = tile * 32;
          out[base + row * 2] = p0;
          out[base + row * 2 + 1] = p1;
          out[base + 16 + row * 2] = p2;
          out[base + 16 + row * 2 + 1] = p3;
        }
      }
    }
    return out;
  }

  /* Montador mínimo de 65816 para o programa de inicialização. */
  class Asm {
    constructor(origin) { this.bytes = []; this.origin = origin; }
    get pc() { return this.origin + this.bytes.length; }
    b(...v) { this.bytes.push(...v.map((x) => x & 0xff)); return this; }
    w(v) { return this.b(v & 0xff, (v >> 8) & 0xff); }
    sei() { return this.b(0x78); }
    clc() { return this.b(0x18); }
    xce() { return this.b(0xfb); }
    rep(v) { return this.b(0xc2, v); }
    sep(v) { return this.b(0xe2, v); }
    ldaImm8(v) { return this.b(0xa9, v); }
    ldxImm16(v) { return this.b(0xa2).w(v); }
    staAbs(a) { return this.b(0x8d).w(a); }
    stxAbs(a) { return this.b(0x8e).w(a); }
    braHere() { return this.b(0x80, 0xfe); }
  }

  /* Sequência de DMA: canal 0, modo `mode`, origem `src` no banco 0. */
  function dma(asm, mode, bReg, src, size) {
    asm.ldaImm8(mode).staAbs(0x4300);
    asm.ldaImm8(bReg).staAbs(0x4301);
    asm.ldxImm16(src).stxAbs(0x4302);
    asm.ldaImm8(0x00).staAbs(0x4304);
    asm.ldxImm16(size).stxAbs(0x4305);
    asm.ldaImm8(0x01).staAbs(0x420b);
  }

  function buildDemoRom() {
    const rom = new Uint8Array(0x8000); // 32 KB, LoROM em um único banco
    const pixels = drawImage();
    const tiles = toTiles(pixels);

    // Layout do banco: código em $8000, dados logo depois.
    const CODE_ORIGIN = 0x8000;
    const CODE_SIZE = 0x0100;
    const PALETTE_ADDR = CODE_ORIGIN + CODE_SIZE;          // 32 bytes
    const MAP_ADDR = PALETTE_ADDR + 0x40;                  // 2 KB de tilemap
    const TILES_ADDR = MAP_ADDR + 0x800;

    const asm = new Asm(CODE_ORIGIN);
    asm.sei().clc().xce();          // modo nativo
    asm.rep(0x30);                  // A/X/Y de 16 bits
    asm.sep(0x20);                  // A de 8 bits (X/Y seguem 16)
    asm.ldaImm8(0x8f).staAbs(0x2100);            // blank forçado

    asm.ldaImm8(0x00).staAbs(0x2121);            // CGADD = 0
    dma(asm, 0x00, 0x22, PALETTE_ADDR, 0x0040);  // paleta -> CGDATA

    asm.ldaImm8(0x80).staAbs(0x2115);            // VMAIN: +1 word, no byte alto
    asm.ldxImm16(0x0000).stxAbs(0x2116);         // VRAM $0000
    dma(asm, 0x01, 0x18, TILES_ADDR, tiles.length);

    asm.ldxImm16(0x4000).stxAbs(0x2116);         // tilemap em $4000 (words)
    dma(asm, 0x01, 0x18, MAP_ADDR, 0x0800);

    asm.ldaImm8(0x01).staAbs(0x2105);            // modo 1, tiles 8x8
    asm.ldaImm8(0x40).staAbs(0x2107);            // BG1SC: base $4000, 32x32
    asm.ldaImm8(0x00).staAbs(0x210b);            // BG1 char base $0000
    asm.ldaImm8(0x00).staAbs(0x210d).staAbs(0x210d); // BG1HOFS = 0
    asm.ldaImm8(0x00).staAbs(0x210e).staAbs(0x210e); // BG1VOFS = 0
    asm.ldaImm8(0x01).staAbs(0x212c);            // main screen: BG1
    asm.ldaImm8(0x0f).staAbs(0x2100);            // brilho máximo, sai do blank
    asm.braHere();

    if (asm.bytes.length > CODE_SIZE) throw new Error('Código da demo excedeu o espaço');
    rom.set(asm.bytes, CODE_ORIGIN - 0x8000);

    // Paleta (16 cores em BGR555, little-endian).
    for (let i = 0; i < 16; i++) {
      const c = PALETTE[i];
      rom[PALETTE_ADDR - 0x8000 + i * 2] = c & 0xff;
      rom[PALETTE_ADDR - 0x8000 + i * 2 + 1] = (c >> 8) & 0xff;
    }

    // Tilemap: 32x32 entradas, tiles em ordem, paleta 0, prioridade 0.
    for (let ty = 0; ty < 32; ty++) {
      for (let tx = 0; tx < 32; tx++) {
        const index = ty < TILES_Y ? ty * TILES_X + tx : 0;
        const off = MAP_ADDR - 0x8000 + (ty * 32 + tx) * 2;
        rom[off] = index & 0xff;
        rom[off + 1] = (index >> 8) & 0x03;
      }
    }

    rom.set(tiles, TILES_ADDR - 0x8000);

    // Cabeçalho interno em $7FB0 (LoROM).
    const h = 0x7fb0;
    const title = 'SUPERNOVA DEMO       ';
    for (let i = 0; i < 21; i++) rom[h + 0x10 + i] = title.charCodeAt(i);
    rom[h + 0x25] = 0x20;  // LoROM, SlowROM
    rom[h + 0x26] = 0x00;  // só ROM
    rom[h + 0x27] = 0x08;  // 2 Mbit
    rom[h + 0x28] = 0x00;  // sem SRAM
    rom[h + 0x29] = 0x01;  // NTSC
    rom[h + 0x2c] = 0x00; rom[h + 0x2d] = 0x00;
    rom[h + 0x2e] = 0xff; rom[h + 0x2f] = 0xff;
    // Vetores nativos e de emulação apontando para o início do código.
    rom[h + 0x3e] = 0x00; rom[h + 0x3f] = 0x80; // NMI nativo
    rom[h + 0x4c] = 0x00; rom[h + 0x4d] = 0x80; // RESET
    rom[h + 0x4e] = 0x00; rom[h + 0x4f] = 0x80; // IRQ emulado

    return rom;
  }

  SNES.buildDemoRom = buildDemoRom;
  SNES.DEMO_PALETTE = PALETTE;
  if (typeof module !== 'undefined' && module.exports) module.exports = { buildDemoRom };
})(typeof window !== 'undefined' ? window : globalThis);
