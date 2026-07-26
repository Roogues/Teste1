/* =========================================================================
   ppu.js — S-PPU1/S-PPU2
   Modos de fundo 0 a 7, sprites com limite de 32/linha, janelas, mosaico,
   color math (soma/subtração, meia intensidade), Mode 7 com matriz afim
   e cor direta. Renderização por scanline em RGBA de 8 bits por canal.
   ========================================================================= */
(function (global) {
  'use strict';
  const SNES = (global.SNES = global.SNES || {});

  const WIDTH = 256;
  const MAX_HEIGHT = 239;

  // Camadas: 0-3 = BG1-BG4, 4 = OBJ, 5 = backdrop.
  const L_BG1 = 0, L_BG2 = 1, L_BG3 = 2, L_BG4 = 3, L_OBJ = 4, L_BACK = 5;

  /* Ordem de prioridade por modo, do topo para o fundo.
     [camada, prioridade] — para OBJ a prioridade vai de 0 a 3. */
  const PRIORITY = {
    0: [[L_OBJ,3],[L_BG1,1],[L_BG2,1],[L_OBJ,2],[L_BG1,0],[L_BG2,0],
        [L_OBJ,1],[L_BG3,1],[L_BG4,1],[L_OBJ,0],[L_BG3,0],[L_BG4,0]],
    1: [[L_OBJ,3],[L_BG1,1],[L_BG2,1],[L_OBJ,2],[L_BG1,0],[L_BG2,0],
        [L_OBJ,1],[L_BG3,1],[L_OBJ,0],[L_BG3,0]],
    // Mode 1 com BG3 em prioridade alta (bit 3 de $2105).
    '1h': [[L_BG3,1],[L_OBJ,3],[L_BG1,1],[L_BG2,1],[L_OBJ,2],[L_BG1,0],
           [L_BG2,0],[L_OBJ,1],[L_OBJ,0],[L_BG3,0]],
    2: [[L_OBJ,3],[L_BG1,1],[L_OBJ,2],[L_BG2,1],[L_OBJ,1],[L_BG1,0],[L_OBJ,0],[L_BG2,0]],
    3: [[L_OBJ,3],[L_BG1,1],[L_OBJ,2],[L_BG2,1],[L_OBJ,1],[L_BG1,0],[L_OBJ,0],[L_BG2,0]],
    4: [[L_OBJ,3],[L_BG1,1],[L_OBJ,2],[L_BG2,1],[L_OBJ,1],[L_BG1,0],[L_OBJ,0],[L_BG2,0]],
    5: [[L_OBJ,3],[L_BG1,1],[L_OBJ,2],[L_BG2,1],[L_OBJ,1],[L_BG1,0],[L_OBJ,0],[L_BG2,0]],
    6: [[L_OBJ,3],[L_BG1,1],[L_OBJ,2],[L_OBJ,1],[L_BG1,0],[L_OBJ,0]],
    7: [[L_OBJ,3],[L_OBJ,2],[L_OBJ,1],[L_BG1,0],[L_OBJ,0]],
    // Mode 7 com EXTBG: BG2 usa o bit 7 do pixel como prioridade.
    '7e': [[L_OBJ,3],[L_OBJ,2],[L_BG2,1],[L_OBJ,1],[L_BG1,0],[L_OBJ,0],[L_BG2,0]],
  };

  // Profundidade de bits (bpp) de cada BG por modo.
  const BPP = {
    0: [2, 2, 2, 2],
    1: [4, 4, 2, 0],
    2: [4, 4, 0, 0],
    3: [8, 4, 0, 0],
    4: [8, 2, 0, 0],
    5: [4, 2, 0, 0],
    6: [4, 0, 0, 0],
    7: [8, 8, 0, 0],
  };

  const OBJ_SIZES = [
    [[8, 8], [16, 16]], [[8, 8], [32, 32]], [[8, 8], [64, 64]],
    [[16, 16], [32, 32]], [[16, 16], [64, 64]], [[32, 32], [64, 64]],
    [[16, 32], [32, 64]], [[16, 32], [32, 32]],
  ];

  class PPU {
    constructor() {
      this.vram = new Uint16Array(0x8000);
      this.cgram = new Uint16Array(256);
      this.oam = new Uint8Array(544);

      this.width = WIDTH;
      this.height = 224;
      this.frame = new Uint8Array(WIDTH * MAX_HEIGHT * 4);
      this.frameCount = 0;

      // Buffers de composição reutilizados a cada scanline.
      this.bgColor = [new Uint16Array(WIDTH), new Uint16Array(WIDTH), new Uint16Array(WIDTH), new Uint16Array(WIDTH)];
      this.bgPrio = [new Uint8Array(WIDTH), new Uint8Array(WIDTH), new Uint8Array(WIDTH), new Uint8Array(WIDTH)];
      this.objColor = new Uint16Array(WIDTH);
      this.objPrio = new Uint8Array(WIDTH);
      this.winMain = [new Uint8Array(WIDTH), new Uint8Array(WIDTH), new Uint8Array(WIDTH),
                      new Uint8Array(WIDTH), new Uint8Array(WIDTH), new Uint8Array(WIDTH)];
      this.mathWindow = new Uint8Array(WIDTH);

      this.reset();
    }

    reset() {
      this.forcedBlank = true;
      this.brightness = 0;
      this.bgMode = 0;
      this.bg3Priority = false;
      this.mosaicSize = 1;
      this.mosaicEnabled = [false, false, false, false];
      this.mosaicStart = 0;

      this.bgTileSize = [false, false, false, false]; // true = 16x16
      this.bgMapBase = [0, 0, 0, 0];
      this.bgMapSize = [0, 0, 0, 0];
      this.bgCharBase = [0, 0, 0, 0];
      this.bgHOfs = [0, 0, 0, 0];
      this.bgVOfs = [0, 0, 0, 0];
      this.ofsLatch = 0;
      this.ofsPrev = 0;

      this.vramInc = 1;
      this.vramIncOnHigh = true;
      this.vramMapping = 0;
      this.vramAddr = 0;
      this.vramLatch = 0;

      this.cgramAddr = 0;
      this.cgramLatch = -1;

      this.oamAddr = 0;
      this.oamBaseAddr = 0;
      this.oamPriorityRotation = false;
      this.oamLatch = 0;
      this.objSize = 0;
      this.objNameBase = 0;
      this.objNameSelect = 0;

      this.m7a = 0; this.m7b = 0; this.m7c = 0; this.m7d = 0;
      this.m7x = 0; this.m7y = 0; this.m7hofs = 0; this.m7vofs = 0;
      this.m7Latch = 0;
      this.m7Repeat = 0; this.m7FlipX = false; this.m7FlipY = false;
      this.m7ExtBg = false;

      this.mainScreen = 0; this.subScreen = 0;
      this.mainWindowMask = 0; this.subWindowMask = 0;
      this.windowSel = [0, 0, 0, 0, 0, 0]; // por camada: bits de habilitação/inversão
      this.win1Left = 0; this.win1Right = 0;
      this.win2Left = 0; this.win2Right = 0;
      this.windowLogic = [0, 0, 0, 0, 0, 0];

      this.cgwsel = 0;
      this.cgadsub = 0;
      this.fixedColor = 0;

      this.overscan = false;
      this.pseudoHires = false;
      this.interlace = false;
      this.objInterlace = false;

      this.hLatch = 0; this.vLatch = 0; this.latched = false;
      this.hFlip = false; this.vFlip = false;
      this.rangeOver = false; this.timeOver = false;
      this.openBus = 0;

      this.height = 224;
      this.frame.fill(0);
    }

    /* ------------------------------------------------------- escrita de regs */
    writeReg(addr, val) {
      val &= 0xff;
      switch (addr & 0xff) {
        case 0x00: // INIDISP
          this.forcedBlank = (val & 0x80) !== 0;
          this.brightness = val & 0x0f;
          break;
        case 0x01: // OBSEL
          this.objSize = (val >> 5) & 0x07;
          this.objNameSelect = (val >> 3) & 0x03;
          this.objNameBase = (val & 0x07) << 13;
          break;
        /* O endereço de OAM é contado internamente em bytes (0-3FF): $2102/$2103
           recebem endereços de palavra, por isso o deslocamento de 1 bit. */
        case 0x02: this.oamBaseAddr = (this.oamBaseAddr & 0x100) | val; this.oamAddr = this.oamBaseAddr << 1; break;
        case 0x03:
          this.oamBaseAddr = ((val & 0x01) << 8) | (this.oamBaseAddr & 0xff);
          this.oamPriorityRotation = (val & 0x80) !== 0;
          this.oamAddr = this.oamBaseAddr << 1;
          break;
        case 0x04: { // OAMDATA
          const even = (this.oamAddr & 1) === 0;
          let addr = this.oamAddr & 0x3ff;
          this.oamAddr = (this.oamAddr + 1) & 0x3ff;
          if (addr & 0x200) {
            // Tabela alta (32 bytes): cada byte é escrito na hora.
            this.oam[0x200 + (addr & 0x1f)] = val;
          } else if (even) {
            this.oamLatch = val;
          } else {
            this.oam[addr & ~1] = this.oamLatch;
            this.oam[(addr & ~1) + 1] = val;
          }
          break;
        }
        case 0x05: // BGMODE
          this.bgMode = val & 0x07;
          this.bg3Priority = (val & 0x08) !== 0;
          for (let i = 0; i < 4; i++) this.bgTileSize[i] = (val & (0x10 << i)) !== 0;
          break;
        case 0x06: // MOSAIC
          this.mosaicSize = ((val >> 4) & 0x0f) + 1;
          for (let i = 0; i < 4; i++) this.mosaicEnabled[i] = (val & (1 << i)) !== 0;
          break;
        case 0x07: case 0x08: case 0x09: case 0x0a: { // BGnSC
          const bg = (addr & 0xff) - 0x07;
          this.bgMapBase[bg] = (val & 0xfc) << 8;
          this.bgMapSize[bg] = val & 0x03;
          break;
        }
        case 0x0b: // BG12NBA
          this.bgCharBase[0] = (val & 0x0f) << 12;
          this.bgCharBase[1] = ((val >> 4) & 0x0f) << 12;
          break;
        case 0x0c: // BG34NBA
          this.bgCharBase[2] = (val & 0x0f) << 12;
          this.bgCharBase[3] = ((val >> 4) & 0x0f) << 12;
          break;
        case 0x0d: // BG1HOFS / M7HOFS
          this.m7hofs = ((val << 8) | this.m7Latch) & 0x1fff;
          this.m7Latch = val;
          this.bgHOfs[0] = (val << 8) | (this.ofsPrev & ~7) | (this.ofsLatch & 7);
          this.ofsPrev = val; this.ofsLatch = val;
          break;
        case 0x0e: // BG1VOFS / M7VOFS
          this.m7vofs = ((val << 8) | this.m7Latch) & 0x1fff;
          this.m7Latch = val;
          this.bgVOfs[0] = (val << 8) | this.ofsPrev;
          this.ofsPrev = val;
          break;
        case 0x0f: this.bgHOfs[1] = (val << 8) | (this.ofsPrev & ~7) | (this.ofsLatch & 7); this.ofsPrev = val; this.ofsLatch = val; break;
        case 0x10: this.bgVOfs[1] = (val << 8) | this.ofsPrev; this.ofsPrev = val; break;
        case 0x11: this.bgHOfs[2] = (val << 8) | (this.ofsPrev & ~7) | (this.ofsLatch & 7); this.ofsPrev = val; this.ofsLatch = val; break;
        case 0x12: this.bgVOfs[2] = (val << 8) | this.ofsPrev; this.ofsPrev = val; break;
        case 0x13: this.bgHOfs[3] = (val << 8) | (this.ofsPrev & ~7) | (this.ofsLatch & 7); this.ofsPrev = val; this.ofsLatch = val; break;
        case 0x14: this.bgVOfs[3] = (val << 8) | this.ofsPrev; this.ofsPrev = val; break;

        case 0x15: // VMAIN
          this.vramInc = [1, 32, 128, 128][val & 0x03];
          this.vramMapping = (val >> 2) & 0x03;
          this.vramIncOnHigh = (val & 0x80) !== 0;
          break;
        case 0x16: this.vramAddr = (this.vramAddr & 0xff00) | val; this.vramLatch = this.vram[this.mapVram()]; break;
        case 0x17: this.vramAddr = ((val << 8) | (this.vramAddr & 0xff)) & 0xffff; this.vramLatch = this.vram[this.mapVram()]; break;
        case 0x18: { // VMDATAL
          const a = this.mapVram();
          this.vram[a] = (this.vram[a] & 0xff00) | val;
          if (!this.vramIncOnHigh) this.vramAddr = (this.vramAddr + this.vramInc) & 0xffff;
          break;
        }
        case 0x19: { // VMDATAH
          const a = this.mapVram();
          this.vram[a] = (this.vram[a] & 0x00ff) | (val << 8);
          if (this.vramIncOnHigh) this.vramAddr = (this.vramAddr + this.vramInc) & 0xffff;
          break;
        }

        case 0x1a: // M7SEL
          this.m7Repeat = (val >> 6) & 0x03;
          this.m7FlipY = (val & 0x02) !== 0;
          this.m7FlipX = (val & 0x01) !== 0;
          break;
        case 0x1b: this.m7a = ((val << 8) | this.m7Latch) & 0xffff; this.m7Latch = val; break;
        case 0x1c: this.m7b = ((val << 8) | this.m7Latch) & 0xffff; this.m7Latch = val; break;
        case 0x1d: this.m7c = ((val << 8) | this.m7Latch) & 0xffff; this.m7Latch = val; break;
        case 0x1e: this.m7d = ((val << 8) | this.m7Latch) & 0xffff; this.m7Latch = val; break;
        case 0x1f: this.m7x = ((val << 8) | this.m7Latch) & 0x1fff; this.m7Latch = val; break;
        case 0x20: this.m7y = ((val << 8) | this.m7Latch) & 0x1fff; this.m7Latch = val; break;

        case 0x21: this.cgramAddr = val; this.cgramLatch = -1; break;
        case 0x22: // CGDATA
          if (this.cgramLatch < 0) { this.cgramLatch = val; }
          else {
            this.cgram[this.cgramAddr] = ((val << 8) | this.cgramLatch) & 0x7fff;
            this.cgramAddr = (this.cgramAddr + 1) & 0xff;
            this.cgramLatch = -1;
          }
          break;

        case 0x23: this.windowSel[0] = val & 0x0f; this.windowSel[1] = (val >> 4) & 0x0f; break; // W12SEL
        case 0x24: this.windowSel[2] = val & 0x0f; this.windowSel[3] = (val >> 4) & 0x0f; break; // W34SEL
        case 0x25: this.windowSel[4] = val & 0x0f; this.windowSel[5] = (val >> 4) & 0x0f; break; // WOBJSEL (OBJ, color)
        case 0x26: this.win1Left = val; break;
        case 0x27: this.win1Right = val; break;
        case 0x28: this.win2Left = val; break;
        case 0x29: this.win2Right = val; break;
        case 0x2a: for (let i = 0; i < 4; i++) this.windowLogic[i] = (val >> (i * 2)) & 0x03; break; // WBGLOG
        case 0x2b: this.windowLogic[4] = val & 0x03; this.windowLogic[5] = (val >> 2) & 0x03; break; // WOBJLOG
        case 0x2c: this.mainScreen = val & 0x1f; break;
        case 0x2d: this.subScreen = val & 0x1f; break;
        case 0x2e: this.mainWindowMask = val & 0x1f; break;
        case 0x2f: this.subWindowMask = val & 0x1f; break;
        case 0x30: this.cgwsel = val; break;
        case 0x31: this.cgadsub = val; break;
        case 0x32: { // COLDATA
          const intensity = val & 0x1f;
          let c = this.fixedColor;
          if (val & 0x20) c = (c & ~0x001f) | intensity;
          if (val & 0x40) c = (c & ~0x03e0) | (intensity << 5);
          if (val & 0x80) c = (c & ~0x7c00) | (intensity << 10);
          this.fixedColor = c;
          break;
        }
        case 0x33: // SETINI
          this.interlace = (val & 0x01) !== 0;
          this.objInterlace = (val & 0x02) !== 0;
          this.overscan = (val & 0x04) !== 0;
          this.pseudoHires = (val & 0x08) !== 0;
          this.m7ExtBg = (val & 0x40) !== 0;
          this.height = this.overscan ? 239 : 224;
          break;
        default: break;
      }
    }

    readReg(addr) {
      switch (addr & 0xff) {
        case 0x34: return (this.m7a * (this.m7b >> 8)) & 0xff;         // MPYL
        case 0x35: return ((this.m7a * (this.m7b >> 8)) >> 8) & 0xff;  // MPYM
        case 0x36: return ((this.m7a * (this.m7b >> 8)) >> 16) & 0xff; // MPYH
        case 0x37: return this.openBus;                                // SLHV (latch feito no bus)
        case 0x38: { // OAMDATAREAD
          const a = this.oamAddr & 0x3ff;
          this.oamAddr = (this.oamAddr + 1) & 0x3ff;
          return (a & 0x200) ? this.oam[0x200 + (a & 0x1f)] : this.oam[a];
        }
        case 0x39: { // VMDATALREAD
          const v = this.vramLatch & 0xff;
          if (!this.vramIncOnHigh) {
            this.vramAddr = (this.vramAddr + this.vramInc) & 0xffff;
            this.vramLatch = this.vram[this.mapVram()];
          }
          return v;
        }
        case 0x3a: { // VMDATAHREAD
          const v = (this.vramLatch >> 8) & 0xff;
          if (this.vramIncOnHigh) {
            this.vramAddr = (this.vramAddr + this.vramInc) & 0xffff;
            this.vramLatch = this.vram[this.mapVram()];
          }
          return v;
        }
        case 0x3b: { // CGDATAREAD
          const c = this.cgram[this.cgramAddr];
          let v;
          if (this.cgramLatch < 0) { v = c & 0xff; this.cgramLatch = 1; }
          else { v = (c >> 8) & 0x7f; this.cgramAddr = (this.cgramAddr + 1) & 0xff; this.cgramLatch = -1; }
          return v;
        }
        case 0x3c: { // OPHCT
          const v = this.hFlip ? (this.hLatch >> 8) & 1 : this.hLatch & 0xff;
          this.hFlip = !this.hFlip;
          return v;
        }
        case 0x3d: { // OPVCT
          const v = this.vFlip ? (this.vLatch >> 8) & 1 : this.vLatch & 0xff;
          this.vFlip = !this.vFlip;
          return v;
        }
        case 0x3e: return 0x01 | (this.rangeOver ? 0x40 : 0) | (this.timeOver ? 0x80 : 0); // STAT77
        case 0x3f: { // STAT78
          const v = 0x03 | (this.latched ? 0x40 : 0);
          this.hFlip = false; this.vFlip = false;
          return v;
        }
        default: return this.openBus;
      }
    }

    mapVram() {
      const a = this.vramAddr;
      switch (this.vramMapping) {
        case 0: return a & 0x7fff;
        case 1: return ((a & 0xff00) | ((a & 0x00e0) >> 5) | ((a & 0x001f) << 3)) & 0x7fff;
        case 2: return ((a & 0xfe00) | ((a & 0x01c0) >> 6) | ((a & 0x003f) << 3)) & 0x7fff;
        default: return ((a & 0xfc00) | ((a & 0x0380) >> 7) | ((a & 0x007f) << 3)) & 0x7fff;
      }
    }

    latchCounters(h, v) {
      this.hLatch = h; this.vLatch = v; this.latched = true;
    }

    /* ------------------------------------------------------------- fundos */

    /* Devolve o endereço (em words) da entrada do tilemap para o pixel (x,y). */
    tilemapAddress(bg, x, y) {
      const size = this.bgMapSize[bg];
      const tileShift = this.bgTileSize[bg] ? 4 : 3;
      let tx = (x >> tileShift) & 0x3f;
      let ty = (y >> tileShift) & 0x3f;
      let base = this.bgMapBase[bg];
      const wide = (size & 1) !== 0;
      const tall = (size & 2) !== 0;
      if (wide && (tx & 0x20)) base += 0x400;
      if (tall && (ty & 0x20)) base += wide ? 0x800 : 0x400;
      return (base + ((ty & 0x1f) << 5) + (tx & 0x1f)) & 0x7fff;
    }

    /* Lê 1 pixel (índice de cor na paleta do tile) de um caractere na VRAM. */
    tilePixel(charBase, tile, bpp, px, py) {
      const wordsPerTile = bpp * 4; // 8 linhas × bpp/2 words
      const addr = (charBase + tile * wordsPerTile + py) & 0x7fff;
      let color = 0;
      const p0 = this.vram[addr];
      color |= ((p0 >> (7 - px)) & 1);
      color |= ((p0 >> (15 - px)) & 1) << 1;
      if (bpp >= 4) {
        const p1 = this.vram[(addr + 8) & 0x7fff];
        color |= ((p1 >> (7 - px)) & 1) << 2;
        color |= ((p1 >> (15 - px)) & 1) << 3;
      }
      if (bpp === 8) {
        const p2 = this.vram[(addr + 16) & 0x7fff];
        const p3 = this.vram[(addr + 24) & 0x7fff];
        color |= ((p2 >> (7 - px)) & 1) << 4;
        color |= ((p2 >> (15 - px)) & 1) << 5;
        color |= ((p3 >> (7 - px)) & 1) << 6;
        color |= ((p3 >> (15 - px)) & 1) << 7;
      }
      return color;
    }

    renderBG(bg, line) {
      const bpp = BPP[this.bgMode][bg];
      const colorOut = this.bgColor[bg];
      const prioOut = this.bgPrio[bg];
      colorOut.fill(0);
      if (!bpp) return;

      const mosaic = this.mosaicEnabled[bg] && this.mosaicSize > 1 ? this.mosaicSize : 1;
      const yLine = mosaic > 1 ? line - (line % mosaic) : line;

      const big = this.bgTileSize[bg];
      const charBase = this.bgCharBase[bg];
      const hofs = this.bgHOfs[bg];
      const vofs = this.bgVOfs[bg];
      // Mode 0 dá 32 cores de paleta para cada BG.
      const paletteOffset = this.bgMode === 0 ? bg * 32 : 0;
      const paletteSize = 1 << bpp;
      const offsetPerTile = (this.bgMode === 2 || this.bgMode === 4 || this.bgMode === 6) && bg < 2;

      let lastTileAddr = -1, tile = 0, palBase = 0, prio = 0, flipX = false, flipY = false;

      for (let sx = 0; sx < WIDTH; sx++) {
        const xScreen = mosaic > 1 ? sx - (sx % mosaic) : sx;

        let hOffset = hofs, vOffset = vofs;
        if (offsetPerTile && xScreen >= 8) {
          // Modos 2/4/6: BG3 fornece deslocamentos por coluna de tiles.
          const colX = ((xScreen - 8) >> 3) << 3;
          const oAddr = this.tilemapAddress(2, colX + (this.bgHOfs[2] & ~7), this.bgVOfs[2]);
          const hEntry = this.vram[oAddr];
          if (this.bgMode === 4) {
            if (hEntry & 0x8000) vOffset = (vofs & 7) | (hEntry & 0x1ff8);
            else if (hEntry & 0x2000) hOffset = (hofs & 7) | (hEntry & 0x1ff8);
          } else {
            const vEntry = this.vram[(oAddr + 32) & 0x7fff];
            if (hEntry & (0x2000 << bg)) hOffset = (hofs & 7) | (hEntry & 0x1ff8);
            if (vEntry & (0x2000 << bg)) vOffset = (vofs & 7) | (vEntry & 0x1ff8);
          }
        }

        const x = (xScreen + hOffset) & 0x3ff;
        const y = (yLine + vOffset) & 0x3ff;
        const mapAddr = this.tilemapAddress(bg, x, y);

        if (mapAddr !== lastTileAddr) {
          lastTileAddr = mapAddr;
          const entry = this.vram[mapAddr];
          tile = entry & 0x3ff;
          palBase = ((entry >> 10) & 0x07) * paletteSize + paletteOffset;
          prio = (entry >> 13) & 1;
          flipX = (entry & 0x4000) !== 0;
          flipY = (entry & 0x8000) !== 0;
        }

        let px = x & 7, py = y & 7;
        let t = tile;
        if (big) {
          // Tiles 16x16 ocupam 2x2 caracteres consecutivos (linha seguinte em +16).
          let sub = 0;
          const rightHalf = ((x & 8) !== 0) !== flipX;
          const bottomHalf = ((y & 8) !== 0) !== flipY;
          if (rightHalf) sub += 1;
          if (bottomHalf) sub += 16;
          t = (tile + sub) & 0x3ff;
        }
        if (flipX) px = 7 - px;
        if (flipY) py = 7 - py;

        const c = this.tilePixel(charBase, t, bpp, px, py);
        if (c !== 0) {
          colorOut[sx] = palBase + c;
          prioOut[sx] = prio;
        }
      }
    }

    /* Mode 7: transformação afim em ponto fixo 1/256. */
    renderMode7(line) {
      const colorOut = this.bgColor[0];
      const prioOut = this.bgPrio[0];
      const extColor = this.bgColor[1];
      const extPrio = this.bgPrio[1];
      colorOut.fill(0);
      if (this.m7ExtBg) extColor.fill(0);

      const sign13 = (v) => (v & 0x1000) ? v - 0x2000 : v;
      const sign16 = (v) => (v << 16) >> 16;

      const a = sign16(this.m7a), b = sign16(this.m7b);
      const c = sign16(this.m7c), d = sign16(this.m7d);
      const cx = sign13(this.m7x), cy = sign13(this.m7y);
      const hofs = sign13(this.m7hofs), vofs = sign13(this.m7vofs);

      const mosaic = this.mosaicEnabled[0] && this.mosaicSize > 1 ? this.mosaicSize : 1;
      let y = mosaic > 1 ? line - (line % mosaic) : line;
      if (this.m7FlipY) y = 255 - y;

      // Diferenças de origem são truncadas em 13 bits com sinal, como no hardware.
      const dx0 = ((hofs - cx) << 19) >> 19;
      const dy0 = ((vofs - cy) << 19) >> 19;
      // Termos que não dependem de x.
      const baseX = a * dx0 + b * (dy0 + y) + (cx << 8);
      const baseY = c * dx0 + d * (dy0 + y) + (cy << 8);

      for (let sx = 0; sx < WIDTH; sx++) {
        let screenX = mosaic > 1 ? sx - (sx % mosaic) : sx;
        if (this.m7FlipX) screenX = 255 - screenX;

        let vx = (baseX + a * screenX) >> 8;
        let vy = (baseY + c * screenX) >> 8;

        let outside = false;
        if (vx < 0 || vx > 1023 || vy < 0 || vy > 1023) {
          switch (this.m7Repeat) {
            case 0: case 1: vx &= 1023; vy &= 1023; break;   // repete o campo
            case 2: outside = true; break;                    // transparente
            case 3: vx &= 7; vy &= 7; break;                  // usa o tile 0
          }
        }
        if (outside) continue;

        const tileNum = this.vram[((vy >> 3) * 128 + (vx >> 3)) & 0x7fff] & 0xff;
        const pixel = (this.vram[(tileNum * 64 + (vy & 7) * 8 + (vx & 7)) & 0x7fff] >> 8) & 0xff;

        if (this.m7ExtBg) {
          // EXTBG divide o pixel: bit 7 é prioridade, bits 0-6 são a cor.
          const col = pixel & 0x7f;
          if (col !== 0) {
            extColor[sx] = col;
            extPrio[sx] = (pixel >> 7) & 1;
          }
          if ((pixel & 0x7f) !== 0) { colorOut[sx] = col; prioOut[sx] = 0; }
        } else if (pixel !== 0) {
          colorOut[sx] = pixel;
          prioOut[sx] = 0;
        }
      }
    }

    /* ------------------------------------------------------------ sprites */
    renderObjects(line) {
      this.objColor.fill(0);
      this.rangeOver = false;
      this.timeOver = false;

      const [smallSize, largeSize] = OBJ_SIZES[this.objSize];
      let tilesUsed = 0;
      let spritesOnLine = 0;

      // Sprites de índice maior têm prioridade menor: percorre de trás para frente.
      for (let i = 127; i >= 0; i--) {
        const base = i * 4;
        const high = this.oam[0x200 + (i >> 2)];
        const shift = (i & 3) * 2;
        const xHigh = (high >> shift) & 1;
        const large = ((high >> shift) & 2) !== 0;

        const [w, h] = large ? largeSize : smallSize;
        let x = this.oam[base] | (xHigh << 8);
        if (x >= 256) x -= 512;
        const yRaw = this.oam[base + 1];
        const attr = this.oam[base + 3];

        let dy = (line - yRaw) & 0xff;
        if (dy >= h) continue;
        if (x + w <= 0 || x >= WIDTH) continue;

        if (++spritesOnLine > 32) { this.rangeOver = true; break; }

        const tile = this.oam[base + 2];
        // A segunda página de caracteres fica em base + (N+1)*1000h words.
        const nameTable = (attr & 0x01)
          ? (this.objNameBase + ((this.objNameSelect + 1) << 12)) & 0x7fff
          : this.objNameBase;
        const palette = 128 + ((attr >> 1) & 0x07) * 16;
        const prio = (attr >> 4) & 0x03;
        const flipX = (attr & 0x40) !== 0;
        const flipY = (attr & 0x80) !== 0;

        if (flipY) dy = h - 1 - dy;
        const rowTile = (dy >> 3) & 0x0f;
        const py = dy & 7;
        const cols = w >> 3;
        // O número de tile percorre a grade 16x16 da página, com wrap em cada eixo.
        const tileX = tile & 0x0f;
        const tileY = (tile >> 4) & 0x0f;

        for (let col = 0; col < cols; col++) {
          if (++tilesUsed > 34) { this.timeOver = true; break; }
          const screenX = x + (flipX ? cols - 1 - col : col) * 8;
          if (screenX <= -8 || screenX >= WIDTH) continue;

          const finalTile = ((((tileY + rowTile) & 0x0f) << 4) | ((tileX + col) & 0x0f)) & 0xff;
          const addr = (nameTable + finalTile * 16 + py) & 0x7fff;
          const p0 = this.vram[addr];
          const p1 = this.vram[(addr + 8) & 0x7fff];

          for (let px = 0; px < 8; px++) {
            const sx = screenX + px;
            if (sx < 0 || sx >= WIDTH) continue;
            if (this.objColor[sx] !== 0) continue; // sprite de índice menor já ocupou
            const sourceX = flipX ? 7 - px : px;
            const c = ((p0 >> (7 - sourceX)) & 1) |
                      (((p0 >> (15 - sourceX)) & 1) << 1) |
                      (((p1 >> (7 - sourceX)) & 1) << 2) |
                      (((p1 >> (15 - sourceX)) & 1) << 3);
            if (c === 0) continue;
            this.objColor[sx] = palette + c;
            this.objPrio[sx] = prio;
          }
        }
        if (this.timeOver) break;
      }
    }

    /* ------------------------------------------------------------- janelas */
    computeWindows() {
      const w1Enabled = this.win1Left <= this.win1Right;
      const w2Enabled = this.win2Left <= this.win2Right;

      for (let layer = 0; layer < 6; layer++) {
        const sel = this.windowSel[layer];
        const use1 = (sel & 0x02) !== 0;
        const inv1 = (sel & 0x01) !== 0;
        const use2 = (sel & 0x08) !== 0;
        const inv2 = (sel & 0x04) !== 0;
        const logic = this.windowLogic[layer];
        const out = layer === 5 ? this.mathWindow : this.winMain[layer];

        if (!use1 && !use2) { out.fill(0); continue; }

        for (let x = 0; x < WIDTH; x++) {
          // Janela com esquerda > direita é vazia; invertida, cobre a tela toda.
          let in1 = w1Enabled && x >= this.win1Left && x <= this.win1Right;
          let in2 = w2Enabled && x >= this.win2Left && x <= this.win2Right;
          if (inv1) in1 = !in1;
          if (inv2) in2 = !in2;

          let result;
          if (use1 && use2) {
            switch (logic) {
              case 0: result = in1 || in2; break;   // OR
              case 1: result = in1 && in2; break;   // AND
              case 2: result = in1 !== in2; break;  // XOR
              default: result = in1 === in2; break; // XNOR
            }
          } else {
            result = use1 ? in1 : in2;
          }
          out[x] = result ? 1 : 0;
        }
      }
    }

    /* --------------------------------------------------------- composição */
    colorAt(layer, x) {
      if (layer === L_OBJ) return this.cgram[this.objColor[x]];
      return this.cgram[this.bgColor[layer][x]];
    }

    renderScanline(line) {
      if (line >= this.height) return;
      const out = this.frame;
      const rowBase = line * WIDTH * 4;

      if (this.forcedBlank) {
        out.fill(0, rowBase, rowBase + WIDTH * 4);
        for (let x = 0; x < WIDTH; x++) out[rowBase + x * 4 + 3] = 255;
        return;
      }

      const mode = this.bgMode;
      // Só vale desenhar camadas que aparecem na tela principal ou na sub.
      const visible = this.mainScreen | this.subScreen;

      if (mode === 7) {
        this.renderMode7(line);
        this.bgColor[2].fill(0);
        this.bgColor[3].fill(0);
      } else {
        for (let bg = 0; bg < 4; bg++) {
          if (BPP[mode][bg] && (visible & (1 << bg))) this.renderBG(bg, line);
          else this.bgColor[bg].fill(0);
        }
      }
      if (visible & 0x10) this.renderObjects(line);
      else this.objColor.fill(0);
      this.computeWindows();

      const order = mode === 1 && this.bg3Priority ? PRIORITY['1h']
                  : mode === 7 && this.m7ExtBg ? PRIORITY['7e']
                  : PRIORITY[mode];

      const mathEnabled = this.cgadsub & 0x3f;
      const subtract = (this.cgadsub & 0x80) !== 0;
      const half = (this.cgadsub & 0x40) !== 0;
      const addSubscreen = (this.cgwsel & 0x02) !== 0;
      const directColor = (this.cgwsel & 0x01) !== 0 && (mode === 3 || mode === 4 || mode === 7);
      const mathRegion = (this.cgwsel >> 4) & 0x03;
      const clipRegion = (this.cgwsel >> 6) & 0x03;
      const backdrop = this.cgram[0];

      for (let x = 0; x < WIDTH; x++) {
        // -------- main screen
        let mainColor = backdrop, mainLayer = L_BACK;
        let subColor = this.fixedColor;
        let foundMain = false, foundSub = false;

        for (let i = 0; i < order.length; i++) {
          const layer = order[i][0], prio = order[i][1];
          const isObj = layer === L_OBJ;
          const idx = isObj ? this.objColor[x] : this.bgColor[layer][x];
          if (idx === 0) continue;
          const p = isObj ? this.objPrio[x] : this.bgPrio[layer][x];
          if (p !== prio) continue;

          const bit = 1 << layer;
          const windowed = this.winMain[layer][x] === 1;

          if (!foundMain && (this.mainScreen & bit) && !(windowed && (this.mainWindowMask & bit))) {
            mainColor = this.resolveColor(layer, idx, directColor);
            mainLayer = layer;
            foundMain = true;
          }
          if (!foundSub && (this.subScreen & bit) && !(windowed && (this.subWindowMask & bit))) {
            subColor = this.resolveColor(layer, idx, directColor);
            foundSub = true;
          }
          if (foundMain && foundSub) break;
        }

        // -------- janelas de recorte e de color math
        const inMathWindow = this.mathWindow[x] === 1;
        let mathAllowed;
        switch (mathRegion) {
          case 0: mathAllowed = true; break;
          case 1: mathAllowed = inMathWindow; break;
          case 2: mathAllowed = !inMathWindow; break;
          default: mathAllowed = false; break;
        }
        let clipToBlack;
        switch (clipRegion) {
          case 0: clipToBlack = false; break;
          case 1: clipToBlack = inMathWindow; break;
          case 2: clipToBlack = !inMathWindow; break;
          default: clipToBlack = true; break;
        }
        if (clipToBlack) mainColor = 0;

        let r = mainColor & 0x1f;
        let g = (mainColor >> 5) & 0x1f;
        let b = (mainColor >> 10) & 0x1f;

        const layerMathBit = mainLayer === L_BACK ? 0x20 : (1 << mainLayer);
        if (mathAllowed && (mathEnabled & layerMathBit)) {
          const source = addSubscreen && foundSub ? subColor
                       : addSubscreen && !foundSub ? this.fixedColor
                       : this.fixedColor;
          const sr = source & 0x1f, sg = (source >> 5) & 0x1f, sb = (source >> 10) & 0x1f;
          // A metade só se aplica quando a sub screen não é o backdrop fixo.
          const useHalf = half && !clipToBlack && (!addSubscreen || foundSub);
          if (subtract) {
            r = Math.max(0, r - sr); g = Math.max(0, g - sg); b = Math.max(0, b - sb);
          } else {
            r = Math.min(31, r + sr); g = Math.min(31, g + sg); b = Math.min(31, b + sb);
          }
          if (useHalf) { r >>= 1; g >>= 1; b >>= 1; }
        }

        // -------- brilho global ($2100) e expansão para 8 bits
        const bright = this.brightness;
        if (bright !== 15) {
          r = (r * (bright + 1)) >> 4;
          g = (g * (bright + 1)) >> 4;
          b = (b * (bright + 1)) >> 4;
        }

        const o = rowBase + x * 4;
        out[o] = (r << 3) | (r >> 2);
        out[o + 1] = (g << 3) | (g >> 2);
        out[o + 2] = (b << 3) | (b >> 2);
        out[o + 3] = 255;
      }
    }

    resolveColor(layer, idx, directColor) {
      if (directColor && layer !== L_OBJ && BPP[this.bgMode][layer] === 8) {
        // Cor direta: o próprio índice de 8 bits vira BGR555.
        return ((idx & 0x07) << 2) | (((idx >> 3) & 0x07) << 7) | (((idx >> 6) & 0x03) << 13);
      }
      return this.cgram[idx & 0xff];
    }

    endFrame() { this.frameCount++; }

    saveState() {
      return {
        vram: Array.from(this.vram), cgram: Array.from(this.cgram), oam: Array.from(this.oam),
        regs: {
          forcedBlank: this.forcedBlank, brightness: this.brightness, bgMode: this.bgMode,
          bg3Priority: this.bg3Priority, mosaicSize: this.mosaicSize,
          mosaicEnabled: this.mosaicEnabled.slice(), bgTileSize: this.bgTileSize.slice(),
          bgMapBase: this.bgMapBase.slice(), bgMapSize: this.bgMapSize.slice(),
          bgCharBase: this.bgCharBase.slice(), bgHOfs: this.bgHOfs.slice(), bgVOfs: this.bgVOfs.slice(),
          vramInc: this.vramInc, vramIncOnHigh: this.vramIncOnHigh, vramMapping: this.vramMapping,
          vramAddr: this.vramAddr, cgramAddr: this.cgramAddr, oamAddr: this.oamAddr,
          objSize: this.objSize, objNameBase: this.objNameBase, objNameSelect: this.objNameSelect,
          m7a: this.m7a, m7b: this.m7b, m7c: this.m7c, m7d: this.m7d, m7x: this.m7x, m7y: this.m7y,
          m7hofs: this.m7hofs, m7vofs: this.m7vofs, m7Repeat: this.m7Repeat,
          m7FlipX: this.m7FlipX, m7FlipY: this.m7FlipY, m7ExtBg: this.m7ExtBg,
          mainScreen: this.mainScreen, subScreen: this.subScreen,
          mainWindowMask: this.mainWindowMask, subWindowMask: this.subWindowMask,
          windowSel: this.windowSel.slice(), windowLogic: this.windowLogic.slice(),
          win1Left: this.win1Left, win1Right: this.win1Right,
          win2Left: this.win2Left, win2Right: this.win2Right,
          cgwsel: this.cgwsel, cgadsub: this.cgadsub, fixedColor: this.fixedColor,
          overscan: this.overscan, pseudoHires: this.pseudoHires, height: this.height,
        },
      };
    }
    loadState(s) {
      this.vram.set(s.vram); this.cgram.set(s.cgram); this.oam.set(s.oam);
      Object.assign(this, s.regs);
    }
  }

  PPU.WIDTH = WIDTH;
  PPU.MAX_HEIGHT = MAX_HEIGHT;
  SNES.PPU = PPU;
})(typeof window !== 'undefined' ? window : globalThis);
