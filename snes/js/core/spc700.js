/* =========================================================================
   spc700.js — Sony SPC700 (processador de som) + memória do APU
   Inclui a IPL ROM de 64 bytes, os três timers e as portas $2140-$2143 que
   fazem o handshake com a CPU principal.
   ========================================================================= */
(function (global) {
  'use strict';
  const SNES = (global.SNES = global.SNES || {});

  /* IPL ROM: rotina de boot que recebe o programa de som enviado pela CPU. */
  const IPL_ROM = new Uint8Array([
    0xcd, 0xef, 0xbd, 0xe8, 0x00, 0xc6, 0x1d, 0xd0, 0xfc, 0x8f, 0xaa, 0xf4, 0x8f, 0xbb, 0xf5, 0x78,
    0xcc, 0xf4, 0xd0, 0xfb, 0x2f, 0x19, 0xeb, 0xf4, 0xd0, 0xfc, 0x7e, 0xf4, 0xd0, 0x0b, 0xe4, 0xf5,
    0xcb, 0xf4, 0xd7, 0x00, 0xfc, 0xd0, 0xf3, 0xab, 0x01, 0x10, 0xef, 0x7e, 0xf4, 0x10, 0xeb, 0xba,
    0xf6, 0xda, 0x00, 0xba, 0xf4, 0xc4, 0xf4, 0xdd, 0x5d, 0xd0, 0xdb, 0x1f, 0x00, 0x00, 0xc0, 0xff,
  ]);

  const CYCLES = new Uint8Array([
    2, 8, 4, 5, 3, 4, 3, 6, 2, 6, 5, 4, 5, 4, 6, 8,
    2, 8, 4, 5, 4, 5, 5, 6, 5, 5, 6, 5, 2, 2, 4, 6,
    2, 8, 4, 5, 3, 4, 3, 6, 2, 6, 5, 4, 5, 4, 5, 4,
    2, 8, 4, 5, 4, 5, 5, 6, 5, 5, 6, 5, 2, 2, 3, 8,
    2, 8, 4, 5, 3, 4, 3, 6, 2, 6, 4, 4, 5, 4, 6, 6,
    2, 8, 4, 5, 4, 5, 5, 6, 5, 5, 4, 5, 2, 2, 4, 3,
    2, 8, 4, 5, 3, 4, 3, 6, 2, 6, 4, 4, 5, 4, 5, 5,
    2, 8, 4, 5, 4, 5, 5, 6, 5, 5, 5, 5, 2, 2, 3, 6,
    2, 8, 4, 5, 3, 4, 3, 6, 2, 6, 5, 4, 5, 2, 4, 5,
    2, 8, 4, 5, 4, 5, 5, 6, 5, 5, 5, 5, 2, 2, 12, 5,
    3, 8, 4, 5, 3, 4, 3, 6, 2, 6, 4, 4, 5, 2, 4, 4,
    2, 8, 4, 5, 4, 5, 5, 6, 5, 5, 5, 5, 2, 2, 3, 4,
    3, 8, 4, 5, 4, 5, 4, 7, 2, 5, 6, 4, 5, 2, 4, 9,
    2, 8, 4, 5, 5, 6, 6, 7, 4, 5, 5, 5, 2, 2, 6, 3,
    2, 8, 4, 5, 3, 4, 3, 6, 2, 4, 5, 3, 4, 3, 4, 0,
    2, 8, 4, 5, 4, 5, 5, 6, 3, 4, 5, 4, 2, 2, 4, 0,
  ]);

  class SPC700 {
    constructor(dsp) {
      this.ram = new Uint8Array(0x10000);
      this.dsp = dsp;
      this.reset();
    }

    reset() {
      this.A = 0; this.X = 0; this.Y = 0; this.SP = 0xef; this.PC = 0xffc0;
      this.n = 0; this.v = 0; this.p = 0; this.b = 0;
      this.h = 0; this.i = 0; this.z = 0; this.c = 0;
      this.cycles = 0;
      this.stopped = false;

      this.ram.fill(0);
      this.iplEnabled = true;
      this.dspAddr = 0;
      this.control = 0xb0;

      this.portsIn = new Uint8Array(4);   // CPU -> APU ($2140-$2143 escritos)
      this.portsOut = new Uint8Array(4);  // APU -> CPU

      this.timerTarget = new Uint8Array(3);
      this.timerCounter = new Uint8Array(3);
      this.timerOut = new Uint8Array(3);
      this.timerEnabled = [false, false, false];
      this.timerTick = [0, 0, 0];
      if (this.dsp) this.dsp.reset();
    }

    get PSW() {
      return (this.n << 7) | (this.v << 6) | (this.p << 5) | (this.b << 4) |
             (this.h << 3) | (this.i << 2) | (this.z << 1) | this.c;
    }
    set PSW(v) {
      this.n = (v >> 7) & 1; this.v = (v >> 6) & 1; this.p = (v >> 5) & 1;
      this.b = (v >> 4) & 1; this.h = (v >> 3) & 1; this.i = (v >> 2) & 1;
      this.z = (v >> 1) & 1; this.c = v & 1;
    }
    get dp() { return this.p ? 0x100 : 0x000; }

    /* ---------------------------------------------------------- memória */
    read(addr) {
      addr &= 0xffff;
      if (addr >= 0x00f0 && addr <= 0x00ff) {
        switch (addr) {
          case 0xf0: return 0;
          case 0xf1: return 0;
          case 0xf2: return this.dspAddr;
          case 0xf3: return this.dsp ? this.dsp.read(this.dspAddr & 0x7f) : 0;
          case 0xf4: case 0xf5: case 0xf6: case 0xf7:
            return this.portsIn[addr - 0xf4];
          case 0xf8: case 0xf9: return this.ram[addr];
          case 0xfd: case 0xfe: case 0xff: {
            const t = addr - 0xfd;
            const v = this.timerOut[t] & 0x0f;
            this.timerOut[t] = 0;
            return v;
          }
          default: return 0;
        }
      }
      if (addr >= 0xffc0 && this.iplEnabled) return IPL_ROM[addr - 0xffc0];
      return this.ram[addr];
    }

    write(addr, val) {
      addr &= 0xffff; val &= 0xff;
      if (addr >= 0x00f0 && addr <= 0x00ff) {
        switch (addr) {
          case 0xf1: {
            this.control = val;
            for (let t = 0; t < 3; t++) {
              const on = (val & (1 << t)) !== 0;
              if (on && !this.timerEnabled[t]) {
                this.timerCounter[t] = 0;
                this.timerOut[t] = 0;
                this.timerTick[t] = 0;
              }
              this.timerEnabled[t] = on;
            }
            if (val & 0x10) { this.portsIn[0] = 0; this.portsIn[1] = 0; }
            if (val & 0x20) { this.portsIn[2] = 0; this.portsIn[3] = 0; }
            this.iplEnabled = (val & 0x80) !== 0;
            return;
          }
          case 0xf2: this.dspAddr = val; return;
          case 0xf3: if (this.dsp && !(this.dspAddr & 0x80)) this.dsp.write(this.dspAddr & 0x7f, val); return;
          case 0xf4: case 0xf5: case 0xf6: case 0xf7:
            this.portsOut[addr - 0xf4] = val;
            return;
          case 0xf8: case 0xf9: this.ram[addr] = val; return;
          case 0xfa: case 0xfb: case 0xfc:
            this.timerTarget[addr - 0xfa] = val;
            return;
          default: return;
        }
      }
      this.ram[addr] = val;
    }

    /* Os timers 0 e 1 contam a 8 kHz, o timer 2 a 64 kHz. */
    tickTimers(cycles) {
      for (let t = 0; t < 3; t++) {
        if (!this.timerEnabled[t]) continue;
        const divider = t === 2 ? 16 : 128; // ciclos de 1,024 MHz por passo
        this.timerTick[t] += cycles;
        while (this.timerTick[t] >= divider) {
          this.timerTick[t] -= divider;
          this.timerCounter[t] = (this.timerCounter[t] + 1) & 0xff;
          const target = this.timerTarget[t] === 0 ? 256 : this.timerTarget[t];
          if (this.timerCounter[t] === (target & 0xff)) {
            this.timerCounter[t] = 0;
            this.timerOut[t] = (this.timerOut[t] + 1) & 0x0f;
          }
        }
      }
    }

    /* ------------------------------------------------------- utilidades */
    fetch() { const v = this.read(this.PC); this.PC = (this.PC + 1) & 0xffff; return v; }
    fetch16() { return this.fetch() | (this.fetch() << 8); }
    push(v) { this.write(0x0100 | this.SP, v); this.SP = (this.SP - 1) & 0xff; }
    pop() { this.SP = (this.SP + 1) & 0xff; return this.read(0x0100 | this.SP); }
    setNZ(v) { this.n = (v >> 7) & 1; this.z = (v & 0xff) === 0 ? 1 : 0; }

    dpAddr(offset) { return (this.dp | (offset & 0xff)) & 0xffff; }
    readDP(offset) { return this.read(this.dpAddr(offset)); }
    writeDP(offset, v) { this.write(this.dpAddr(offset), v); }

    /* --------------------------------------------------------- operações */
    opADC(a, b) {
      const r = a + b + this.c;
      this.v = (~(a ^ b) & (a ^ r) & 0x80) ? 1 : 0;
      this.h = ((a ^ b ^ r) & 0x10) ? 1 : 0;
      this.c = r > 0xff ? 1 : 0;
      const res = r & 0xff;
      this.setNZ(res);
      return res;
    }
    opSBC(a, b) { return this.opADC(a, (~b) & 0xff); }
    opCMP(a, b) {
      const r = a - b;
      this.c = r >= 0 ? 1 : 0;
      this.setNZ(r & 0xff);
      return a;
    }
    opAND(a, b) { const r = a & b; this.setNZ(r); return r; }
    opOR(a, b) { const r = a | b; this.setNZ(r); return r; }
    opEOR(a, b) { const r = a ^ b; this.setNZ(r); return r; }
    opASL(v) { this.c = (v >> 7) & 1; const r = (v << 1) & 0xff; this.setNZ(r); return r; }
    opLSR(v) { this.c = v & 1; const r = v >> 1; this.setNZ(r); return r; }
    opROL(v) { const cy = this.c; this.c = (v >> 7) & 1; const r = ((v << 1) | cy) & 0xff; this.setNZ(r); return r; }
    opROR(v) { const cy = this.c; this.c = v & 1; const r = (v >> 1) | (cy << 7); this.setNZ(r); return r; }
    opINC(v) { const r = (v + 1) & 0xff; this.setNZ(r); return r; }
    opDEC(v) { const r = (v - 1) & 0xff; this.setNZ(r); return r; }

    branch(cond) {
      const off = (this.fetch() << 24) >> 24;
      if (cond) { this.PC = (this.PC + off) & 0xffff; this.cycles += 2; }
    }

    /* Endereço absoluto com bit: aaaaaaaaaaaaabbb (13 bits + 3 de bit). */
    memBit() {
      const v = this.fetch16();
      return { addr: v & 0x1fff, bit: (v >> 13) & 7 };
    }

    step() {
      if (this.stopped) { this.cycles += 1; return 1; }
      const start = this.cycles;
      const op = this.fetch();
      this.cycles += CYCLES[op];
      this.execute(op);
      const used = this.cycles - start;
      this.tickTimers(used);
      return used;
    }

    execute(op) {
      switch (op) {
        case 0x00: break;                                            // NOP
        case 0x01: case 0x11: case 0x21: case 0x31: case 0x41: case 0x51:
        case 0x61: case 0x71: case 0x81: case 0x91: case 0xa1: case 0xb1:
        case 0xc1: case 0xd1: case 0xe1: case 0xf1: {                // TCALL n
          const n = op >> 4;
          this.push((this.PC >> 8) & 0xff); this.push(this.PC & 0xff);
          const vector = 0xffde - n * 2;
          this.PC = this.read(vector) | (this.read(vector + 1) << 8);
          break;
        }
        case 0x02: case 0x22: case 0x42: case 0x62:
        case 0x82: case 0xa2: case 0xc2: case 0xe2: {                // SET1 dp.b
          const bit = op >> 5;
          const a = this.dpAddr(this.fetch());
          this.write(a, this.read(a) | (1 << bit));
          break;
        }
        case 0x12: case 0x32: case 0x52: case 0x72:
        case 0x92: case 0xb2: case 0xd2: case 0xf2: {                // CLR1 dp.b
          const bit = op >> 5;
          const a = this.dpAddr(this.fetch());
          this.write(a, this.read(a) & ~(1 << bit));
          break;
        }
        case 0x03: case 0x23: case 0x43: case 0x63:
        case 0x83: case 0xa3: case 0xc3: case 0xe3: {                // BBS dp.b, rel
          const bit = op >> 5;
          const v = this.readDP(this.fetch());
          this.branch((v & (1 << bit)) !== 0);
          break;
        }
        case 0x13: case 0x33: case 0x53: case 0x73:
        case 0x93: case 0xb3: case 0xd3: case 0xf3: {                // BBC dp.b, rel
          const bit = op >> 5;
          const v = this.readDP(this.fetch());
          this.branch((v & (1 << bit)) === 0);
          break;
        }

        /* ----------------------------------------------------- ALU com A */
        case 0x04: this.A = this.opOR(this.A, this.readDP(this.fetch())); break;
        case 0x05: this.A = this.opOR(this.A, this.read(this.fetch16())); break;
        case 0x06: this.A = this.opOR(this.A, this.readDP(this.X)); break;
        case 0x07: this.A = this.opOR(this.A, this.read(this.indX())); break;
        case 0x08: this.A = this.opOR(this.A, this.fetch()); break;
        case 0x14: this.A = this.opOR(this.A, this.readDP(this.fetch() + this.X)); break;
        case 0x15: this.A = this.opOR(this.A, this.read((this.fetch16() + this.X) & 0xffff)); break;
        case 0x16: this.A = this.opOR(this.A, this.read((this.fetch16() + this.Y) & 0xffff)); break;
        case 0x17: this.A = this.opOR(this.A, this.read(this.indY())); break;

        case 0x24: this.A = this.opAND(this.A, this.readDP(this.fetch())); break;
        case 0x25: this.A = this.opAND(this.A, this.read(this.fetch16())); break;
        case 0x26: this.A = this.opAND(this.A, this.readDP(this.X)); break;
        case 0x27: this.A = this.opAND(this.A, this.read(this.indX())); break;
        case 0x28: this.A = this.opAND(this.A, this.fetch()); break;
        case 0x34: this.A = this.opAND(this.A, this.readDP(this.fetch() + this.X)); break;
        case 0x35: this.A = this.opAND(this.A, this.read((this.fetch16() + this.X) & 0xffff)); break;
        case 0x36: this.A = this.opAND(this.A, this.read((this.fetch16() + this.Y) & 0xffff)); break;
        case 0x37: this.A = this.opAND(this.A, this.read(this.indY())); break;

        case 0x44: this.A = this.opEOR(this.A, this.readDP(this.fetch())); break;
        case 0x45: this.A = this.opEOR(this.A, this.read(this.fetch16())); break;
        case 0x46: this.A = this.opEOR(this.A, this.readDP(this.X)); break;
        case 0x47: this.A = this.opEOR(this.A, this.read(this.indX())); break;
        case 0x48: this.A = this.opEOR(this.A, this.fetch()); break;
        case 0x54: this.A = this.opEOR(this.A, this.readDP(this.fetch() + this.X)); break;
        case 0x55: this.A = this.opEOR(this.A, this.read((this.fetch16() + this.X) & 0xffff)); break;
        case 0x56: this.A = this.opEOR(this.A, this.read((this.fetch16() + this.Y) & 0xffff)); break;
        case 0x57: this.A = this.opEOR(this.A, this.read(this.indY())); break;

        case 0x64: this.opCMP(this.A, this.readDP(this.fetch())); break;
        case 0x65: this.opCMP(this.A, this.read(this.fetch16())); break;
        case 0x66: this.opCMP(this.A, this.readDP(this.X)); break;
        case 0x67: this.opCMP(this.A, this.read(this.indX())); break;
        case 0x68: this.opCMP(this.A, this.fetch()); break;
        case 0x74: this.opCMP(this.A, this.readDP(this.fetch() + this.X)); break;
        case 0x75: this.opCMP(this.A, this.read((this.fetch16() + this.X) & 0xffff)); break;
        case 0x76: this.opCMP(this.A, this.read((this.fetch16() + this.Y) & 0xffff)); break;
        case 0x77: this.opCMP(this.A, this.read(this.indY())); break;

        case 0x84: this.A = this.opADC(this.A, this.readDP(this.fetch())); break;
        case 0x85: this.A = this.opADC(this.A, this.read(this.fetch16())); break;
        case 0x86: this.A = this.opADC(this.A, this.readDP(this.X)); break;
        case 0x87: this.A = this.opADC(this.A, this.read(this.indX())); break;
        case 0x88: this.A = this.opADC(this.A, this.fetch()); break;
        case 0x94: this.A = this.opADC(this.A, this.readDP(this.fetch() + this.X)); break;
        case 0x95: this.A = this.opADC(this.A, this.read((this.fetch16() + this.X) & 0xffff)); break;
        case 0x96: this.A = this.opADC(this.A, this.read((this.fetch16() + this.Y) & 0xffff)); break;
        case 0x97: this.A = this.opADC(this.A, this.read(this.indY())); break;

        case 0xa4: this.A = this.opSBC(this.A, this.readDP(this.fetch())); break;
        case 0xa5: this.A = this.opSBC(this.A, this.read(this.fetch16())); break;
        case 0xa6: this.A = this.opSBC(this.A, this.readDP(this.X)); break;
        case 0xa7: this.A = this.opSBC(this.A, this.read(this.indX())); break;
        case 0xa8: this.A = this.opSBC(this.A, this.fetch()); break;
        case 0xb4: this.A = this.opSBC(this.A, this.readDP(this.fetch() + this.X)); break;
        case 0xb5: this.A = this.opSBC(this.A, this.read((this.fetch16() + this.X) & 0xffff)); break;
        case 0xb6: this.A = this.opSBC(this.A, this.read((this.fetch16() + this.Y) & 0xffff)); break;
        case 0xb7: this.A = this.opSBC(this.A, this.read(this.indY())); break;

        /* ------------------------------------------- ALU memória a memória */
        case 0x09: this.aluDpDp(this.opOR); break;
        case 0x29: this.aluDpDp(this.opAND); break;
        case 0x49: this.aluDpDp(this.opEOR); break;
        case 0x69: this.cmpDpDp(); break;
        case 0x89: this.aluDpDp(this.opADC); break;
        case 0xa9: this.aluDpDp(this.opSBC); break;
        case 0x18: this.aluDpImm(this.opOR); break;
        case 0x38: this.aluDpImm(this.opAND); break;
        case 0x58: this.aluDpImm(this.opEOR); break;
        case 0x78: { const imm = this.fetch(); const a = this.dpAddr(this.fetch()); this.opCMP(this.read(a), imm); break; }
        case 0x98: this.aluDpImm(this.opADC); break;
        case 0xb8: this.aluDpImm(this.opSBC); break;
        case 0x19: this.aluIndInd(this.opOR); break;
        case 0x39: this.aluIndInd(this.opAND); break;
        case 0x59: this.aluIndInd(this.opEOR); break;
        case 0x79: this.opCMP(this.readDP(this.X), this.readDP(this.Y)); break;
        case 0x99: this.aluIndInd(this.opADC); break;
        case 0xb9: this.aluIndInd(this.opSBC); break;

        /* ------------------------------------------------ deslocamentos */
        case 0x0b: this.rmwDP(this.opASL); break;
        case 0x0c: this.rmwAbs(this.opASL); break;
        case 0x1b: this.rmwDPX(this.opASL); break;
        case 0x1c: this.A = this.opASL(this.A); break;
        case 0x2b: this.rmwDP(this.opROL); break;
        case 0x2c: this.rmwAbs(this.opROL); break;
        case 0x3b: this.rmwDPX(this.opROL); break;
        case 0x3c: this.A = this.opROL(this.A); break;
        case 0x4b: this.rmwDP(this.opLSR); break;
        case 0x4c: this.rmwAbs(this.opLSR); break;
        case 0x5b: this.rmwDPX(this.opLSR); break;
        case 0x5c: this.A = this.opLSR(this.A); break;
        case 0x6b: this.rmwDP(this.opROR); break;
        case 0x6c: this.rmwAbs(this.opROR); break;
        case 0x7b: this.rmwDPX(this.opROR); break;
        case 0x7c: this.A = this.opROR(this.A); break;
        case 0x8b: this.rmwDP(this.opDEC); break;
        case 0x8c: this.rmwAbs(this.opDEC); break;
        case 0x9b: this.rmwDPX(this.opDEC); break;
        case 0x9c: this.A = this.opDEC(this.A); break;
        case 0xab: this.rmwDP(this.opINC); break;
        case 0xac: this.rmwAbs(this.opINC); break;
        case 0xbb: this.rmwDPX(this.opINC); break;
        case 0xbc: this.A = this.opINC(this.A); break;
        case 0x1d: this.X = this.opDEC(this.X); break;
        case 0x3d: this.X = this.opINC(this.X); break;
        case 0xdc: this.Y = this.opDEC(this.Y); break;
        case 0xfc: this.Y = this.opINC(this.Y); break;

        /* ------------------------------------------------- 16 bits (YA) */
        case 0x1a: { // DECW dp
          const a = this.dpAddr(this.fetch());
          let v = (this.read(a) | (this.read((a + 1) & 0xffff) << 8)) - 1;
          v &= 0xffff;
          this.write(a, v & 0xff); this.write((a + 1) & 0xffff, v >> 8);
          this.n = (v >> 15) & 1; this.z = v === 0 ? 1 : 0;
          break;
        }
        case 0x3a: { // INCW dp
          const a = this.dpAddr(this.fetch());
          let v = (this.read(a) | (this.read((a + 1) & 0xffff) << 8)) + 1;
          v &= 0xffff;
          this.write(a, v & 0xff); this.write((a + 1) & 0xffff, v >> 8);
          this.n = (v >> 15) & 1; this.z = v === 0 ? 1 : 0;
          break;
        }
        case 0x5a: { // CMPW YA, dp
          const a = this.dpAddr(this.fetch());
          const v = this.read(a) | (this.read((a + 1) & 0xffff) << 8);
          const ya = this.A | (this.Y << 8);
          const r = ya - v;
          this.c = r >= 0 ? 1 : 0;
          this.n = (r >> 15) & 1; this.z = (r & 0xffff) === 0 ? 1 : 0;
          break;
        }
        case 0x7a: { // ADDW YA, dp
          const a = this.dpAddr(this.fetch());
          const v = this.read(a) | (this.read((a + 1) & 0xffff) << 8);
          const ya = this.A | (this.Y << 8);
          const r = ya + v;
          this.v = (~(ya ^ v) & (ya ^ r) & 0x8000) ? 1 : 0;
          this.h = ((ya ^ v ^ r) & 0x1000) ? 1 : 0;
          this.c = r > 0xffff ? 1 : 0;
          this.A = r & 0xff; this.Y = (r >> 8) & 0xff;
          this.n = (r >> 15) & 1; this.z = (r & 0xffff) === 0 ? 1 : 0;
          break;
        }
        case 0x9a: { // SUBW YA, dp
          const a = this.dpAddr(this.fetch());
          const v = this.read(a) | (this.read((a + 1) & 0xffff) << 8);
          const ya = this.A | (this.Y << 8);
          const r = ya - v;
          this.v = ((ya ^ v) & (ya ^ r) & 0x8000) ? 1 : 0;
          this.h = ((ya ^ v ^ r) & 0x1000) ? 0 : 1;
          this.c = r >= 0 ? 1 : 0;
          this.A = r & 0xff; this.Y = (r >> 8) & 0xff;
          this.n = (r >> 15) & 1; this.z = (r & 0xffff) === 0 ? 1 : 0;
          break;
        }
        case 0xba: { // MOVW YA, dp
          const a = this.dpAddr(this.fetch());
          this.A = this.read(a);
          this.Y = this.read((a + 1) & 0xffff);
          const v = this.A | (this.Y << 8);
          this.n = (v >> 15) & 1; this.z = v === 0 ? 1 : 0;
          break;
        }
        case 0xda: { // MOVW dp, YA
          const a = this.dpAddr(this.fetch());
          this.write(a, this.A);
          this.write((a + 1) & 0xffff, this.Y);
          break;
        }

        /* ---------------------------------------------------- transferências */
        case 0x5d: this.X = this.A; this.setNZ(this.X); break;      // MOV X,A
        case 0x7d: this.A = this.X; this.setNZ(this.A); break;      // MOV A,X
        case 0x9d: this.X = this.SP; this.setNZ(this.X); break;     // MOV X,SP
        case 0xbd: this.SP = this.X; break;                          // MOV SP,X
        case 0xdd: this.A = this.Y; this.setNZ(this.A); break;      // MOV A,Y
        case 0xfd: this.Y = this.A; this.setNZ(this.Y); break;      // MOV Y,A

        case 0x8d: this.Y = this.fetch(); this.setNZ(this.Y); break;
        case 0xcd: this.X = this.fetch(); this.setNZ(this.X); break;
        case 0xe8: this.A = this.fetch(); this.setNZ(this.A); break;
        case 0xe4: this.A = this.readDP(this.fetch()); this.setNZ(this.A); break;
        case 0xe5: this.A = this.read(this.fetch16()); this.setNZ(this.A); break;
        case 0xe6: this.A = this.readDP(this.X); this.setNZ(this.A); break;
        case 0xe7: this.A = this.read(this.indX()); this.setNZ(this.A); break;
        case 0xf4: this.A = this.readDP(this.fetch() + this.X); this.setNZ(this.A); break;
        case 0xf5: this.A = this.read((this.fetch16() + this.X) & 0xffff); this.setNZ(this.A); break;
        case 0xf6: this.A = this.read((this.fetch16() + this.Y) & 0xffff); this.setNZ(this.A); break;
        case 0xf7: this.A = this.read(this.indY()); this.setNZ(this.A); break;
        case 0xbf: this.A = this.readDP(this.X); this.X = (this.X + 1) & 0xff; this.setNZ(this.A); break; // MOV A,(X)+
        case 0xe9: this.X = this.read(this.fetch16()); this.setNZ(this.X); break;
        case 0xf8: this.X = this.readDP(this.fetch()); this.setNZ(this.X); break;
        case 0xf9: this.X = this.readDP(this.fetch() + this.Y); this.setNZ(this.X); break;
        case 0xeb: this.Y = this.readDP(this.fetch()); this.setNZ(this.Y); break;
        case 0xec: this.Y = this.read(this.fetch16()); this.setNZ(this.Y); break;
        case 0xfb: this.Y = this.readDP(this.fetch() + this.X); this.setNZ(this.Y); break;

        case 0xc4: this.writeDP(this.fetch(), this.A); break;
        case 0xc5: this.write(this.fetch16(), this.A); break;
        case 0xc6: this.writeDP(this.X, this.A); break;
        case 0xc7: this.write(this.indX(), this.A); break;
        case 0xd4: this.writeDP(this.fetch() + this.X, this.A); break;
        case 0xd5: this.write((this.fetch16() + this.X) & 0xffff, this.A); break;
        case 0xd6: this.write((this.fetch16() + this.Y) & 0xffff, this.A); break;
        case 0xd7: this.write(this.indY(), this.A); break;
        case 0xaf: this.writeDP(this.X, this.A); this.X = (this.X + 1) & 0xff; break; // MOV (X)+,A
        case 0xc9: this.write(this.fetch16(), this.X); break;
        case 0xd8: this.writeDP(this.fetch(), this.X); break;
        case 0xd9: this.writeDP(this.fetch() + this.Y, this.X); break;
        case 0xcb: this.writeDP(this.fetch(), this.Y); break;
        case 0xcc: this.write(this.fetch16(), this.Y); break;
        case 0xdb: this.writeDP(this.fetch() + this.X, this.Y); break;
        case 0x8f: { const v = this.fetch(); this.writeDP(this.fetch(), v); break; } // MOV dp,#imm
        case 0xfa: { const src = this.dpAddr(this.fetch()); const dst = this.dpAddr(this.fetch());
                     this.write(dst, this.read(src)); break; }                        // MOV dp,dp

        /* ------------------------------------------------------- comparações */
        case 0xc8: this.opCMP(this.X, this.fetch()); break;
        case 0x3e: this.opCMP(this.X, this.readDP(this.fetch())); break;
        case 0x1e: this.opCMP(this.X, this.read(this.fetch16())); break;
        case 0xad: this.opCMP(this.Y, this.fetch()); break;
        case 0x7e: this.opCMP(this.Y, this.readDP(this.fetch())); break;
        case 0x5e: this.opCMP(this.Y, this.read(this.fetch16())); break;

        /* -------------------------------------------------------- pilha */
        case 0x0d: this.push(this.PSW); break;
        case 0x2d: this.push(this.A); break;
        case 0x4d: this.push(this.X); break;
        case 0x6d: this.push(this.Y); break;
        case 0x8e: this.PSW = this.pop(); break;
        case 0xae: this.A = this.pop(); break;
        case 0xce: this.X = this.pop(); break;
        case 0xee: this.Y = this.pop(); break;

        /* ------------------------------------------------------ desvios */
        case 0x10: this.branch(this.n === 0); break;
        case 0x30: this.branch(this.n === 1); break;
        case 0x50: this.branch(this.v === 0); break;
        case 0x70: this.branch(this.v === 1); break;
        case 0x90: this.branch(this.c === 0); break;
        case 0xb0: this.branch(this.c === 1); break;
        case 0xd0: this.branch(this.z === 0); break;
        case 0xf0: this.branch(this.z === 1); break;
        case 0x2f: this.branch(true); break;
        case 0x2e: { // CBNE dp, rel
          const v = this.readDP(this.fetch());
          this.branch(v !== this.A);
          break;
        }
        case 0xde: { // CBNE dp+X, rel
          const v = this.readDP(this.fetch() + this.X);
          this.branch(v !== this.A);
          break;
        }
        case 0x6e: { // DBNZ dp, rel
          const a = this.dpAddr(this.fetch());
          const v = (this.read(a) - 1) & 0xff;
          this.write(a, v);
          this.branch(v !== 0);
          break;
        }
        case 0xfe: { // DBNZ Y, rel
          this.Y = (this.Y - 1) & 0xff;
          this.branch(this.Y !== 0);
          break;
        }
        case 0x5f: this.PC = this.fetch16(); break;                             // JMP !abs
        case 0x1f: { const a = (this.fetch16() + this.X) & 0xffff;              // JMP [!abs+X]
                     this.PC = this.read(a) | (this.read((a + 1) & 0xffff) << 8); break; }
        case 0x3f: { const t = this.fetch16();                                   // CALL !abs
                     this.push((this.PC >> 8) & 0xff); this.push(this.PC & 0xff);
                     this.PC = t; break; }
        case 0x4f: { const t = this.fetch();                                     // PCALL up
                     this.push((this.PC >> 8) & 0xff); this.push(this.PC & 0xff);
                     this.PC = 0xff00 | t; break; }
        case 0x6f: this.PC = this.pop() | (this.pop() << 8); break;              // RET
        case 0x7f: this.PSW = this.pop(); this.PC = this.pop() | (this.pop() << 8); break; // RETI
        case 0x0f: { // BRK
          this.push((this.PC >> 8) & 0xff); this.push(this.PC & 0xff);
          this.push(this.PSW);
          this.b = 1; this.i = 0;
          this.PC = this.read(0xffde) | (this.read(0xffdf) << 8);
          break;
        }

        /* --------------------------------------------------- bits e flags */
        case 0x0a: { const { addr, bit } = this.memBit(); this.c |= (this.read(addr) >> bit) & 1; break; }        // OR1
        case 0x2a: { const { addr, bit } = this.memBit(); this.c |= (~(this.read(addr) >> bit)) & 1; break; }     // OR1 /bit
        case 0x4a: { const { addr, bit } = this.memBit(); this.c &= (this.read(addr) >> bit) & 1; break; }        // AND1
        case 0x6a: { const { addr, bit } = this.memBit(); this.c &= (~(this.read(addr) >> bit)) & 1; break; }     // AND1 /bit
        case 0x8a: { const { addr, bit } = this.memBit(); this.c ^= (this.read(addr) >> bit) & 1; break; }        // EOR1
        case 0xaa: { const { addr, bit } = this.memBit(); this.c = (this.read(addr) >> bit) & 1; break; }         // MOV1 C,bit
        case 0xca: { const { addr, bit } = this.memBit();                                                        // MOV1 bit,C
                     const v = this.read(addr);
                     this.write(addr, this.c ? v | (1 << bit) : v & ~(1 << bit)); break; }
        case 0xea: { const { addr, bit } = this.memBit();                                                        // NOT1
                     this.write(addr, this.read(addr) ^ (1 << bit)); break; }
        case 0x0e: { const a = this.fetch16(); const v = this.read(a);                                           // TSET1
                     this.setNZ((this.A - v) & 0xff);
                     this.write(a, v | this.A); break; }
        case 0x4e: { const a = this.fetch16(); const v = this.read(a);                                           // TCLR1
                     this.setNZ((this.A - v) & 0xff);
                     this.write(a, v & ~this.A); break; }

        case 0x20: this.p = 0; break;   // CLRP
        case 0x40: this.p = 1; break;   // SETP
        case 0x60: this.c = 0; break;   // CLRC
        case 0x80: this.c = 1; break;   // SETC
        case 0xa0: this.i = 1; break;   // EI
        case 0xc0: this.i = 0; break;   // DI
        case 0xe0: this.v = 0; this.h = 0; break; // CLRV
        case 0xed: this.c ^= 1; break;  // NOTC

        /* ------------------------------------------------- aritmética extra */
        case 0x9e: { // DIV YA, X
          const ya = this.A | (this.Y << 8);
          this.h = ((this.X & 0x0f) <= (this.Y & 0x0f)) ? 1 : 0;
          if (this.X === 0) {
            this.v = 1; this.A = 0xff; this.Y = 0xff;
          } else {
            const q = Math.floor(ya / this.X);
            const r = ya % this.X;
            this.v = q > 0xff ? 1 : 0;
            this.A = q & 0xff;
            this.Y = r & 0xff;
          }
          this.setNZ(this.A);
          break;
        }
        case 0xcf: { // MUL YA
          const r = this.Y * this.A;
          this.A = r & 0xff;
          this.Y = (r >> 8) & 0xff;
          this.setNZ(this.Y);
          break;
        }
        case 0x9f: { // XCN A
          this.A = ((this.A >> 4) | (this.A << 4)) & 0xff;
          this.setNZ(this.A);
          break;
        }
        case 0xdf: { // DAA
          if (this.c || this.A > 0x99) { this.A += 0x60; this.c = 1; }
          if (this.h || (this.A & 0x0f) > 0x09) this.A += 0x06;
          this.A &= 0xff;
          this.setNZ(this.A);
          break;
        }
        case 0xbe: { // DAS
          if (!this.c || this.A > 0x99) { this.A -= 0x60; this.c = 0; }
          if (!this.h || (this.A & 0x0f) > 0x09) this.A -= 0x06;
          this.A &= 0xff;
          this.setNZ(this.A);
          break;
        }

        case 0xef: case 0xff: this.stopped = true; break; // SLEEP / STOP
        default: break;
      }
    }

    /* ----------------------------------------------------- modos indiretos */
    indX() { // [dp+X]
      const a = this.dpAddr(this.fetch() + this.X);
      return this.read(a) | (this.read((a + 1) & 0xffff) << 8);
    }
    indY() { // [dp]+Y
      const a = this.dpAddr(this.fetch());
      return ((this.read(a) | (this.read((a + 1) & 0xffff) << 8)) + this.Y) & 0xffff;
    }

    aluDpDp(fn) { // op dst_dp, src_dp
      const src = this.dpAddr(this.fetch());
      const dst = this.dpAddr(this.fetch());
      this.write(dst, fn.call(this, this.read(dst), this.read(src)));
    }
    cmpDpDp() {
      const src = this.dpAddr(this.fetch());
      const dst = this.dpAddr(this.fetch());
      this.opCMP(this.read(dst), this.read(src));
    }
    aluDpImm(fn) {
      const imm = this.fetch();
      const dst = this.dpAddr(this.fetch());
      this.write(dst, fn.call(this, this.read(dst), imm));
    }
    aluIndInd(fn) { // op (X), (Y)
      const dst = this.dpAddr(this.X);
      const src = this.dpAddr(this.Y);
      this.write(dst, fn.call(this, this.read(dst), this.read(src)));
    }
    rmwDP(fn) { const a = this.dpAddr(this.fetch()); this.write(a, fn.call(this, this.read(a))); }
    rmwDPX(fn) { const a = this.dpAddr(this.fetch() + this.X); this.write(a, fn.call(this, this.read(a))); }
    rmwAbs(fn) { const a = this.fetch16(); this.write(a, fn.call(this, this.read(a))); }

    saveState() {
      return {
        ram: Array.from(this.ram), A: this.A, X: this.X, Y: this.Y, SP: this.SP,
        PC: this.PC, PSW: this.PSW, cycles: this.cycles, stopped: this.stopped,
        iplEnabled: this.iplEnabled, dspAddr: this.dspAddr, control: this.control,
        portsIn: Array.from(this.portsIn), portsOut: Array.from(this.portsOut),
        timerTarget: Array.from(this.timerTarget), timerCounter: Array.from(this.timerCounter),
        timerOut: Array.from(this.timerOut), timerEnabled: this.timerEnabled.slice(),
        timerTick: this.timerTick.slice(),
      };
    }
    loadState(s) {
      this.ram.set(s.ram);
      this.A = s.A; this.X = s.X; this.Y = s.Y; this.SP = s.SP; this.PC = s.PC;
      this.PSW = s.PSW; this.cycles = s.cycles; this.stopped = s.stopped;
      this.iplEnabled = s.iplEnabled; this.dspAddr = s.dspAddr; this.control = s.control;
      this.portsIn.set(s.portsIn); this.portsOut.set(s.portsOut);
      this.timerTarget.set(s.timerTarget); this.timerCounter.set(s.timerCounter);
      this.timerOut.set(s.timerOut); this.timerEnabled = s.timerEnabled.slice();
      this.timerTick = s.timerTick.slice();
    }
  }

  SPC700.IPL_ROM = IPL_ROM;
  SNES.SPC700 = SPC700;
})(typeof window !== 'undefined' ? window : globalThis);
