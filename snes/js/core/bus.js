/* =========================================================================
   bus.js — Mapa de memória do SNES, registradores do S-CPU ($4200-$421F),
   DMA e HDMA, multiplicação/divisão por hardware e leitura dos controles.
   ========================================================================= */
(function (global) {
  'use strict';
  const SNES = (global.SNES = global.SNES || {});

  const FAST = 6, SLOW = 8, XSLOW = 12;

  class Bus {
    constructor(ppu, apu) {
      this.ppu = ppu;
      this.apu = apu;
      this.cpu = null;
      this.rom = null;
      this.wram = new Uint8Array(0x20000); // 128 KB
      this.reset();
    }

    attachCPU(cpu) { this.cpu = cpu; }
    loadRom(rom) { this.rom = rom; this.reset(); }

    reset() {
      this.wramAddr = 0;
      this.fastRomEnabled = false;

      this.nmiEnabled = false;
      this.irqMode = 0;          // bits 4-5 de $4200
      this.autoJoypad = false;
      this.nmiFlag = false;
      this.irqFlag = false;
      this.inVBlank = false;
      this.inHBlank = false;

      this.hTime = 0x1ff;
      this.vTime = 0x1ff;

      this.multiplicandA = 0;
      this.multiplicandB = 0;
      this.product = 0;
      this.dividend = 0;
      this.divisor = 0;
      this.quotient = 0;
      this.remainder = 0;

      this.openBus = 0;
      this.wrio = 0xff;

      // Controles: 2 portas, estado de 16 bits (B Y Sel St ↑ ↓ ← → A X L R).
      this.pads = [0, 0];
      this.padLatch = false;
      this.padShift = [0, 0];
      this.joypadRegs = new Uint16Array(4);

      this.dma = [];
      for (let i = 0; i < 8; i++) {
        this.dma.push({
          params: 0, bAddr: 0, aAddr: 0, aBank: 0, size: 0, indirectBank: 0,
          tableAddr: 0, lineCounter: 0, doTransfer: false, active: false,
          hdmaCompleted: false, indirectAddr: 0, repeat: false,
        });
      }
      this.hdmaEnabled = 0;
      this.mdmaEnabled = 0;
    }

    /* -------------------------------------------------- velocidade de acesso */
    speed(bank, addr) {
      if (bank >= 0x40 && bank <= 0x7f) return SLOW;
      if (bank >= 0xc0) return this.fastRomEnabled ? FAST : SLOW;
      const b = bank & 0x7f;
      if (b <= 0x3f) {
        if (addr < 0x2000) return SLOW;
        if (addr < 0x4000) return FAST;
        if (addr < 0x4200) return XSLOW;
        if (addr < 0x6000) return FAST;
        if (addr < 0x8000) return SLOW;
      }
      return bank >= 0x80 && this.fastRomEnabled ? FAST : SLOW;
    }

    /* ------------------------------------------------------------- leitura */
    read(bank, addr) {
      bank &= 0xff; addr &= 0xffff;

      // WRAM espelhada nos bancos baixos e completa em $7E-$7F.
      if (bank === 0x7e || bank === 0x7f) {
        return this.wram[((bank - 0x7e) << 16) | addr];
      }
      const b = bank & 0x7f;
      if (b <= 0x3f) {
        if (addr < 0x2000) return this.wram[addr];
        if (addr < 0x6000) return this.readIO(addr);
      }

      if (this.rom) {
        const sram = this.rom.mapSram(bank, addr);
        if (sram >= 0) return this.rom.sram[sram];
        const off = this.rom.mapAddress(bank, addr);
        if (off >= 0) return (this.openBus = this.rom.data[off]);
      }
      return this.openBus;
    }

    readIO(addr) {
      if (addr >= 0x2100 && addr <= 0x213f) {
        return (this.openBus = this.ppu.readReg(addr));
      }
      if (addr >= 0x2140 && addr <= 0x217f) {
        return (this.openBus = this.apu.readPort(addr & 3));
      }
      if (addr === 0x2180) {
        const v = this.wram[this.wramAddr & 0x1ffff];
        this.wramAddr = (this.wramAddr + 1) & 0x1ffff;
        return (this.openBus = v);
      }
      if (addr === 0x4016 || addr === 0x4017) {
        const port = addr - 0x4016;
        const v = this.padShift[port] & 1;
        this.padShift[port] = (this.padShift[port] >> 1) | 0x8000;
        return (this.openBus = v | (this.openBus & 0xfc));
      }
      if (addr >= 0x4200 && addr <= 0x421f) return this.readCpuReg(addr);
      if (addr >= 0x4300 && addr <= 0x437f) return this.readDmaReg(addr);
      return this.openBus;
    }

    readCpuReg(addr) {
      switch (addr) {
        case 0x4210: { // RDNMI
          const v = (this.nmiFlag ? 0x80 : 0) | 0x02;
          this.nmiFlag = false;
          return (this.openBus = v);
        }
        case 0x4211: { // TIMEUP
          const v = this.irqFlag ? 0x80 : 0;
          this.irqFlag = false;
          if (this.cpu) this.cpu.setIRQ(false);
          return (this.openBus = v);
        }
        case 0x4212: // HVBJOY
          return (this.openBus =
            (this.inVBlank ? 0x80 : 0) | (this.inHBlank ? 0x40 : 0) | (this.autoJoypadBusy ? 0x01 : 0));
        case 0x4213: return (this.openBus = this.wrio);
        case 0x4214: return (this.openBus = this.quotient & 0xff);
        case 0x4215: return (this.openBus = (this.quotient >> 8) & 0xff);
        case 0x4216: return (this.openBus = this.remainder & 0xff);
        case 0x4217: return (this.openBus = (this.remainder >> 8) & 0xff);
        case 0x4218: case 0x421a: case 0x421c: case 0x421e:
          return (this.openBus = this.joypadRegs[(addr - 0x4218) >> 1] & 0xff);
        case 0x4219: case 0x421b: case 0x421d: case 0x421f:
          return (this.openBus = (this.joypadRegs[(addr - 0x4219) >> 1] >> 8) & 0xff);
        default: return this.openBus;
      }
    }

    readDmaReg(addr) {
      const ch = this.dma[(addr >> 4) & 7];
      switch (addr & 0x0f) {
        case 0x0: return ch.params;
        case 0x1: return ch.bAddr;
        case 0x2: return ch.aAddr & 0xff;
        case 0x3: return (ch.aAddr >> 8) & 0xff;
        case 0x4: return ch.aBank;
        case 0x5: return ch.size & 0xff;
        case 0x6: return (ch.size >> 8) & 0xff;
        case 0x7: return ch.indirectBank;
        case 0x8: return ch.tableAddr & 0xff;
        case 0x9: return (ch.tableAddr >> 8) & 0xff;
        case 0xa: return ch.lineCounter;
        default: return this.openBus;
      }
    }

    /* -------------------------------------------------------------- escrita */
    write(bank, addr, val) {
      bank &= 0xff; addr &= 0xffff; val &= 0xff;
      this.openBus = val;

      if (bank === 0x7e || bank === 0x7f) {
        this.wram[((bank - 0x7e) << 16) | addr] = val;
        return;
      }
      const b = bank & 0x7f;
      if (b <= 0x3f) {
        if (addr < 0x2000) { this.wram[addr] = val; return; }
        if (addr < 0x6000) { this.writeIO(addr, val); return; }
      }
      if (this.rom) {
        const sram = this.rom.mapSram(bank, addr);
        if (sram >= 0) { this.rom.sram[sram] = val; this.rom.sramDirty = true; return; }
      }
      // Escritas na área de ROM são ignoradas.
    }

    writeIO(addr, val) {
      if (addr >= 0x2100 && addr <= 0x213f) { this.ppu.writeReg(addr, val); return; }
      if (addr >= 0x2140 && addr <= 0x217f) { this.apu.writePort(addr & 3, val); return; }
      switch (addr) {
        case 0x2180:
          this.wram[this.wramAddr & 0x1ffff] = val;
          this.wramAddr = (this.wramAddr + 1) & 0x1ffff;
          return;
        case 0x2181: this.wramAddr = (this.wramAddr & 0x1ff00) | val; return;
        case 0x2182: this.wramAddr = (this.wramAddr & 0x100ff) | (val << 8); return;
        case 0x2183: this.wramAddr = (this.wramAddr & 0x0ffff) | ((val & 1) << 16); return;
        case 0x4016:
          // Strobe: recarrega os deslocadores com o estado atual dos controles.
          if (val & 1) {
            this.padLatch = true;
            this.padShift[0] = this.pads[0];
            this.padShift[1] = this.pads[1];
          } else if (this.padLatch) {
            this.padLatch = false;
            this.padShift[0] = this.pads[0];
            this.padShift[1] = this.pads[1];
          }
          return;
        default: break;
      }
      if (addr >= 0x4200 && addr <= 0x420d) { this.writeCpuReg(addr, val); return; }
      if (addr >= 0x4300 && addr <= 0x437f) { this.writeDmaReg(addr, val); return; }
    }

    writeCpuReg(addr, val) {
      switch (addr) {
        case 0x4200:
          this.nmiEnabled = (val & 0x80) !== 0;
          this.irqMode = (val >> 4) & 0x03;
          this.autoJoypad = (val & 0x01) !== 0;
          if (this.irqMode === 0 && this.cpu) { this.irqFlag = false; this.cpu.setIRQ(false); }
          return;
        case 0x4201: this.wrio = val; return;
        case 0x4202: this.multiplicandA = val; return;
        case 0x4203:
          this.multiplicandB = val;
          this.product = (this.multiplicandA * val) & 0xffff;
          this.remainder = this.product; // $4216/17 compartilham o resultado
          return;
        case 0x4204: this.dividend = (this.dividend & 0xff00) | val; return;
        case 0x4205: this.dividend = (this.dividend & 0x00ff) | (val << 8); return;
        case 0x4206:
          this.divisor = val;
          if (val === 0) { this.quotient = 0xffff; this.remainder = this.dividend; }
          else {
            this.quotient = Math.floor(this.dividend / val) & 0xffff;
            this.remainder = (this.dividend % val) & 0xffff;
          }
          return;
        case 0x4207: this.hTime = (this.hTime & 0x100) | val; return;
        case 0x4208: this.hTime = (this.hTime & 0x0ff) | ((val & 1) << 8); return;
        case 0x4209: this.vTime = (this.vTime & 0x100) | val; return;
        case 0x420a: this.vTime = (this.vTime & 0x0ff) | ((val & 1) << 8); return;
        case 0x420b: this.mdmaEnabled = val; this.runDMA(val); return;
        case 0x420c: this.hdmaEnabled = val; return;
        case 0x420d: this.fastRomEnabled = (val & 1) !== 0; return;
        default: return;
      }
    }

    writeDmaReg(addr, val) {
      const ch = this.dma[(addr >> 4) & 7];
      switch (addr & 0x0f) {
        case 0x0: ch.params = val; break;
        case 0x1: ch.bAddr = val; break;
        case 0x2: ch.aAddr = (ch.aAddr & 0xff00) | val; break;
        case 0x3: ch.aAddr = (ch.aAddr & 0x00ff) | (val << 8); break;
        case 0x4: ch.aBank = val; break;
        case 0x5: ch.size = (ch.size & 0xff00) | val; break;
        case 0x6: ch.size = (ch.size & 0x00ff) | (val << 8); break;
        case 0x7: ch.indirectBank = val; break;
        case 0x8: ch.tableAddr = (ch.tableAddr & 0xff00) | val; break;
        case 0x9: ch.tableAddr = (ch.tableAddr & 0x00ff) | (val << 8); break;
        case 0xa: ch.lineCounter = val; break;
        default: break;
      }
    }

    /* ------------------------------------------------------------- DMA ----- */
    // Padrões de escrita no barramento B para cada modo de transferência.
    static get PATTERNS() {
      return [
        [0], [0, 1], [0, 0], [0, 0, 1, 1],
        [0, 1, 2, 3], [0, 1, 0, 1], [0, 0], [0, 0, 1, 1],
      ];
    }

    transferByte(ch, bOffset, aAddr, aBank, toB) {
      const bAddr = 0x2100 | ((ch.bAddr + bOffset) & 0xff);
      if (toB) {
        this.write(0, bAddr, this.read(aBank, aAddr));
      } else {
        this.write(aBank, aAddr, this.read(0, bAddr));
      }
      if (this.cpu) this.cpu.cycles += 8;
    }

    runDMA(mask) {
      for (let i = 0; i < 8; i++) {
        if (!(mask & (1 << i))) continue;
        const ch = this.dma[i];
        const toB = (ch.params & 0x80) === 0;         // 0 = CPU→PPU
        const fixed = (ch.params & 0x08) !== 0;
        const decrement = (ch.params & 0x10) !== 0;
        const pattern = Bus.PATTERNS[ch.params & 0x07];
        let count = ch.size === 0 ? 0x10000 : ch.size;
        let p = 0;
        if (this.cpu) this.cpu.cycles += 8; // overhead por canal

        while (count > 0) {
          this.transferByte(ch, pattern[p % pattern.length], ch.aAddr, ch.aBank, toB);
          p++;
          if (!fixed) ch.aAddr = (ch.aAddr + (decrement ? -1 : 1)) & 0xffff;
          count--;
        }
        ch.size = 0;
      }
      this.mdmaEnabled = 0;
    }

    /* ------------------------------------------------------------ HDMA ---- */
    hdmaInit() {
      for (let i = 0; i < 8; i++) {
        const ch = this.dma[i];
        ch.active = (this.hdmaEnabled & (1 << i)) !== 0;
        ch.hdmaCompleted = false;
        if (!ch.active) continue;
        ch.tableAddr = ch.aAddr;
        ch.lineCounter = 0;
        ch.doTransfer = true;
        this.hdmaLoadCounter(ch);
      }
    }

    hdmaLoadCounter(ch) {
      const v = this.read(ch.aBank, ch.tableAddr);
      ch.tableAddr = (ch.tableAddr + 1) & 0xffff;
      if (v === 0) { ch.hdmaCompleted = true; ch.active = false; return; }
      ch.lineCounter = v & 0x7f;
      ch.repeat = (v & 0x80) !== 0;
      if (ch.params & 0x40) { // modo indireto
        ch.indirectAddr = this.read(ch.aBank, ch.tableAddr) |
                          (this.read(ch.aBank, (ch.tableAddr + 1) & 0xffff) << 8);
        ch.tableAddr = (ch.tableAddr + 2) & 0xffff;
      }
      ch.doTransfer = true;
    }

    hdmaRun() {
      for (let i = 0; i < 8; i++) {
        const ch = this.dma[i];
        if (!ch.active || ch.hdmaCompleted) continue;

        if (ch.doTransfer) {
          const pattern = Bus.PATTERNS[ch.params & 0x07];
          const indirect = (ch.params & 0x40) !== 0;
          for (let n = 0; n < pattern.length; n++) {
            const bank = indirect ? ch.indirectBank : ch.aBank;
            const addr = indirect ? ch.indirectAddr : ch.tableAddr;
            this.transferByte(ch, pattern[n], addr, bank, (ch.params & 0x80) === 0);
            if (indirect) ch.indirectAddr = (ch.indirectAddr + 1) & 0xffff;
            else ch.tableAddr = (ch.tableAddr + 1) & 0xffff;
          }
        }

        ch.lineCounter--;
        ch.doTransfer = ch.repeat;
        if (ch.lineCounter <= 0) this.hdmaLoadCounter(ch);
      }
    }

    /* ------------------------------------------------------- controles ---- */
    setPad(port, state) { this.pads[port & 1] = state & 0xffff; }

    autoJoypadRead() {
      if (!this.autoJoypad) return;
      this.joypadRegs[0] = this.pads[0];
      this.joypadRegs[1] = this.pads[1];
      this.joypadRegs[2] = 0;
      this.joypadRegs[3] = 0;
      this.padShift[0] = this.pads[0];
      this.padShift[1] = this.pads[1];
    }

    saveState() {
      return {
        wram: Array.from(this.wram),
        sram: this.rom && this.rom.sramSize ? Array.from(this.rom.sram) : null,
        wramAddr: this.wramAddr, fastRomEnabled: this.fastRomEnabled,
        nmiEnabled: this.nmiEnabled, irqMode: this.irqMode, autoJoypad: this.autoJoypad,
        nmiFlag: this.nmiFlag, irqFlag: this.irqFlag,
        hTime: this.hTime, vTime: this.vTime,
        multiplicandA: this.multiplicandA, multiplicandB: this.multiplicandB,
        product: this.product, dividend: this.dividend, divisor: this.divisor,
        quotient: this.quotient, remainder: this.remainder,
        hdmaEnabled: this.hdmaEnabled,
        dma: this.dma.map((c) => Object.assign({}, c)),
        joypadRegs: Array.from(this.joypadRegs),
      };
    }
    loadState(s) {
      this.wram.set(s.wram);
      if (s.sram && this.rom && this.rom.sramSize) this.rom.sram.set(s.sram);
      Object.assign(this, {
        wramAddr: s.wramAddr, fastRomEnabled: s.fastRomEnabled,
        nmiEnabled: s.nmiEnabled, irqMode: s.irqMode, autoJoypad: s.autoJoypad,
        nmiFlag: s.nmiFlag, irqFlag: s.irqFlag, hTime: s.hTime, vTime: s.vTime,
        multiplicandA: s.multiplicandA, multiplicandB: s.multiplicandB,
        product: s.product, dividend: s.dividend, divisor: s.divisor,
        quotient: s.quotient, remainder: s.remainder, hdmaEnabled: s.hdmaEnabled,
      });
      s.dma.forEach((c, i) => Object.assign(this.dma[i], c));
      this.joypadRegs.set(s.joypadRegs);
    }
  }

  SNES.Bus = Bus;
})(typeof window !== 'undefined' ? window : globalThis);
