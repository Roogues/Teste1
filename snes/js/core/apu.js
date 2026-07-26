/* =========================================================================
   apu.js — Junta SPC700 e S-DSP, sincroniza o relógio de 1,024 MHz com o
   clock mestre de 21,477 MHz e entrega amostras de 32 kHz num buffer
   circular para a saída de áudio.
   ========================================================================= */
(function (global) {
  'use strict';
  const SNES = (global.SNES = global.SNES || {});

  const MASTER_CLOCK = 21477272;
  const APU_CLOCK = 1024000;
  const CYCLES_PER_SAMPLE = 32;      // 1024000 / 32000 = 32
  const RING_SIZE = 1 << 16;         // amostras estéreo no buffer circular

  class APU {
    constructor() {
      this.dsp = new SNES.DSP();
      this.spc = new SNES.SPC700(this.dsp);
      this.dsp.attachRam(this.spc.ram);

      this.left = new Float32Array(RING_SIZE);
      this.right = new Float32Array(RING_SIZE);
      this.writeIndex = 0;
      this.readIndex = 0;

      this.cycleDebt = 0;
      this.sampleCounter = 0;
      this.enabled = true;
    }

    reset() {
      this.spc.reset();
      this.dsp.attachRam(this.spc.ram);
      this.writeIndex = 0;
      this.readIndex = 0;
      this.cycleDebt = 0;
      this.sampleCounter = 0;
    }

    /* Portas $2140-$2143 vistas pela CPU principal. */
    readPort(i) { return this.spc.portsOut[i & 3]; }
    writePort(i, val) { this.spc.portsIn[i & 3] = val & 0xff; }

    /* Avança o APU pelo equivalente a `masterCycles` do clock principal. */
    run(masterCycles) {
      this.cycleDebt += masterCycles * (APU_CLOCK / MASTER_CLOCK);
      let budget = Math.floor(this.cycleDebt);
      if (budget <= 0) return;
      this.cycleDebt -= budget;

      while (budget > 0) {
        const used = this.spc.step();
        budget -= used;
        this.sampleCounter += used;
        while (this.sampleCounter >= CYCLES_PER_SAMPLE) {
          this.sampleCounter -= CYCLES_PER_SAMPLE;
          this.emitSample();
        }
      }
    }

    emitSample() {
      const [l, r] = this.enabled ? this.dsp.runSample() : [0, 0];
      this.left[this.writeIndex] = l / 32768;
      this.right[this.writeIndex] = r / 32768;
      this.writeIndex = (this.writeIndex + 1) & (RING_SIZE - 1);
      // Se o consumidor ficou para trás, descarta o mais antigo.
      if (this.writeIndex === this.readIndex) {
        this.readIndex = (this.readIndex + 1) & (RING_SIZE - 1);
      }
    }

    available() {
      return (this.writeIndex - this.readIndex) & (RING_SIZE - 1);
    }

    /* Copia até `count` amostras para os buffers de saída; repete a última
       amostra em caso de underrun para não estourar em cliques. */
    readSamples(outL, outR, count) {
      let last = 0, lastR = 0;
      for (let i = 0; i < count; i++) {
        if (this.readIndex !== this.writeIndex) {
          last = this.left[this.readIndex];
          lastR = this.right[this.readIndex];
          this.readIndex = (this.readIndex + 1) & (RING_SIZE - 1);
        }
        outL[i] = last;
        outR[i] = lastR;
      }
    }

    saveState() {
      return { spc: this.spc.saveState(), dsp: this.dsp.saveState(), sampleCounter: this.sampleCounter };
    }
    loadState(s) {
      this.spc.loadState(s.spc);
      this.dsp.loadState(s.dsp);
      this.dsp.attachRam(this.spc.ram);
      this.sampleCounter = s.sampleCounter;
      this.writeIndex = this.readIndex = 0;
    }
  }

  APU.MASTER_CLOCK = MASTER_CLOCK;
  SNES.APU = APU;
})(typeof window !== 'undefined' ? window : globalThis);
