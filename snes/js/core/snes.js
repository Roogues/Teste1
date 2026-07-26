/* =========================================================================
   snes.js — Sistema completo: junta CPU, PPU, APU e barramento e executa
   o escalonamento por scanline (HDMA, NMI, IRQ, auto-leitura dos controles).
   ========================================================================= */
(function (global) {
  'use strict';
  const SNES = (global.SNES = global.SNES || {});

  const CYCLES_PER_LINE = 1364;   // ciclos mestre em uma scanline
  const LINES_NTSC = 262;
  const LINES_PAL = 312;

  // Bits de cada botão no registrador de 16 bits do controle.
  const BUTTONS = {
    B: 0x8000, Y: 0x4000, SELECT: 0x2000, START: 0x1000,
    UP: 0x0800, DOWN: 0x0400, LEFT: 0x0200, RIGHT: 0x0100,
    A: 0x0080, X: 0x0040, L: 0x0020, R: 0x0010,
  };

  class System {
    constructor() {
      this.ppu = new SNES.PPU();
      this.apu = new SNES.APU();
      this.bus = new SNES.Bus(this.ppu, this.apu);
      this.cpu = new SNES.CPU(this.bus);
      this.bus.attachCPU(this.cpu);

      this.rom = null;
      this.vCounter = 0;
      this.totalLines = LINES_NTSC;
      this.frames = 0;
    }

    loadRom(rom) {
      this.rom = rom;
      this.bus.loadRom(rom);
      this.totalLines = rom.region === 'PAL' ? LINES_PAL : LINES_NTSC;
      this.reset();
    }

    reset() {
      this.ppu.reset();
      this.apu.reset();
      this.bus.reset();
      this.cpu.reset();
      this.vCounter = 0;
      this.frames = 0;
      this.cpu.cycles = 0;
      this.lineTarget = 0;
    }

    get frameBuffer() { return this.ppu.frame; }
    get frameWidth() { return SNES.PPU.WIDTH; }
    get frameHeight() { return this.ppu.height; }

    setPad(port, state) { this.bus.setPad(port, state); }

    /* Executa uma scanline completa: HDMA, CPU, IRQ, renderização. */
    runScanline() {
      const line = this.vCounter;
      const height = this.ppu.height;

      if (line === 0) {
        this.bus.inVBlank = false;
        this.bus.nmiFlag = false;
        this.bus.hdmaInit();
      } else if (line < height) {
        this.bus.hdmaRun();
      }

      // Momento do IRQ horizontal dentro da linha (4 ciclos mestre por dot).
      const mode = this.bus.irqMode;
      let irqCycle = -1;
      if (mode === 1) irqCycle = this.bus.hTime * 4;
      else if (mode === 2 && line === this.bus.vTime) irqCycle = 0;
      else if (mode === 3 && line === this.bus.vTime) irqCycle = this.bus.hTime * 4;

      const lineEnd = this.lineTarget + CYCLES_PER_LINE;

      if (irqCycle >= 0 && irqCycle < CYCLES_PER_LINE) {
        this.runCpuUntil(this.lineTarget + irqCycle);
        this.bus.irqFlag = true;
        this.cpu.setIRQ(true);
      }
      this.runCpuUntil(lineEnd);
      this.lineTarget = lineEnd;

      this.apu.run(CYCLES_PER_LINE);

      if (line < height) this.ppu.renderScanline(line);

      // ---- fim da linha
      this.vCounter++;
      if (this.vCounter === height + 1) {
        this.bus.inVBlank = true;
        this.bus.nmiFlag = true;
        this.bus.autoJoypadRead();
        this.ppu.endFrame();
        this.frames++;
        if (this.bus.nmiEnabled) this.cpu.triggerNMI();
      }
      if (this.vCounter >= this.totalLines) {
        this.vCounter = 0;
        return true; // quadro completo
      }
      return false;
    }

    runCpuUntil(target) {
      let guard = 0;
      while (this.cpu.cycles < target) {
        this.cpu.step();
        // Trava de segurança contra loops de instrução sem consumo de ciclos.
        if (++guard > 100000) { this.cpu.cycles = target; break; }
      }
    }

    /* Roda até completar um quadro e devolve o framebuffer. */
    runFrame() {
      let done = false;
      let safety = 0;
      while (!done && safety++ < 400) done = this.runScanline();
      return this.ppu.frame;
    }

    /* ------------------------------------------------------ estados salvos */
    saveState() {
      return {
        version: 1,
        cpu: this.cpu.saveState(),
        ppu: this.ppu.saveState(),
        bus: this.bus.saveState(),
        apu: this.apu.saveState(),
        vCounter: this.vCounter,
        lineTarget: this.lineTarget,
        frames: this.frames,
        romTitle: this.rom ? this.rom.title : '',
      };
    }

    loadState(s) {
      if (!s || s.version !== 1) throw new Error('Estado salvo incompatível');
      if (this.rom && s.romTitle && s.romTitle !== this.rom.title) {
        throw new Error('Este estado pertence a outro jogo');
      }
      this.cpu.loadState(s.cpu);
      this.ppu.loadState(s.ppu);
      this.bus.loadState(s.bus);
      this.apu.loadState(s.apu);
      this.vCounter = s.vCounter;
      this.lineTarget = s.lineTarget;
      this.frames = s.frames;
    }
  }

  System.BUTTONS = BUTTONS;
  System.CYCLES_PER_LINE = CYCLES_PER_LINE;
  SNES.System = System;
  SNES.BUTTONS = BUTTONS;
})(typeof window !== 'undefined' ? window : globalThis);
