/* =========================================================================
   rom.js — Leitura do cartucho: cabeçalho SMC, detecção de mapeamento
   (LoROM / HiROM / ExHiROM), tamanho de SRAM e metadados do jogo.
   ========================================================================= */
(function (global) {
  'use strict';
  const SNES = (global.SNES = global.SNES || {});

  const MAP_LOROM = 'LoROM';
  const MAP_HIROM = 'HiROM';
  const MAP_EXHIROM = 'ExHiROM';

  /* Pontua um possível cabeçalho interno para escolher o mapeamento certo.
     O cabeçalho tem 32 bytes de título ASCII seguidos de bytes de layout,
     checksum e vetores — cada campo coerente soma pontos. */
  function scoreHeader(data, offset) {
    if (offset + 0x50 > data.length) return -1000;
    let score = 0;

    // Título: 21 caracteres imprimíveis em ASCII.
    let printable = 0;
    for (let i = 0; i < 21; i++) {
      const c = data[offset + 0x10 + i];
      if (c === 0x20 || (c >= 0x20 && c <= 0x7e)) printable++;
    }
    score += printable - 21;

    const mapMode = data[offset + 0x25];
    const romSize = data[offset + 0x27];
    const ramSize = data[offset + 0x28];
    const checksum = data[offset + 0x2e] | (data[offset + 0x2f] << 8);
    const complement = data[offset + 0x2c] | (data[offset + 0x2d] << 8);

    if (((checksum ^ complement) & 0xffff) === 0xffff) score += 8;
    if (romSize >= 0x05 && romSize <= 0x0d) score += 2;
    if (ramSize <= 0x0a) score += 2;

    // Bit 0 do modo diz LoROM(0)/HiROM(1); confere com a posição testada.
    const wantsHi = (mapMode & 0x01) !== 0;
    const isHiOffset = offset === 0xffb0 || offset === 0x40ffb0;
    if (wantsHi === isHiOffset) score += 4;

    // Vetor de reset deve apontar para a metade alta do banco.
    const reset = data[offset + 0x4c] | (data[offset + 0x4d] << 8);
    if (reset >= 0x8000) score += 6;

    return score;
  }

  function romSizeName(bytes) {
    const mbit = (bytes * 8) / (1024 * 1024);
    return mbit >= 1 ? `${Math.round(mbit)} Mbit (${(bytes / 1024 / 1024).toFixed(2)} MB)`
                     : `${(bytes / 1024).toFixed(0)} KB`;
  }

  class Rom {
    constructor(bytes) {
      let data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);

      // Cabeçalho de copiador (SMC/SWC): 512 bytes extras no início.
      this.hadCopierHeader = data.length % 1024 === 512;
      if (this.hadCopierHeader) data = data.subarray(512);
      this.data = data;

      const candidates = [
        { offset: 0x007fb0, map: MAP_LOROM },
        { offset: 0x00ffb0, map: MAP_HIROM },
        { offset: 0x40ffb0, map: MAP_EXHIROM },
      ];
      let best = candidates[0];
      let bestScore = -Infinity;
      for (const c of candidates) {
        const s = scoreHeader(data, c.offset);
        if (s > bestScore) { bestScore = s; best = c; }
      }

      this.mapping = best.map;
      this.headerOffset = best.offset;
      this.headerScore = bestScore;

      const h = best.offset;
      const inRange = h + 0x50 <= data.length;
      this.title = inRange
        ? Array.from(data.subarray(h + 0x10, h + 0x25))
            .map((c) => (c >= 0x20 && c <= 0x7e ? String.fromCharCode(c) : ' '))
            .join('').trim()
        : 'DESCONHECIDO';

      this.mapMode = inRange ? data[h + 0x25] : 0x20;
      this.cartType = inRange ? data[h + 0x26] : 0x00;
      this.romSizeCode = inRange ? data[h + 0x27] : 0x09;
      this.ramSizeCode = inRange ? data[h + 0x28] : 0x00;
      this.regionCode = inRange ? data[h + 0x29] : 0x01;
      this.version = inRange ? data[h + 0x2b] : 0x00;
      this.checksum = inRange ? (data[h + 0x2e] | (data[h + 0x2f] << 8)) : 0;

      // FastROM quando o bit 4 do modo está ligado (acesso em 6 ciclos mestre).
      this.fastRom = (this.mapMode & 0x10) !== 0;

      // Tamanho de SRAM: 1 << code KB, limitado a 512 KB.
      this.sramSize = this.ramSizeCode > 0 && this.ramSizeCode <= 0x09
        ? Math.min(1024 << this.ramSizeCode, 512 * 1024)
        : 0;

      // NTSC para regiões 0x00-0x01 e 0x0d; o resto é PAL.
      this.region = [0x00, 0x01, 0x0d].includes(this.regionCode) ? 'NTSC' : 'PAL';

      this.sram = new Uint8Array(this.sramSize);
      this.sramDirty = false;
    }

    /* Chip especial declarado no cabeçalho — usado só para avisar o usuário,
       já que coprocessadores (SuperFX, SA-1, DSP-1…) não são emulados. */
    get coprocessor() {
      const t = this.cartType;
      if (t === 0x00 || t === 0x01 || t === 0x02) return null;
      const hi = (t >> 4) & 0x0f;
      switch (hi) {
        case 0x1: return 'SuperFX';
        case 0x3: return t === 0x34 || t === 0x35 ? 'SA-1' : 'SA-1';
        case 0x4: return 'S-DD1';
        case 0x5: return 'S-RTC';
        case 0x0: return 'DSP';
        default: return 'coprocessador desconhecido';
      }
    }

    info() {
      return {
        title: this.title || '(sem título)',
        mapping: this.mapping,
        size: romSizeName(this.data.length),
        sram: this.sramSize ? `${this.sramSize / 1024} KB` : 'nenhuma',
        region: this.region,
        speed: this.fastRom ? 'FastROM' : 'SlowROM',
        coprocessor: this.coprocessor,
        version: `1.${this.version}`,
      };
    }

    /* Endereço linear dentro do arquivo para (banco, endereço). Devolve -1
       quando a faixa não pertence à ROM (I/O, WRAM, SRAM…). */
    mapAddress(bank, addr) {
      const size = this.data.length;
      bank &= 0xff;
      addr &= 0xffff;

      if (this.mapping === MAP_LOROM) {
        // Bancos 00-7D/80-FF: metade alta ($8000-$FFFF) = 32 KB por banco.
        if (addr >= 0x8000) {
          const b = bank & 0x7f;
          const offset = (b * 0x8000) + (addr - 0x8000);
          return offset < size ? offset : offset % size;
        }
        // Bancos 40-6F espelham a mesma metade também em $0000-$7FFF.
        const b = bank & 0x7f;
        if (b >= 0x40 && b <= 0x6f) {
          const offset = (b * 0x8000) + addr;
          return offset < size ? offset : offset % size;
        }
        return -1;
      }

      // HiROM / ExHiROM: 64 KB por banco, espelho em $8000-$FFFF dos bancos baixos.
      const b = bank & 0x7f;
      let base;
      if (this.mapping === MAP_EXHIROM && (bank & 0x80) === 0 && b >= 0x40) {
        base = 0x400000; // Segunda metade de ExHiROM nos bancos 40-7D.
      } else {
        base = 0;
      }

      if (b >= 0x40 && b <= 0x7d) {
        const offset = base + ((b - 0x40) * 0x10000) + addr;
        return offset < size ? offset : offset % size;
      }
      if (addr >= 0x8000) {
        const offset = base + ((b & 0x3f) * 0x10000) + addr;
        return offset < size ? offset : offset % size;
      }
      return -1;
    }

    /* Endereço de SRAM para (banco, addr), ou -1 se não for região de save. */
    mapSram(bank, addr) {
      if (!this.sramSize) return -1;
      bank &= 0xff;
      addr &= 0xffff;
      const b = bank & 0x7f;

      if (this.mapping === MAP_LOROM) {
        if (b >= 0x70 && b <= 0x7d && addr < 0x8000) {
          return ((b - 0x70) * 0x8000 + addr) % this.sramSize;
        }
        return -1;
      }
      // HiROM: bancos 20-3F / A0-BF em $6000-$7FFF.
      if (b >= 0x20 && b <= 0x3f && addr >= 0x6000 && addr <= 0x7fff) {
        return ((b - 0x20) * 0x2000 + (addr - 0x6000)) % this.sramSize;
      }
      return -1;
    }

    read(bank, addr) {
      const off = this.mapAddress(bank, addr);
      return off < 0 ? -1 : this.data[off];
    }

    loadSram(bytes) {
      if (!bytes || !this.sramSize) return false;
      this.sram.set(bytes.subarray(0, Math.min(bytes.length, this.sramSize)));
      return true;
    }
  }

  SNES.Rom = Rom;
  SNES.MAP_LOROM = MAP_LOROM;
  SNES.MAP_HIROM = MAP_HIROM;
  SNES.MAP_EXHIROM = MAP_EXHIROM;
})(typeof window !== 'undefined' ? window : globalThis);
