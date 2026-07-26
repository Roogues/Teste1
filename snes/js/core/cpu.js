/* =========================================================================
   cpu.js — Ricoh 5A22 (núcleo WDC 65C816)
   Todos os 256 opcodes, modos nativo e de emulação, largura variável de
   acumulador/índices (flags M e X) e contagem de ciclos mestre por acesso.
   ========================================================================= */
(function (global) {
  'use strict';
  const SNES = (global.SNES = global.SNES || {});

  const VEC_NATIVE_COP = 0xffe4;
  const VEC_NATIVE_BRK = 0xffe6;
  const VEC_NATIVE_NMI = 0xffea;
  const VEC_NATIVE_IRQ = 0xffee;
  const VEC_EMU_COP = 0xfff4;
  const VEC_EMU_NMI = 0xfffa;
  const VEC_EMU_RESET = 0xfffc;
  const VEC_EMU_IRQ = 0xfffe; // também é o vetor de BRK em emulação

  class CPU {
    constructor(bus) {
      this.bus = bus;
      this.reset();
    }

    reset() {
      this.A = 0; this.X = 0; this.Y = 0;
      this.S = 0x01ff; this.D = 0; this.DB = 0; this.PB = 0; this.PC = 0;
      this.n = 0; this.v = 0; this.m = 1; this.x = 1;
      this.d = 0; this.i = 1; this.z = 0; this.c = 0;
      this.e = 1;                 // começa em modo de emulação 6502
      this.cycles = 0;            // ciclos mestre acumulados
      this.stopped = false;       // STP
      this.waiting = false;       // WAI
      this.nmiPending = false;
      this.irqPending = false;
      if (this.bus) {
        this.PC = this.bus.read(0, VEC_EMU_RESET) | (this.bus.read(0, VEC_EMU_RESET + 1) << 8);
      }
    }

    /* ---------------------------------------------------------------- P */
    get P() {
      return (this.n << 7) | (this.v << 6) | (this.m << 5) | (this.x << 4) |
             (this.d << 3) | (this.i << 2) | (this.z << 1) | this.c;
    }
    set P(v) {
      this.n = (v >> 7) & 1; this.v = (v >> 6) & 1;
      this.m = (v >> 5) & 1; this.x = (v >> 4) & 1;
      this.d = (v >> 3) & 1; this.i = (v >> 2) & 1;
      this.z = (v >> 1) & 1; this.c = v & 1;
      if (this.e) { this.m = 1; this.x = 1; }
      if (this.x) { this.X &= 0xff; this.Y &= 0xff; }
    }

    /* ------------------------------------------------------- acesso ao bus */
    io(n = 1) { this.cycles += 6 * n; }

    read8(addr) {
      addr &= 0xffffff;
      const bank = addr >>> 16, off = addr & 0xffff;
      this.cycles += this.bus.speed(bank, off);
      return this.bus.read(bank, off) & 0xff;
    }

    write8(addr, val) {
      addr &= 0xffffff;
      const bank = addr >>> 16, off = addr & 0xffff;
      this.cycles += this.bus.speed(bank, off);
      this.bus.write(bank, off, val & 0xff);
    }

    read16(addr) { return this.read8(addr) | (this.read8(addr + 1) << 8); }
    write16(addr, v) { this.write8(addr, v & 0xff); this.write8(addr + 1, (v >> 8) & 0xff); }

    /* Ponteiros na página direta vivem sempre no banco 0 com wrap de 16 bits. */
    read16dp(addr) {
      return this.read8(addr & 0xffff) | (this.read8((addr + 1) & 0xffff) << 8);
    }
    read24dp(addr) {
      return this.read8(addr & 0xffff) |
             (this.read8((addr + 1) & 0xffff) << 8) |
             (this.read8((addr + 2) & 0xffff) << 16);
    }

    fetch8() {
      const v = this.read8((this.PB << 16) | this.PC);
      this.PC = (this.PC + 1) & 0xffff;
      return v;
    }
    fetch16() { return this.fetch8() | (this.fetch8() << 8); }

    /* ------------------------------------------------------------- pilha */
    push8(v) {
      this.write8(this.S & 0xffff, v);
      this.S = this.e ? 0x0100 | ((this.S - 1) & 0xff) : (this.S - 1) & 0xffff;
    }
    pull8() {
      this.S = this.e ? 0x0100 | ((this.S + 1) & 0xff) : (this.S + 1) & 0xffff;
      return this.read8(this.S & 0xffff);
    }
    push16(v) { this.push8((v >> 8) & 0xff); this.push8(v & 0xff); }
    pull16() { return this.pull8() | (this.pull8() << 8); }

    /* ------------------------------------------------------------- flags */
    setNZ8(v) { this.n = (v >> 7) & 1; this.z = (v & 0xff) === 0 ? 1 : 0; }
    setNZ16(v) { this.n = (v >> 15) & 1; this.z = (v & 0xffff) === 0 ? 1 : 0; }
    setNZ(v, wide) { wide ? this.setNZ16(v) : this.setNZ8(v); }

    /* ------------------------------------------------- modos de endereçamento */
    aDP() {
      const d = this.fetch8();
      if (this.D & 0xff) this.io();
      return (this.D + d) & 0xffff;
    }
    aDPX() {
      const d = this.fetch8();
      if (this.D & 0xff) this.io();
      this.io();
      return (this.D + d + this.X) & 0xffff;
    }
    aDPY() {
      const d = this.fetch8();
      if (this.D & 0xff) this.io();
      this.io();
      return (this.D + d + this.Y) & 0xffff;
    }
    aIndDP() { return ((this.DB << 16) + this.read16dp(this.aDP())) & 0xffffff; }
    aIndDPY(write) {
      const base = (this.DB << 16) + this.read16dp(this.aDP());
      if (write || ((base & 0xff) + (this.Y & 0xff)) > 0xff || !this.x) this.io();
      return (base + this.Y) & 0xffffff;
    }
    aIndDPX() { return ((this.DB << 16) + this.read16dp(this.aDPX())) & 0xffffff; }
    aLongDP() { return this.read24dp(this.aDP()) & 0xffffff; }
    aLongDPY() { return (this.read24dp(this.aDP()) + this.Y) & 0xffffff; }
    aAbs() { return ((this.DB << 16) | this.fetch16()) & 0xffffff; }
    aAbsX(write) {
      const base = (this.DB << 16) | this.fetch16();
      if (write || ((base & 0xff) + (this.X & 0xff)) > 0xff || !this.x) this.io();
      return (base + this.X) & 0xffffff;
    }
    aAbsY(write) {
      const base = (this.DB << 16) | this.fetch16();
      if (write || ((base & 0xff) + (this.Y & 0xff)) > 0xff || !this.x) this.io();
      return (base + this.Y) & 0xffffff;
    }
    aLong() { const lo = this.fetch16(); return ((this.fetch8() << 16) | lo) & 0xffffff; }
    aLongX() { return (this.aLong() + this.X) & 0xffffff; }
    aSR() { const d = this.fetch8(); this.io(); return (this.S + d) & 0xffff; }
    aSRY() {
      const ptr = this.aSR();
      const base = (this.DB << 16) + this.read16dp(ptr);
      this.io();
      return (base + this.Y) & 0xffffff;
    }

    /* Leitura/escrita respeitando a largura corrente (M para A, X para índices). */
    readM(addr) { return this.m ? this.read8(addr) : this.read16(addr); }
    writeM(addr, v) { this.m ? this.write8(addr, v) : this.write16(addr, v); }
    readX(addr) { return this.x ? this.read8(addr) : this.read16(addr); }
    writeX(addr, v) { this.x ? this.write8(addr, v) : this.write16(addr, v); }
    immM() { return this.m ? this.fetch8() : this.fetch16(); }
    immX() { return this.x ? this.fetch8() : this.fetch16(); }

    /* ------------------------------------------------------- operações ALU */
    opORA(v) {
      if (this.m) { this.A = (this.A & 0xff00) | ((this.A | v) & 0xff); this.setNZ8(this.A); }
      else { this.A = (this.A | v) & 0xffff; this.setNZ16(this.A); }
    }
    opAND(v) {
      if (this.m) { this.A = (this.A & 0xff00) | ((this.A & v) & 0xff); this.setNZ8(this.A); }
      else { this.A = (this.A & v) & 0xffff; this.setNZ16(this.A); }
    }
    opEOR(v) {
      if (this.m) { this.A = (this.A & 0xff00) | ((this.A ^ v) & 0xff); this.setNZ8(this.A); }
      else { this.A = (this.A ^ v) & 0xffff; this.setNZ16(this.A); }
    }

    opADC(v) {
      if (this.m) {
        const a = this.A & 0xff;
        let result;
        if (this.d) {
          let lo = (a & 0x0f) + (v & 0x0f) + this.c;
          if (lo > 0x09) lo += 0x06;
          let hi = (a >> 4) + (v >> 4) + (lo > 0x0f ? 1 : 0);
          const signed = ((a ^ ~v) & 0x80) === 0;
          this.v = signed && (((hi << 4) ^ a) & 0x80) !== 0 ? 1 : 0;
          if (hi > 0x09) hi += 0x06;
          this.c = hi > 0x0f ? 1 : 0;
          result = ((hi << 4) | (lo & 0x0f)) & 0xff;
        } else {
          const sum = a + v + this.c;
          this.v = (~(a ^ v) & (a ^ sum) & 0x80) !== 0 ? 1 : 0;
          this.c = sum > 0xff ? 1 : 0;
          result = sum & 0xff;
        }
        this.A = (this.A & 0xff00) | result;
        this.setNZ8(result);
      } else {
        const a = this.A & 0xffff;
        let result;
        if (this.d) {
          let d0 = (a & 0x000f) + (v & 0x000f) + this.c;
          if (d0 > 0x09) d0 += 0x06;
          let d1 = ((a >> 4) & 0x0f) + ((v >> 4) & 0x0f) + (d0 > 0x0f ? 1 : 0);
          if (d1 > 0x09) d1 += 0x06;
          let d2 = ((a >> 8) & 0x0f) + ((v >> 8) & 0x0f) + (d1 > 0x0f ? 1 : 0);
          if (d2 > 0x09) d2 += 0x06;
          let d3 = ((a >> 12) & 0x0f) + ((v >> 12) & 0x0f) + (d2 > 0x0f ? 1 : 0);
          const signed = ((a ^ ~v) & 0x8000) === 0;
          this.v = signed && (((d3 << 12) ^ a) & 0x8000) !== 0 ? 1 : 0;
          if (d3 > 0x09) d3 += 0x06;
          this.c = d3 > 0x0f ? 1 : 0;
          result = ((d3 << 12) | ((d2 & 0x0f) << 8) | ((d1 & 0x0f) << 4) | (d0 & 0x0f)) & 0xffff;
        } else {
          const sum = a + v + this.c;
          this.v = (~(a ^ v) & (a ^ sum) & 0x8000) !== 0 ? 1 : 0;
          this.c = sum > 0xffff ? 1 : 0;
          result = sum & 0xffff;
        }
        this.A = result;
        this.setNZ16(result);
      }
    }

    opSBC(v) {
      if (this.m) {
        const a = this.A & 0xff;
        const inv = (~v) & 0xff;
        let result;
        if (this.d) {
          let lo = (a & 0x0f) + (inv & 0x0f) + this.c;
          let hi = (a >> 4) + (inv >> 4);
          if (lo <= 0x0f) lo -= 0x06;
          if (lo > 0x0f) { hi += 1; }
          const sum = a + inv + this.c;
          this.v = (~(a ^ inv) & (a ^ sum) & 0x80) !== 0 ? 1 : 0;
          if (hi <= 0x0f) hi -= 0x06;
          this.c = sum > 0xff ? 1 : 0;
          result = ((hi << 4) | (lo & 0x0f)) & 0xff;
        } else {
          const sum = a + inv + this.c;
          this.v = (~(a ^ inv) & (a ^ sum) & 0x80) !== 0 ? 1 : 0;
          this.c = sum > 0xff ? 1 : 0;
          result = sum & 0xff;
        }
        this.A = (this.A & 0xff00) | result;
        this.setNZ8(result);
      } else {
        const a = this.A & 0xffff;
        const inv = (~v) & 0xffff;
        let result;
        if (this.d) {
          let d0 = (a & 0x000f) + (inv & 0x000f) + this.c;
          if (d0 <= 0x0f) d0 -= 0x06;
          let d1 = ((a >> 4) & 0x0f) + ((inv >> 4) & 0x0f) + (d0 > 0x0f ? 1 : 0);
          if (d1 <= 0x0f) d1 -= 0x06;
          let d2 = ((a >> 8) & 0x0f) + ((inv >> 8) & 0x0f) + (d1 > 0x0f ? 1 : 0);
          if (d2 <= 0x0f) d2 -= 0x06;
          let d3 = ((a >> 12) & 0x0f) + ((inv >> 12) & 0x0f) + (d2 > 0x0f ? 1 : 0);
          if (d3 <= 0x0f) d3 -= 0x06;
          const sum = a + inv + this.c;
          this.v = (~(a ^ inv) & (a ^ sum) & 0x8000) !== 0 ? 1 : 0;
          this.c = sum > 0xffff ? 1 : 0;
          result = ((d3 << 12) | ((d2 & 0x0f) << 8) | ((d1 & 0x0f) << 4) | (d0 & 0x0f)) & 0xffff;
        } else {
          const sum = a + inv + this.c;
          this.v = (~(a ^ inv) & (a ^ sum) & 0x8000) !== 0 ? 1 : 0;
          this.c = sum > 0xffff ? 1 : 0;
          result = sum & 0xffff;
        }
        this.A = result;
        this.setNZ16(result);
      }
    }

    opCMP(reg, v, wide) {
      const mask = wide ? 0xffff : 0xff;
      const r = (reg & mask) - (v & mask);
      this.c = r >= 0 ? 1 : 0;
      this.setNZ(r & mask, wide);
    }

    opBIT(v, immediate) {
      const wide = !this.m;
      const a = wide ? this.A & 0xffff : this.A & 0xff;
      this.z = (a & v) === 0 ? 1 : 0;
      if (!immediate) {
        this.n = wide ? (v >> 15) & 1 : (v >> 7) & 1;
        this.v = wide ? (v >> 14) & 1 : (v >> 6) & 1;
      }
    }

    opASL(v, wide) {
      const bits = wide ? 16 : 8;
      this.c = (v >> (bits - 1)) & 1;
      const r = (v << 1) & (wide ? 0xffff : 0xff);
      this.setNZ(r, wide);
      return r;
    }
    opLSR(v, wide) {
      this.c = v & 1;
      const r = v >>> 1;
      this.setNZ(r, wide);
      return r;
    }
    opROL(v, wide) {
      const bits = wide ? 16 : 8;
      const carry = this.c;
      this.c = (v >> (bits - 1)) & 1;
      const r = ((v << 1) | carry) & (wide ? 0xffff : 0xff);
      this.setNZ(r, wide);
      return r;
    }
    opROR(v, wide) {
      const bits = wide ? 16 : 8;
      const carry = this.c;
      this.c = v & 1;
      const r = (v >>> 1) | (carry << (bits - 1));
      this.setNZ(r, wide);
      return r;
    }

    /* Read-modify-write na memória, com o ciclo interno de modificação. */
    rmw(addr, fn) {
      const wide = !this.m;
      const v = this.readM(addr);
      this.io();
      this.writeM(addr, fn.call(this, v, wide));
    }

    branch(cond) {
      const off = (this.fetch8() << 24) >> 24; // sinal de 8 bits
      if (cond) {
        this.io();
        const old = this.PC;
        this.PC = (this.PC + off) & 0xffff;
        if (this.e && (old & 0xff00) !== (this.PC & 0xff00)) this.io();
      }
    }

    /* ------------------------------------------------------ interrupções */
    interrupt(vector, isSoftware) {
      if (!this.e) this.push8(this.PB);
      this.push16(this.PC);
      this.push8(this.e && isSoftware ? this.P | 0x10 : this.P);
      this.i = 1;
      this.d = 0;
      this.PB = 0;
      this.PC = this.read16(vector);
      this.io();
    }

    triggerNMI() { this.nmiPending = true; this.waiting = false; }
    setIRQ(state) { this.irqPending = !!state; if (state) this.waiting = false; }

    /* Executa uma instrução; devolve os ciclos mestre gastos. */
    step() {
      const start = this.cycles;

      if (this.stopped) { this.cycles += 6; return this.cycles - start; }

      if (this.nmiPending) {
        this.nmiPending = false;
        this.waiting = false;
        this.interrupt(this.e ? VEC_EMU_NMI : VEC_NATIVE_NMI, false);
        return this.cycles - start;
      }
      if (this.irqPending && !this.i) {
        this.waiting = false;
        this.interrupt(this.e ? VEC_EMU_IRQ : VEC_NATIVE_IRQ, false);
        return this.cycles - start;
      }
      if (this.waiting) { this.cycles += 6; return this.cycles - start; }

      this.execute(this.fetch8());
      return this.cycles - start;
    }

    execute(op) {
      switch (op) {
        /* ------------------------------------------------------------ ORA */
        case 0x01: this.opORA(this.readM(this.aIndDPX())); break;
        case 0x03: this.opORA(this.readM(this.aSR())); break;
        case 0x05: this.opORA(this.readM(this.aDP())); break;
        case 0x07: this.opORA(this.readM(this.aLongDP())); break;
        case 0x09: this.opORA(this.immM()); break;
        case 0x0d: this.opORA(this.readM(this.aAbs())); break;
        case 0x0f: this.opORA(this.readM(this.aLong())); break;
        case 0x11: this.opORA(this.readM(this.aIndDPY(false))); break;
        case 0x12: this.opORA(this.readM(this.aIndDP())); break;
        case 0x13: this.opORA(this.readM(this.aSRY())); break;
        case 0x15: this.opORA(this.readM(this.aDPX())); break;
        case 0x17: this.opORA(this.readM(this.aLongDPY())); break;
        case 0x19: this.opORA(this.readM(this.aAbsY(false))); break;
        case 0x1d: this.opORA(this.readM(this.aAbsX(false))); break;
        case 0x1f: this.opORA(this.readM(this.aLongX())); break;

        /* ------------------------------------------------------------ AND */
        case 0x21: this.opAND(this.readM(this.aIndDPX())); break;
        case 0x23: this.opAND(this.readM(this.aSR())); break;
        case 0x25: this.opAND(this.readM(this.aDP())); break;
        case 0x27: this.opAND(this.readM(this.aLongDP())); break;
        case 0x29: this.opAND(this.immM()); break;
        case 0x2d: this.opAND(this.readM(this.aAbs())); break;
        case 0x2f: this.opAND(this.readM(this.aLong())); break;
        case 0x31: this.opAND(this.readM(this.aIndDPY(false))); break;
        case 0x32: this.opAND(this.readM(this.aIndDP())); break;
        case 0x33: this.opAND(this.readM(this.aSRY())); break;
        case 0x35: this.opAND(this.readM(this.aDPX())); break;
        case 0x37: this.opAND(this.readM(this.aLongDPY())); break;
        case 0x39: this.opAND(this.readM(this.aAbsY(false))); break;
        case 0x3d: this.opAND(this.readM(this.aAbsX(false))); break;
        case 0x3f: this.opAND(this.readM(this.aLongX())); break;

        /* ------------------------------------------------------------ EOR */
        case 0x41: this.opEOR(this.readM(this.aIndDPX())); break;
        case 0x43: this.opEOR(this.readM(this.aSR())); break;
        case 0x45: this.opEOR(this.readM(this.aDP())); break;
        case 0x47: this.opEOR(this.readM(this.aLongDP())); break;
        case 0x49: this.opEOR(this.immM()); break;
        case 0x4d: this.opEOR(this.readM(this.aAbs())); break;
        case 0x4f: this.opEOR(this.readM(this.aLong())); break;
        case 0x51: this.opEOR(this.readM(this.aIndDPY(false))); break;
        case 0x52: this.opEOR(this.readM(this.aIndDP())); break;
        case 0x53: this.opEOR(this.readM(this.aSRY())); break;
        case 0x55: this.opEOR(this.readM(this.aDPX())); break;
        case 0x57: this.opEOR(this.readM(this.aLongDPY())); break;
        case 0x59: this.opEOR(this.readM(this.aAbsY(false))); break;
        case 0x5d: this.opEOR(this.readM(this.aAbsX(false))); break;
        case 0x5f: this.opEOR(this.readM(this.aLongX())); break;

        /* ------------------------------------------------------------ ADC */
        case 0x61: this.opADC(this.readM(this.aIndDPX())); break;
        case 0x63: this.opADC(this.readM(this.aSR())); break;
        case 0x65: this.opADC(this.readM(this.aDP())); break;
        case 0x67: this.opADC(this.readM(this.aLongDP())); break;
        case 0x69: this.opADC(this.immM()); break;
        case 0x6d: this.opADC(this.readM(this.aAbs())); break;
        case 0x6f: this.opADC(this.readM(this.aLong())); break;
        case 0x71: this.opADC(this.readM(this.aIndDPY(false))); break;
        case 0x72: this.opADC(this.readM(this.aIndDP())); break;
        case 0x73: this.opADC(this.readM(this.aSRY())); break;
        case 0x75: this.opADC(this.readM(this.aDPX())); break;
        case 0x77: this.opADC(this.readM(this.aLongDPY())); break;
        case 0x79: this.opADC(this.readM(this.aAbsY(false))); break;
        case 0x7d: this.opADC(this.readM(this.aAbsX(false))); break;
        case 0x7f: this.opADC(this.readM(this.aLongX())); break;

        /* ------------------------------------------------------------ SBC */
        case 0xe1: this.opSBC(this.readM(this.aIndDPX())); break;
        case 0xe3: this.opSBC(this.readM(this.aSR())); break;
        case 0xe5: this.opSBC(this.readM(this.aDP())); break;
        case 0xe7: this.opSBC(this.readM(this.aLongDP())); break;
        case 0xe9: this.opSBC(this.immM()); break;
        case 0xed: this.opSBC(this.readM(this.aAbs())); break;
        case 0xef: this.opSBC(this.readM(this.aLong())); break;
        case 0xf1: this.opSBC(this.readM(this.aIndDPY(false))); break;
        case 0xf2: this.opSBC(this.readM(this.aIndDP())); break;
        case 0xf3: this.opSBC(this.readM(this.aSRY())); break;
        case 0xf5: this.opSBC(this.readM(this.aDPX())); break;
        case 0xf7: this.opSBC(this.readM(this.aLongDPY())); break;
        case 0xf9: this.opSBC(this.readM(this.aAbsY(false))); break;
        case 0xfd: this.opSBC(this.readM(this.aAbsX(false))); break;
        case 0xff: this.opSBC(this.readM(this.aLongX())); break;

        /* ------------------------------------------------------------ CMP */
        case 0xc1: this.opCMP(this.A, this.readM(this.aIndDPX()), !this.m); break;
        case 0xc3: this.opCMP(this.A, this.readM(this.aSR()), !this.m); break;
        case 0xc5: this.opCMP(this.A, this.readM(this.aDP()), !this.m); break;
        case 0xc7: this.opCMP(this.A, this.readM(this.aLongDP()), !this.m); break;
        case 0xc9: this.opCMP(this.A, this.immM(), !this.m); break;
        case 0xcd: this.opCMP(this.A, this.readM(this.aAbs()), !this.m); break;
        case 0xcf: this.opCMP(this.A, this.readM(this.aLong()), !this.m); break;
        case 0xd1: this.opCMP(this.A, this.readM(this.aIndDPY(false)), !this.m); break;
        case 0xd2: this.opCMP(this.A, this.readM(this.aIndDP()), !this.m); break;
        case 0xd3: this.opCMP(this.A, this.readM(this.aSRY()), !this.m); break;
        case 0xd5: this.opCMP(this.A, this.readM(this.aDPX()), !this.m); break;
        case 0xd7: this.opCMP(this.A, this.readM(this.aLongDPY()), !this.m); break;
        case 0xd9: this.opCMP(this.A, this.readM(this.aAbsY(false)), !this.m); break;
        case 0xdd: this.opCMP(this.A, this.readM(this.aAbsX(false)), !this.m); break;
        case 0xdf: this.opCMP(this.A, this.readM(this.aLongX()), !this.m); break;

        case 0xe0: this.opCMP(this.X, this.immX(), !this.x); break;
        case 0xe4: this.opCMP(this.X, this.readX(this.aDP()), !this.x); break;
        case 0xec: this.opCMP(this.X, this.readX(this.aAbs()), !this.x); break;
        case 0xc0: this.opCMP(this.Y, this.immX(), !this.x); break;
        case 0xc4: this.opCMP(this.Y, this.readX(this.aDP()), !this.x); break;
        case 0xcc: this.opCMP(this.Y, this.readX(this.aAbs()), !this.x); break;

        /* ------------------------------------------------------------ BIT */
        case 0x24: this.opBIT(this.readM(this.aDP()), false); break;
        case 0x2c: this.opBIT(this.readM(this.aAbs()), false); break;
        case 0x34: this.opBIT(this.readM(this.aDPX()), false); break;
        case 0x3c: this.opBIT(this.readM(this.aAbsX(false)), false); break;
        case 0x89: this.opBIT(this.immM(), true); break;

        /* ------------------------------------------------ TSB / TRB (set/reset) */
        case 0x04: case 0x0c: { // TSB dp / abs
          const addr = op === 0x04 ? this.aDP() : this.aAbs();
          const v = this.readM(addr);
          const a = this.m ? this.A & 0xff : this.A & 0xffff;
          this.z = (v & a) === 0 ? 1 : 0;
          this.io();
          this.writeM(addr, v | a);
          break;
        }
        case 0x14: case 0x1c: { // TRB dp / abs
          const addr = op === 0x14 ? this.aDP() : this.aAbs();
          const v = this.readM(addr);
          const a = this.m ? this.A & 0xff : this.A & 0xffff;
          this.z = (v & a) === 0 ? 1 : 0;
          this.io();
          this.writeM(addr, v & ~a);
          break;
        }

        /* ------------------------------------------------------- shift/rotate */
        case 0x0a: { const w = !this.m; const r = this.opASL(w ? this.A & 0xffff : this.A & 0xff, w); this.A = w ? r : (this.A & 0xff00) | r; this.io(); break; }
        case 0x06: this.rmw(this.aDP(), this.opASL); break;
        case 0x0e: this.rmw(this.aAbs(), this.opASL); break;
        case 0x16: this.rmw(this.aDPX(), this.opASL); break;
        case 0x1e: this.rmw(this.aAbsX(true), this.opASL); break;

        case 0x4a: { const w = !this.m; const r = this.opLSR(w ? this.A & 0xffff : this.A & 0xff, w); this.A = w ? r : (this.A & 0xff00) | r; this.io(); break; }
        case 0x46: this.rmw(this.aDP(), this.opLSR); break;
        case 0x4e: this.rmw(this.aAbs(), this.opLSR); break;
        case 0x56: this.rmw(this.aDPX(), this.opLSR); break;
        case 0x5e: this.rmw(this.aAbsX(true), this.opLSR); break;

        case 0x2a: { const w = !this.m; const r = this.opROL(w ? this.A & 0xffff : this.A & 0xff, w); this.A = w ? r : (this.A & 0xff00) | r; this.io(); break; }
        case 0x26: this.rmw(this.aDP(), this.opROL); break;
        case 0x2e: this.rmw(this.aAbs(), this.opROL); break;
        case 0x36: this.rmw(this.aDPX(), this.opROL); break;
        case 0x3e: this.rmw(this.aAbsX(true), this.opROL); break;

        case 0x6a: { const w = !this.m; const r = this.opROR(w ? this.A & 0xffff : this.A & 0xff, w); this.A = w ? r : (this.A & 0xff00) | r; this.io(); break; }
        case 0x66: this.rmw(this.aDP(), this.opROR); break;
        case 0x6e: this.rmw(this.aAbs(), this.opROR); break;
        case 0x76: this.rmw(this.aDPX(), this.opROR); break;
        case 0x7e: this.rmw(this.aAbsX(true), this.opROR); break;

        /* --------------------------------------------------- INC / DEC memória */
        case 0x1a: { // INC A
          if (this.m) { const r = ((this.A & 0xff) + 1) & 0xff; this.A = (this.A & 0xff00) | r; this.setNZ8(r); }
          else { this.A = (this.A + 1) & 0xffff; this.setNZ16(this.A); }
          this.io(); break;
        }
        case 0x3a: { // DEC A
          if (this.m) { const r = ((this.A & 0xff) - 1) & 0xff; this.A = (this.A & 0xff00) | r; this.setNZ8(r); }
          else { this.A = (this.A - 1) & 0xffff; this.setNZ16(this.A); }
          this.io(); break;
        }
        case 0xe6: this.rmw(this.aDP(), (v, w) => { const r = (v + 1) & (w ? 0xffff : 0xff); this.setNZ(r, w); return r; }); break;
        case 0xee: this.rmw(this.aAbs(), (v, w) => { const r = (v + 1) & (w ? 0xffff : 0xff); this.setNZ(r, w); return r; }); break;
        case 0xf6: this.rmw(this.aDPX(), (v, w) => { const r = (v + 1) & (w ? 0xffff : 0xff); this.setNZ(r, w); return r; }); break;
        case 0xfe: this.rmw(this.aAbsX(true), (v, w) => { const r = (v + 1) & (w ? 0xffff : 0xff); this.setNZ(r, w); return r; }); break;
        case 0xc6: this.rmw(this.aDP(), (v, w) => { const r = (v - 1) & (w ? 0xffff : 0xff); this.setNZ(r, w); return r; }); break;
        case 0xce: this.rmw(this.aAbs(), (v, w) => { const r = (v - 1) & (w ? 0xffff : 0xff); this.setNZ(r, w); return r; }); break;
        case 0xd6: this.rmw(this.aDPX(), (v, w) => { const r = (v - 1) & (w ? 0xffff : 0xff); this.setNZ(r, w); return r; }); break;
        case 0xde: this.rmw(this.aAbsX(true), (v, w) => { const r = (v - 1) & (w ? 0xffff : 0xff); this.setNZ(r, w); return r; }); break;

        /* ----------------------------------------------------- INC/DEC índices */
        case 0xe8: this.X = this.x ? (this.X + 1) & 0xff : (this.X + 1) & 0xffff; this.setNZ(this.X, !this.x); this.io(); break;
        case 0xc8: this.Y = this.x ? (this.Y + 1) & 0xff : (this.Y + 1) & 0xffff; this.setNZ(this.Y, !this.x); this.io(); break;
        case 0xca: this.X = this.x ? (this.X - 1) & 0xff : (this.X - 1) & 0xffff; this.setNZ(this.X, !this.x); this.io(); break;
        case 0x88: this.Y = this.x ? (this.Y - 1) & 0xff : (this.Y - 1) & 0xffff; this.setNZ(this.Y, !this.x); this.io(); break;

        /* ------------------------------------------------------------- loads */
        case 0xa1: this.ldA(this.readM(this.aIndDPX())); break;
        case 0xa3: this.ldA(this.readM(this.aSR())); break;
        case 0xa5: this.ldA(this.readM(this.aDP())); break;
        case 0xa7: this.ldA(this.readM(this.aLongDP())); break;
        case 0xa9: this.ldA(this.immM()); break;
        case 0xad: this.ldA(this.readM(this.aAbs())); break;
        case 0xaf: this.ldA(this.readM(this.aLong())); break;
        case 0xb1: this.ldA(this.readM(this.aIndDPY(false))); break;
        case 0xb2: this.ldA(this.readM(this.aIndDP())); break;
        case 0xb3: this.ldA(this.readM(this.aSRY())); break;
        case 0xb5: this.ldA(this.readM(this.aDPX())); break;
        case 0xb7: this.ldA(this.readM(this.aLongDPY())); break;
        case 0xb9: this.ldA(this.readM(this.aAbsY(false))); break;
        case 0xbd: this.ldA(this.readM(this.aAbsX(false))); break;
        case 0xbf: this.ldA(this.readM(this.aLongX())); break;

        case 0xa2: this.ldX(this.immX()); break;
        case 0xa6: this.ldX(this.readX(this.aDP())); break;
        case 0xae: this.ldX(this.readX(this.aAbs())); break;
        case 0xb6: this.ldX(this.readX(this.aDPY())); break;
        case 0xbe: this.ldX(this.readX(this.aAbsY(false))); break;

        case 0xa0: this.ldY(this.immX()); break;
        case 0xa4: this.ldY(this.readX(this.aDP())); break;
        case 0xac: this.ldY(this.readX(this.aAbs())); break;
        case 0xb4: this.ldY(this.readX(this.aDPX())); break;
        case 0xbc: this.ldY(this.readX(this.aAbsX(false))); break;

        /* ------------------------------------------------------------ stores */
        case 0x81: this.writeM(this.aIndDPX(), this.A); break;
        case 0x83: this.writeM(this.aSR(), this.A); break;
        case 0x85: this.writeM(this.aDP(), this.A); break;
        case 0x87: this.writeM(this.aLongDP(), this.A); break;
        case 0x8d: this.writeM(this.aAbs(), this.A); break;
        case 0x8f: this.writeM(this.aLong(), this.A); break;
        case 0x91: this.writeM(this.aIndDPY(true), this.A); break;
        case 0x92: this.writeM(this.aIndDP(), this.A); break;
        case 0x93: this.writeM(this.aSRY(), this.A); break;
        case 0x95: this.writeM(this.aDPX(), this.A); break;
        case 0x97: this.writeM(this.aLongDPY(), this.A); break;
        case 0x99: this.writeM(this.aAbsY(true), this.A); break;
        case 0x9d: this.writeM(this.aAbsX(true), this.A); break;
        case 0x9f: this.writeM(this.aLongX(), this.A); break;

        case 0x86: this.writeX(this.aDP(), this.X); break;
        case 0x8e: this.writeX(this.aAbs(), this.X); break;
        case 0x96: this.writeX(this.aDPY(), this.X); break;
        case 0x84: this.writeX(this.aDP(), this.Y); break;
        case 0x8c: this.writeX(this.aAbs(), this.Y); break;
        case 0x94: this.writeX(this.aDPX(), this.Y); break;

        case 0x64: this.writeM(this.aDP(), 0); break;
        case 0x74: this.writeM(this.aDPX(), 0); break;
        case 0x9c: this.writeM(this.aAbs(), 0); break;
        case 0x9e: this.writeM(this.aAbsX(true), 0); break;

        /* ---------------------------------------------------- transferências */
        case 0xaa: this.X = this.x ? this.A & 0xff : this.A & 0xffff; this.setNZ(this.X, !this.x); this.io(); break;
        case 0xa8: this.Y = this.x ? this.A & 0xff : this.A & 0xffff; this.setNZ(this.Y, !this.x); this.io(); break;
        case 0x8a: this.A = this.m ? (this.A & 0xff00) | (this.X & 0xff) : this.X & 0xffff; this.setNZ(this.m ? this.X & 0xff : this.X, !this.m); this.io(); break;
        case 0x98: this.A = this.m ? (this.A & 0xff00) | (this.Y & 0xff) : this.Y & 0xffff; this.setNZ(this.m ? this.Y & 0xff : this.Y, !this.m); this.io(); break;
        case 0x9b: this.Y = this.x ? this.X & 0xff : this.X & 0xffff; this.setNZ(this.Y, !this.x); this.io(); break; // TXY
        case 0xbb: this.X = this.x ? this.Y & 0xff : this.Y & 0xffff; this.setNZ(this.X, !this.x); this.io(); break; // TYX
        case 0xba: this.X = this.x ? this.S & 0xff : this.S & 0xffff; this.setNZ(this.X, !this.x); this.io(); break; // TSX
        case 0x9a: this.S = this.e ? 0x0100 | (this.X & 0xff) : this.X & 0xffff; this.io(); break;                  // TXS
        case 0x5b: this.D = this.A & 0xffff; this.setNZ16(this.D); this.io(); break;                                 // TCD
        case 0x7b: this.A = this.D & 0xffff; this.setNZ16(this.A); this.io(); break;                                 // TDC
        case 0x1b: this.S = this.e ? 0x0100 | (this.A & 0xff) : this.A & 0xffff; this.io(); break;                   // TCS
        case 0x3b: this.A = this.S & 0xffff; this.setNZ16(this.A); this.io(); break;                                 // TSC

        /* ------------------------------------------------------ pilha explícita */
        case 0x48: this.io(); if (this.m) this.push8(this.A); else this.push16(this.A); break;               // PHA
        case 0x68: this.io(2); if (this.m) { const v = this.pull8(); this.A = (this.A & 0xff00) | v; this.setNZ8(v); } else { this.A = this.pull16(); this.setNZ16(this.A); } break; // PLA
        case 0xda: this.io(); if (this.x) this.push8(this.X); else this.push16(this.X); break;               // PHX
        case 0xfa: this.io(2); if (this.x) { this.X = this.pull8(); this.setNZ8(this.X); } else { this.X = this.pull16(); this.setNZ16(this.X); } break; // PLX
        case 0x5a: this.io(); if (this.x) this.push8(this.Y); else this.push16(this.Y); break;               // PHY
        case 0x7a: this.io(2); if (this.x) { this.Y = this.pull8(); this.setNZ8(this.Y); } else { this.Y = this.pull16(); this.setNZ16(this.Y); } break; // PLY
        case 0x08: this.io(); this.push8(this.P); break;                                                     // PHP
        case 0x28: this.io(2); this.P = this.pull8(); break;                                                 // PLP
        case 0x8b: this.io(); this.push8(this.DB); break;                                                    // PHB
        case 0xab: this.io(2); this.DB = this.pull8(); this.setNZ8(this.DB); break;                           // PLB
        case 0x0b: this.io(); this.push16(this.D); break;                                                    // PHD
        case 0x2b: this.io(2); this.D = this.pull16(); this.setNZ16(this.D); break;                           // PLD
        case 0x4b: this.io(); this.push8(this.PB); break;                                                    // PHK
        case 0xf4: this.push16(this.fetch16()); break;                                                       // PEA
        case 0xd4: this.push16(this.read16dp(this.aDP())); break;                                            // PEI
        case 0x62: { const off = (this.fetch16() << 16) >> 16; this.io(); this.push16((this.PC + off) & 0xffff); break; } // PER

        /* -------------------------------------------------------- saltos/subs */
        case 0x4c: this.PC = this.fetch16(); break;                                                          // JMP abs
        case 0x5c: { const lo = this.fetch16(); const bank = this.fetch8(); this.PB = bank; this.PC = lo; break; } // JML long
        case 0x6c: { const ptr = this.fetch16(); this.PC = this.read16dp(ptr); break; }                       // JMP (abs)
        case 0x7c: { const ptr = (this.fetch16() + this.X) & 0xffff; this.io(); this.PC = this.read16((this.PB << 16) | ptr); break; } // JMP (abs,x)
        case 0xdc: { const ptr = this.fetch16(); this.PC = this.read16dp(ptr); this.PB = this.read8((ptr + 2) & 0xffff); break; }      // JML [abs]
        case 0x20: { const target = this.fetch16(); this.io(); this.push16((this.PC - 1) & 0xffff); this.PC = target; break; }         // JSR abs
        case 0xfc: { const lo = this.fetch8(); this.push16(this.PC); const hi = this.fetch8();
                     const ptr = ((lo | (hi << 8)) + this.X) & 0xffff; this.io(); this.PC = this.read16((this.PB << 16) | ptr); break; } // JSR (abs,x)
        case 0x22: { const lo = this.fetch16(); const bank = this.fetch8(); this.push8(this.PB); this.io();
                     this.push16((this.PC - 1) & 0xffff); this.PB = bank; this.PC = lo; break; }              // JSL long
        case 0x60: this.io(3); this.PC = (this.pull16() + 1) & 0xffff; break;                                 // RTS
        case 0x6b: this.io(2); this.PC = (this.pull16() + 1) & 0xffff; this.PB = this.pull8(); break;          // RTL
        case 0x40: this.io(2); this.P = this.pull8(); this.PC = this.pull16(); if (!this.e) this.PB = this.pull8(); break; // RTI

        /* ------------------------------------------------------------ branches */
        case 0x10: this.branch(this.n === 0); break;  // BPL
        case 0x30: this.branch(this.n === 1); break;  // BMI
        case 0x50: this.branch(this.v === 0); break;  // BVC
        case 0x70: this.branch(this.v === 1); break;  // BVS
        case 0x90: this.branch(this.c === 0); break;  // BCC
        case 0xb0: this.branch(this.c === 1); break;  // BCS
        case 0xd0: this.branch(this.z === 0); break;  // BNE
        case 0xf0: this.branch(this.z === 1); break;  // BEQ
        case 0x80: this.branch(true); break;          // BRA
        case 0x82: { const off = (this.fetch16() << 16) >> 16; this.io(); this.PC = (this.PC + off) & 0xffff; break; } // BRL

        /* --------------------------------------------------------- flags/misc */
        case 0x18: this.c = 0; this.io(); break;      // CLC
        case 0x38: this.c = 1; this.io(); break;      // SEC
        case 0x58: this.i = 0; this.io(); break;      // CLI
        case 0x78: this.i = 1; this.io(); break;      // SEI
        case 0xb8: this.v = 0; this.io(); break;      // CLV
        case 0xd8: this.d = 0; this.io(); break;      // CLD
        case 0xf8: this.d = 1; this.io(); break;      // SED
        case 0xc2: { const mask = this.fetch8(); this.P = this.P & ~mask; this.io(); break; } // REP
        case 0xe2: { const mask = this.fetch8(); this.P = this.P | mask; this.io(); break; }  // SEP
        case 0xfb: { // XCE
          const carry = this.c;
          this.c = this.e;
          this.e = carry;
          if (this.e) { this.m = 1; this.x = 1; this.X &= 0xff; this.Y &= 0xff; this.S = 0x0100 | (this.S & 0xff); }
          this.io();
          break;
        }
        case 0xeb: { // XBA
          this.A = ((this.A << 8) | (this.A >> 8)) & 0xffff;
          this.setNZ8(this.A & 0xff);
          this.io(2);
          break;
        }
        case 0xea: this.io(); break;                  // NOP
        case 0x42: this.fetch8(); this.io(); break;   // WDM (reservado, consome operando)
        case 0xcb: this.waiting = true; this.io(2); break;  // WAI
        case 0xdb: this.stopped = true; this.io(2); break;  // STP

        case 0x00: this.fetch8(); this.interrupt(this.e ? VEC_EMU_IRQ : VEC_NATIVE_BRK, true); break;  // BRK
        case 0x02: this.fetch8(); this.interrupt(this.e ? VEC_EMU_COP : VEC_NATIVE_COP, true); break;  // COP

        /* ------------------------------------------------------ block moves */
        case 0x54: case 0x44: { // MVN / MVP
          const dstBank = this.fetch8();
          const srcBank = this.fetch8();
          this.DB = dstBank;
          const v = this.read8((srcBank << 16) | (this.X & 0xffff));
          this.write8((dstBank << 16) | (this.Y & 0xffff), v);
          const dir = op === 0x54 ? 1 : -1;
          if (this.x) {
            this.X = (this.X + dir) & 0xff;
            this.Y = (this.Y + dir) & 0xff;
          } else {
            this.X = (this.X + dir) & 0xffff;
            this.Y = (this.Y + dir) & 0xffff;
          }
          this.A = (this.A - 1) & 0xffff;
          this.io(2);
          if (this.A !== 0xffff) this.PC = (this.PC - 3) & 0xffff; // repete a instrução
          break;
        }

        default:
          // Nenhum opcode do 65816 fica de fora; se chegar aqui é corrupção de PC.
          this.io();
          break;
      }
    }

    ldA(v) {
      if (this.m) { this.A = (this.A & 0xff00) | (v & 0xff); this.setNZ8(v); }
      else { this.A = v & 0xffff; this.setNZ16(v); }
    }
    ldX(v) { this.X = this.x ? v & 0xff : v & 0xffff; this.setNZ(this.X, !this.x); }
    ldY(v) { this.Y = this.x ? v & 0xff : v & 0xffff; this.setNZ(this.Y, !this.x); }

    saveState() {
      return {
        A: this.A, X: this.X, Y: this.Y, S: this.S, D: this.D, DB: this.DB,
        PB: this.PB, PC: this.PC, P: this.P, e: this.e, cycles: this.cycles,
        stopped: this.stopped, waiting: this.waiting,
        nmiPending: this.nmiPending, irqPending: this.irqPending,
      };
    }
    loadState(s) {
      this.A = s.A; this.X = s.X; this.Y = s.Y; this.S = s.S; this.D = s.D;
      this.DB = s.DB; this.PB = s.PB; this.PC = s.PC;
      this.e = s.e; this.P = s.P;
      this.cycles = s.cycles; this.stopped = s.stopped; this.waiting = s.waiting;
      this.nmiPending = s.nmiPending; this.irqPending = s.irqPending;
    }
  }

  SNES.CPU = CPU;
})(typeof window !== 'undefined' ? window : globalThis);
