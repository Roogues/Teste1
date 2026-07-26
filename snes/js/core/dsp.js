/* =========================================================================
   dsp.js — S-DSP: 8 vozes com amostras BRR, envelopes ADSR/GAIN, ruído,
   modulação de pitch e eco com filtro FIR de 8 coeficientes.
   Gera amostras estéreo de 32 kHz consumidas pela saída de áudio.
   ========================================================================= */
(function (global) {
  'use strict';
  const SNES = (global.SNES = global.SNES || {});

  // Tabela de taxas do envelope: número de amostras entre passos.
  const RATE_TABLE = new Int32Array([
    0, 2048, 1536, 1280, 1024, 768, 640, 512, 384, 320, 256, 192, 160, 128, 96,
    80, 64, 48, 40, 32, 24, 20, 16, 12, 10, 8, 6, 5, 4, 3, 2, 1,
  ]);

  const ENV_ATTACK = 0, ENV_DECAY = 1, ENV_SUSTAIN = 2, ENV_RELEASE = 3;

  const clamp16 = (v) => (v > 32767 ? 32767 : v < -32768 ? -32768 : v);

  class Voice {
    constructor(index) {
      this.index = index;
      this.reset();
    }
    reset() {
      this.pitchCounter = 0;
      this.brrAddr = 0;
      this.brrOffset = 0;
      this.brrHeader = 0;
      this.samples = new Int32Array(4); // janela de interpolação
      this.envelope = 0;
      this.envMode = ENV_RELEASE;
      this.envCounter = 0;
      this.active = false;
      this.endFlag = false;
      this.looping = false;
      this.prev1 = 0;
      this.prev2 = 0;
      this.outL = 0;
      this.outR = 0;
      this.lastOut = 0;
    }
  }

  class DSP {
    constructor() {
      this.regs = new Uint8Array(128);
      this.voices = [];
      for (let i = 0; i < 8; i++) this.voices.push(new Voice(i));
      this.ram = null; // definido pelo APU (RAM do SPC700)
      this.reset();
    }

    attachRam(ram) { this.ram = ram; }

    reset() {
      this.regs.fill(0);
      this.regs[0x6c] = 0xe0; // FLG: reset + mute + echo desligado
      for (const v of this.voices) v.reset();
      this.noise = 0x4000;
      this.noiseCounter = 0;
      this.echoOffset = 0;
      this.echoHistoryL = new Int32Array(8);
      this.echoHistoryR = new Int32Array(8);
      this.echoIndex = 0;
      this.everyOtherSample = false;
    }

    read(addr) { return this.regs[addr & 0x7f]; }

    write(addr, val) {
      addr &= 0x7f;
      this.regs[addr] = val & 0xff;
      if (addr === 0x4c) {           // KON
        for (let i = 0; i < 8; i++) if (val & (1 << i)) this.keyOn(i);
        this.regs[0x7c] &= ~val;     // limpa ENDX das vozes iniciadas
      } else if (addr === 0x5c) {    // KOF
        for (let i = 0; i < 8; i++) {
          if (val & (1 << i)) {
            const v = this.voices[i];
            if (v.active) v.envMode = ENV_RELEASE;
          }
        }
      } else if (addr === 0x7c) {
        this.regs[0x7c] = 0;         // escrever em ENDX zera o registrador
      }
    }

    /* Endereço do diretório de amostras para a fonte SRCN da voz. */
    sourceAddress(voice, loop) {
      const dir = this.regs[0x5d] << 8;
      const srcn = this.regs[voice * 16 + 4];
      const entry = (dir + srcn * 4) & 0xffff;
      const off = loop ? 2 : 0;
      return (this.ram[(entry + off) & 0xffff] |
              (this.ram[(entry + off + 1) & 0xffff] << 8)) & 0xffff;
    }

    keyOn(i) {
      const v = this.voices[i];
      v.brrAddr = this.sourceAddress(i, false);
      v.brrOffset = 0;
      v.pitchCounter = 0;
      v.samples.fill(0);
      v.prev1 = 0; v.prev2 = 0;
      v.envelope = 0;
      v.envCounter = 0;
      v.envMode = ENV_ATTACK;
      v.active = true;
      v.endFlag = false;
      v.brrHeader = this.ram ? this.ram[v.brrAddr & 0xffff] : 0;
      this.decodeBrrBlock(v);
    }

    /* Decodifica um bloco BRR (9 bytes → 16 amostras) para a fila da voz. */
    decodeBrrBlock(v) {
      if (!this.ram) return;
      const header = this.ram[v.brrAddr & 0xffff];
      v.brrHeader = header;
      const range = (header >> 4) & 0x0f;
      const filter = (header >> 2) & 0x03;
      const out = v.decoded || (v.decoded = new Int32Array(16));

      for (let i = 0; i < 8; i++) {
        const byte = this.ram[(v.brrAddr + 1 + i) & 0xffff];
        for (let half = 0; half < 2; half++) {
          let nibble = half === 0 ? (byte >> 4) : (byte & 0x0f);
          if (nibble > 7) nibble -= 16;
          let sample = range <= 12 ? (nibble << range) >> 1 : (nibble < 0 ? -2048 : 0);

          const p1 = v.prev1, p2 = v.prev2;
          switch (filter) {
            case 1: sample += p1 + ((-p1) >> 4); break;
            case 2: sample += (p1 << 1) + ((-((p1 << 1) + p1)) >> 5) - p2 + (p2 >> 4); break;
            case 3: sample += (p1 << 1) + ((-(p1 * 13)) >> 6) - p2 + ((p2 * 3) >> 4); break;
            default: break;
          }
          sample = clamp16(sample);
          v.prev2 = p1;
          v.prev1 = sample;
          out[i * 2 + half] = sample;
        }
      }
      v.decodedCount = 16;
      v.decodedPos = 0;
    }

    /* Avança o envelope da voz em uma amostra. */
    tickEnvelope(v) {
      const base = v.index * 16;
      const adsr1 = this.regs[base + 5];
      const adsr2 = this.regs[base + 6];
      const gain = this.regs[base + 7];
      const useAdsr = (adsr1 & 0x80) !== 0;

      if (v.envMode === ENV_RELEASE) {
        // Release fixo: −8 por amostra até zerar.
        v.envelope -= 8;
        if (v.envelope <= 0) { v.envelope = 0; v.active = false; }
        return;
      }

      let rate = 0, direction = 1, target = 0x7ff;

      if (useAdsr) {
        const attack = (adsr1 & 0x0f) * 2 + 1;
        const decay = ((adsr1 >> 4) & 0x07) * 2 + 16;
        const sustainRate = adsr2 & 0x1f;
        const sustainLevel = ((adsr2 >> 5) & 0x07);
        switch (v.envMode) {
          case ENV_ATTACK:
            rate = attack;
            if (rate === 31) { v.envelope += 1024; }
            else { v.envelope += this.envStep(v, rate) ? 32 : 0; }
            if (v.envelope >= 0x7ff) { v.envelope = 0x7ff; v.envMode = ENV_DECAY; }
            return;
          case ENV_DECAY:
            rate = decay;
            if (this.envStep(v, rate)) v.envelope -= ((v.envelope - 1) >> 8) + 1;
            if (v.envelope <= (sustainLevel + 1) * 0x100) v.envMode = ENV_SUSTAIN;
            break;
          case ENV_SUSTAIN:
            rate = sustainRate;
            if (this.envStep(v, rate)) v.envelope -= ((v.envelope - 1) >> 8) + 1;
            break;
          default: break;
        }
      } else {
        // Modo GAIN.
        if ((gain & 0x80) === 0) {
          v.envelope = (gain & 0x7f) * 16; // ganho direto
          return;
        }
        rate = gain & 0x1f;
        const mode = (gain >> 5) & 0x03;
        if (this.envStep(v, rate)) {
          switch (mode) {
            case 0: v.envelope -= 32; break;                              // decremento linear
            case 1: v.envelope -= ((v.envelope - 1) >> 8) + 1; break;      // decremento exponencial
            case 2: v.envelope += 32; break;                              // incremento linear
            default:                                                       // incremento em bent line
              v.envelope += v.envelope < 0x600 ? 32 : 8;
              break;
          }
        }
        direction = 0; target = 0;
      }

      if (v.envelope < 0) v.envelope = 0;
      if (v.envelope > 0x7ff) v.envelope = 0x7ff;
      void direction; void target;
    }

    /* Conta as amostras até o próximo passo do envelope na taxa indicada. */
    envStep(v, rate) {
      if (rate === 0) return false;
      const period = RATE_TABLE[rate & 0x1f];
      if (period === 0) return false;
      v.envCounter++;
      if (v.envCounter >= period) { v.envCounter = 0; return true; }
      return false;
    }

    /* Produz uma amostra estéreo [L, R] em 16 bits com sinal. */
    runSample() {
      const flg = this.regs[0x6c];
      const mute = (flg & 0x40) !== 0;
      const echoDisabled = (flg & 0x20) !== 0;
      const noiseRate = flg & 0x1f;
      const pmon = this.regs[0x2d];
      const non = this.regs[0x3d];
      const eon = this.regs[0x4d];

      // Gerador de ruído (LFSR de 15 bits).
      if (noiseRate) {
        const period = RATE_TABLE[noiseRate];
        if (period && ++this.noiseCounter >= period) {
          this.noiseCounter = 0;
          const bit = ((this.noise >> 0) ^ (this.noise >> 1)) & 1;
          this.noise = ((this.noise >> 1) | (bit << 14)) & 0x7fff;
        }
      }

      let mainL = 0, mainR = 0, echoInL = 0, echoInR = 0;
      let prevOut = 0;

      for (let i = 0; i < 8; i++) {
        const v = this.voices[i];
        const base = i * 16;
        if (!v.active) { v.outL = 0; v.outR = 0; v.lastOut = 0; prevOut = 0; continue; }

        // Pitch com modulação opcional pela voz anterior.
        let pitch = (this.regs[base + 2] | (this.regs[base + 3] << 8)) & 0x3fff;
        if (i > 0 && (pmon & (1 << i))) {
          const factor = (prevOut >> 5) + 0x400;
          pitch = (pitch * factor) >> 10;
          if (pitch > 0x3fff) pitch = 0x3fff;
        }

        v.pitchCounter += pitch;
        while (v.pitchCounter >= 0x1000) {
          v.pitchCounter -= 0x1000;
          v.samples[0] = v.samples[1];
          v.samples[1] = v.samples[2];
          v.samples[2] = v.samples[3];
          v.samples[3] = v.decoded ? v.decoded[v.decodedPos] : 0;
          v.decodedPos++;
          if (v.decodedPos >= 16) {
            const header = v.brrHeader;
            if (header & 0x01) {           // fim do bloco
              this.regs[0x7c] |= 1 << i;   // marca ENDX
              if (header & 0x02) {         // com loop
                v.brrAddr = this.sourceAddress(i, true);
              } else {
                v.active = false;
                v.envelope = 0;
                v.envMode = ENV_RELEASE;
              }
            } else {
              v.brrAddr = (v.brrAddr + 9) & 0xffff;
            }
            if (v.active) this.decodeBrrBlock(v);
          }
        }

        this.tickEnvelope(v);
        this.regs[base + 8] = (v.envelope >> 4) & 0x7f; // ENVX

        // Interpolação linear entre as duas amostras mais recentes.
        const frac = v.pitchCounter & 0xfff;
        let sample;
        if (non & (1 << i)) {
          sample = ((this.noise << 1) << 16) >> 16; // ruído em vez da amostra
        } else {
          const s1 = v.samples[2], s2 = v.samples[3];
          sample = s1 + (((s2 - s1) * frac) >> 12);
        }

        sample = (sample * v.envelope) >> 11;
        sample = clamp16(sample);
        v.lastOut = sample;
        prevOut = sample;
        this.regs[base + 9] = (sample >> 8) & 0xff; // OUTX

        const volL = (this.regs[base + 0] << 24) >> 24;
        const volR = (this.regs[base + 1] << 24) >> 24;
        const l = (sample * volL) >> 7;
        const r = (sample * volR) >> 7;
        v.outL = l; v.outR = r;
        mainL += l; mainR += r;
        if (eon & (1 << i)) { echoInL += l; echoInR += r; }
      }

      // ---------------------------------------------------------- eco
      let echoL = 0, echoR = 0;
      if (this.ram) {
        const esa = this.regs[0x6d] << 8;
        const edl = (this.regs[0x7d] & 0x0f);
        const echoSize = (edl ? edl * 2048 : 4);
        const addr = (esa + this.echoOffset) & 0xffff;

        const bufL = ((this.ram[addr] | (this.ram[(addr + 1) & 0xffff] << 8)) << 16) >> 16;
        const bufR = ((this.ram[(addr + 2) & 0xffff] | (this.ram[(addr + 3) & 0xffff] << 8)) << 16) >> 16;

        this.echoHistoryL[this.echoIndex] = bufL >> 1;
        this.echoHistoryR[this.echoIndex] = bufR >> 1;
        this.echoIndex = (this.echoIndex + 1) & 7;

        // Filtro FIR de 8 taps.
        for (let t = 0; t < 8; t++) {
          const coef = (this.regs[0x0f + t * 16] << 24) >> 24;
          const idx = (this.echoIndex + t) & 7;
          echoL += (this.echoHistoryL[idx] * coef) >> 6;
          echoR += (this.echoHistoryR[idx] * coef) >> 6;
        }
        echoL = clamp16(echoL);
        echoR = clamp16(echoR);

        if (!echoDisabled) {
          const efb = (this.regs[0x0d] << 24) >> 24;
          const wL = clamp16(echoInL + ((echoL * efb) >> 7));
          const wR = clamp16(echoInR + ((echoR * efb) >> 7));
          this.ram[addr] = wL & 0xff;
          this.ram[(addr + 1) & 0xffff] = (wL >> 8) & 0xff;
          this.ram[(addr + 2) & 0xffff] = wR & 0xff;
          this.ram[(addr + 3) & 0xffff] = (wR >> 8) & 0xff;
        }

        this.echoOffset += 4;
        if (this.echoOffset >= echoSize) this.echoOffset = 0;
      }

      const mvolL = (this.regs[0x0c] << 24) >> 24;
      const mvolR = (this.regs[0x1c] << 24) >> 24;
      const evolL = (this.regs[0x2c] << 24) >> 24;
      const evolR = (this.regs[0x3c] << 24) >> 24;

      let outL = ((mainL * mvolL) >> 7) + ((echoL * evolL) >> 7);
      let outR = ((mainR * mvolR) >> 7) + ((echoR * evolR) >> 7);

      if (mute) { outL = 0; outR = 0; }
      return [clamp16(outL), clamp16(outR)];
    }

    saveState() {
      return {
        regs: Array.from(this.regs),
        noise: this.noise, noiseCounter: this.noiseCounter,
        echoOffset: this.echoOffset, echoIndex: this.echoIndex,
        voices: this.voices.map((v) => ({
          pitchCounter: v.pitchCounter, brrAddr: v.brrAddr, brrHeader: v.brrHeader,
          samples: Array.from(v.samples), envelope: v.envelope, envMode: v.envMode,
          envCounter: v.envCounter, active: v.active, prev1: v.prev1, prev2: v.prev2,
          decoded: v.decoded ? Array.from(v.decoded) : null, decodedPos: v.decodedPos || 0,
        })),
      };
    }
    loadState(s) {
      this.regs.set(s.regs);
      this.noise = s.noise; this.noiseCounter = s.noiseCounter;
      this.echoOffset = s.echoOffset; this.echoIndex = s.echoIndex;
      s.voices.forEach((vs, i) => {
        const v = this.voices[i];
        Object.assign(v, vs);
        v.samples = Int32Array.from(vs.samples);
        v.decoded = vs.decoded ? Int32Array.from(vs.decoded) : null;
      });
    }
  }

  SNES.DSP = DSP;
})(typeof window !== 'undefined' ? window : globalThis);
