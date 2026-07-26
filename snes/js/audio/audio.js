/* =========================================================================
   audio.js — Saída de som: puxa as amostras de 32 kHz do APU e reamostra
   para a taxa do navegador com interpolação linear.
   ========================================================================= */
(function (global) {
  'use strict';
  const SNES = (global.SNES = global.SNES || {});

  const APU_RATE = 32000;

  class AudioOutput {
    constructor(apu) {
      this.apu = apu;
      this.ctx = null;
      this.node = null;
      this.gainNode = null;
      this.volume = 0.7;
      this.enabled = true;
      this.position = 0;      // posição fracionária na fonte de 32 kHz
      this.bufL = new Float32Array(8192);
      this.bufR = new Float32Array(8192);
      this.prevL = 0;
      this.prevR = 0;
    }

    start() {
      if (this.ctx) return this.ctx.resume();
      const Ctx = global.AudioContext || global.webkitAudioContext;
      if (!Ctx) return Promise.resolve();
      this.ctx = new Ctx();
      this.ratio = APU_RATE / this.ctx.sampleRate;

      const size = 2048;
      this.node = this.ctx.createScriptProcessor(size, 0, 2);
      this.node.onaudioprocess = (e) => this.process(e);
      this.gainNode = this.ctx.createGain();
      this.gainNode.gain.value = this.volume;
      this.node.connect(this.gainNode);
      this.gainNode.connect(this.ctx.destination);
      return this.ctx.resume();
    }

    setVolume(v) {
      this.volume = Math.max(0, Math.min(1, v));
      if (this.gainNode) this.gainNode.gain.value = this.enabled ? this.volume : 0;
    }

    setEnabled(on) {
      this.enabled = on;
      if (this.gainNode) this.gainNode.gain.value = on ? this.volume : 0;
    }

    process(event) {
      const outL = event.outputBuffer.getChannelData(0);
      const outR = event.outputBuffer.getChannelData(1);
      const frames = outL.length;

      // Quantas amostras de 32 kHz esse bloco consome.
      const needed = Math.ceil(frames * this.ratio) + 2;
      const take = Math.min(needed, this.bufL.length);
      this.apu.readSamples(this.bufL, this.bufR, take);

      let pos = 0;
      for (let i = 0; i < frames; i++) {
        const idx = Math.floor(pos);
        const frac = pos - idx;
        const l0 = idx < take ? this.bufL[idx] : this.prevL;
        const r0 = idx < take ? this.bufR[idx] : this.prevR;
        const l1 = idx + 1 < take ? this.bufL[idx + 1] : l0;
        const r1 = idx + 1 < take ? this.bufR[idx + 1] : r0;
        outL[i] = l0 + (l1 - l0) * frac;
        outR[i] = r0 + (r1 - r0) * frac;
        this.prevL = l0; this.prevR = r0;
        pos += this.ratio;
      }
    }

    close() {
      if (this.node) this.node.disconnect();
      if (this.gainNode) this.gainNode.disconnect();
      if (this.ctx) this.ctx.close();
      this.ctx = null; this.node = null; this.gainNode = null;
    }
  }

  SNES.AudioOutput = AudioOutput;
})(typeof window !== 'undefined' ? window : globalThis);
