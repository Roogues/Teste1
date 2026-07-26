/* =========================================================================
   app.js — Interface do emulador: carga de ROM (inclusive .zip), laço
   principal, controles de teclado/gamepad, ajustes de imagem, capturas,
   estados salvos e persistência da SRAM.
   ========================================================================= */
(function (global) {
  'use strict';
  const SNES = (global.SNES = global.SNES || {});
  const doc = global.document;
  const $ = (id) => doc.getElementById(id);

  const NTSC_FPS = 60.0988;
  const PAL_FPS = 50.007;

  /* Perfis prontos de melhoria de imagem. */
  const PRESETS = {
    original: {
      label: 'Original (sem tratamento)',
      opts: { filter: 'nearest', internalScale: 1, sharpen: 0, bloom: 0, scanline: 0,
              maskType: 0, maskStrength: 0, curvature: 0, vignette: 0, ntsc: 0,
              saturation: 1, contrast: 1, brightness: 0, gamma: 1, aspect: '8:7' },
    },
    hd: {
      label: 'HD suave',
      opts: { filter: 'xbr', filterStrength: 1, internalScale: 4, sharpen: 0.18, bloom: 0.12,
              scanline: 0, maskType: 0, maskStrength: 0, curvature: 0, vignette: 0.1,
              ntsc: 0, saturation: 1.08, contrast: 1.03, brightness: 0, gamma: 1, aspect: '4:3' },
    },
    nitido: {
      label: 'Nítido moderno',
      opts: { filter: 'sharp', filterStrength: 1, internalScale: 4, sharpen: 0.35, bloom: 0.05,
              scanline: 0, maskType: 0, maskStrength: 0, curvature: 0, vignette: 0,
              ntsc: 0, saturation: 1.12, contrast: 1.06, brightness: 0.01, gamma: 1, aspect: '4:3' },
    },
    crt: {
      label: 'TV de tubo',
      opts: { filter: 'xbr', filterStrength: 0.7, internalScale: 4, sharpen: 0.1, bloom: 0.3,
              scanline: 0.65, scanlineBeam: 0.55, maskType: 1, maskStrength: 0.35,
              curvature: 0.12, vignette: 0.35, ntsc: 0.35, saturation: 1.1, contrast: 1.1,
              brightness: 0.02, gamma: 0.95, aspect: '4:3' },
    },
    arcade: {
      label: 'Arcade',
      opts: { filter: 'scale3x', filterStrength: 1, internalScale: 3, sharpen: 0.25, bloom: 0.35,
              scanline: 0.35, scanlineBeam: 0.35, maskType: 3, maskStrength: 0.3,
              curvature: 0.05, vignette: 0.25, ntsc: 0, saturation: 1.2, contrast: 1.08,
              brightness: 0.01, gamma: 1, aspect: '4:3' },
    },
    pixel: {
      label: 'Pixel perfeito',
      opts: { filter: 'nearest', internalScale: 1, sharpen: 0, bloom: 0, scanline: 0.2,
              scanlineBeam: 0.8, maskType: 0, maskStrength: 0, curvature: 0, vignette: 0,
              ntsc: 0, saturation: 1, contrast: 1, brightness: 0, gamma: 1, aspect: 'integer' },
    },
  };

  const KEY_MAP = {
    ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT',
    KeyZ: 'B', KeyX: 'A', KeyA: 'Y', KeyS: 'X',
    KeyQ: 'L', KeyW: 'R',
    Enter: 'START', ShiftRight: 'SELECT', Backspace: 'SELECT', Space: 'SELECT',
  };

  // Ordem dos botões no Gamepad API (layout padrão).
  const PAD_MAP = { 0: 'B', 1: 'A', 2: 'Y', 3: 'X', 4: 'L', 5: 'R', 8: 'SELECT', 9: 'START',
                    12: 'UP', 13: 'DOWN', 14: 'LEFT', 15: 'RIGHT' };

  /* ------------------------------------------------------------ utilidades */

  /* Extrai a primeira ROM de um arquivo .zip usando DecompressionStream. */
  async function unzip(buffer) {
    const view = new DataView(buffer);
    const bytes = new Uint8Array(buffer);
    // Assinatura do fim do diretório central (procura de trás para frente).
    let eocd = -1;
    for (let i = bytes.length - 22; i >= 0 && i > bytes.length - 65558; i--) {
      if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('Arquivo .zip inválido');

    const entries = view.getUint16(eocd + 10, true);
    let offset = view.getUint32(eocd + 16, true);

    for (let n = 0; n < entries; n++) {
      if (view.getUint32(offset, true) !== 0x02014b50) break;
      const method = view.getUint16(offset + 10, true);
      const compressedSize = view.getUint32(offset + 20, true);
      const nameLen = view.getUint16(offset + 28, true);
      const extraLen = view.getUint16(offset + 30, true);
      const commentLen = view.getUint16(offset + 32, true);
      const localOffset = view.getUint32(offset + 42, true);
      const name = new TextDecoder().decode(bytes.subarray(offset + 46, offset + 46 + nameLen));
      offset += 46 + nameLen + extraLen + commentLen;

      if (!/\.(smc|sfc|fig|swc|bin)$/i.test(name)) continue;

      const lNameLen = view.getUint16(localOffset + 26, true);
      const lExtraLen = view.getUint16(localOffset + 28, true);
      const dataStart = localOffset + 30 + lNameLen + lExtraLen;
      const data = bytes.subarray(dataStart, dataStart + compressedSize);

      if (method === 0) return { name, data: new Uint8Array(data) };
      if (method === 8) {
        if (!global.DecompressionStream) throw new Error('Este navegador não descomprime .zip');
        const stream = new Blob([data]).stream().pipeThrough(new global.DecompressionStream('deflate-raw'));
        const out = new Uint8Array(await new Response(stream).arrayBuffer());
        return { name, data: out };
      }
      throw new Error('Compressão do .zip não suportada');
    }
    throw new Error('Nenhuma ROM encontrada dentro do .zip');
  }

  /* ================================================================== App */
  class App {
    constructor() {
      this.system = new SNES.System();
      this.renderer = new SNES.Renderer($('screen'));
      this.audio = new SNES.AudioOutput(this.system.apu);

      this.pads = [0, 0];
      this.keys = 0;            // estado só do teclado (porta 1)
      this.running = false;
      this.paused = false;
      this.turbo = false;
      this.accumulator = 0;
      this.lastTime = 0;
      this.fps = 0;
      this.frameTimes = [];
      this.romName = null;

      this.bindUI();
      this.bindInput();
      this.applyPreset('hd');
      this.loop = this.loop.bind(this);
      requestAnimationFrame(this.loop);
      this.setStatus('Carregue uma ROM para começar.');
    }

    /* -------------------------------------------------------------- ROM */
    async openFile(file) {
      try {
        const buffer = await file.arrayBuffer();
        let data = new Uint8Array(buffer);
        let name = file.name;
        if (/\.zip$/i.test(name)) {
          const entry = await unzip(buffer);
          data = entry.data;
          name = entry.name;
        }
        this.loadRom(data, name);
      } catch (err) {
        this.setStatus('Erro: ' + err.message, true);
      }
    }

    loadRom(data, name) {
      const rom = new SNES.Rom(data);
      this.romName = name;
      this.system.loadRom(rom);
      this.restoreSram();

      const info = rom.info();
      $('gameTitle').textContent = info.title;
      $('romInfo').innerHTML = [
        ['Arquivo', name],
        ['Mapeamento', info.mapping],
        ['Tamanho', info.size],
        ['Região', info.region],
        ['Velocidade', info.speed],
        ['SRAM', info.sram],
      ].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');

      if (info.coprocessor) {
        this.setStatus(`Atenção: este cartucho usa ${info.coprocessor}, que não é emulado — o jogo pode não rodar.`, true);
      } else {
        this.setStatus(`${info.title} carregado.`);
      }

      doc.body.classList.add('has-rom');
      this.running = true;
      this.paused = false;
      this.accumulator = 0;
      this.audio.start();
      $('btnPause').textContent = '⏸ Pausar';
    }

    /* ------------------------------------------------------------ SRAM */
    get sramKey() { return 'snes-sram:' + (this.system.rom ? this.system.rom.title : ''); }

    saveSram() {
      const rom = this.system.rom;
      if (!rom || !rom.sramSize || !rom.sramDirty) return;
      try {
        let s = '';
        const chunk = 0x8000;
        for (let i = 0; i < rom.sram.length; i += chunk) {
          s += String.fromCharCode.apply(null, rom.sram.subarray(i, i + chunk));
        }
        localStorage.setItem(this.sramKey, btoa(s));
        rom.sramDirty = false;
      } catch (e) { /* armazenamento cheio ou indisponível */ }
    }

    restoreSram() {
      const rom = this.system.rom;
      if (!rom || !rom.sramSize) return;
      try {
        const raw = localStorage.getItem(this.sramKey);
        if (!raw) return;
        const bin = atob(raw);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        rom.loadSram(bytes);
      } catch (e) { /* estado inválido é ignorado */ }
    }

    /* ------------------------------------------------------- laço principal */
    loop(now) {
      requestAnimationFrame(this.loop);
      if (!this.running || this.paused) { this.lastTime = now; return; }

      const region = this.system.rom && this.system.rom.region === 'PAL' ? PAL_FPS : NTSC_FPS;
      const frameTime = 1000 / region;
      const dt = Math.min(now - this.lastTime, 100);
      this.lastTime = now;
      this.accumulator += dt;

      const maxFrames = this.turbo ? 8 : 3;
      let executed = 0;
      while (this.accumulator >= frameTime && executed < maxFrames) {
        this.pollGamepads();
        this.system.setPad(0, this.pads[0]);
        this.system.setPad(1, this.pads[1]);
        this.system.runFrame();
        this.accumulator -= this.turbo ? frameTime / 4 : frameTime;
        executed++;
      }
      if (executed === 0) return;

      this.renderer.render(this.system.frameBuffer, this.system.frameWidth, this.system.frameHeight);
      this.trackFps(now);
      if (this.system.frames % 180 === 0) this.saveSram();
    }

    trackFps(now) {
      this.frameTimes.push(now);
      while (this.frameTimes.length > 1 && now - this.frameTimes[0] > 1000) this.frameTimes.shift();
      this.fps = this.frameTimes.length;
      $('fps').textContent = `${this.fps} fps`;
    }

    /* ---------------------------------------------------------- controles */
    bindInput() {
      doc.addEventListener('keydown', (e) => {
        if (e.code === 'Tab') { this.turbo = true; e.preventDefault(); return; }
        if (e.code === 'F2') { this.saveState(); e.preventDefault(); return; }
        if (e.code === 'F4') { this.loadState(); e.preventDefault(); return; }
        if (e.code === 'KeyP' && !e.ctrlKey) { this.togglePause(); return; }
        const button = KEY_MAP[e.code];
        if (button) {
          this.keys |= SNES.BUTTONS[button];
          if (e.code !== 'Backspace') e.preventDefault();
        }
      });
      doc.addEventListener('keyup', (e) => {
        if (e.code === 'Tab') { this.turbo = false; e.preventDefault(); return; }
        const button = KEY_MAP[e.code];
        if (button) this.keys &= ~SNES.BUTTONS[button];
      });
      global.addEventListener('blur', () => {
        this.keys = 0; this.pads[0] = 0; this.pads[1] = 0; this.turbo = false;
      });

      // Botões na tela (toque).
      doc.querySelectorAll('[data-button]').forEach((el) => {
        const bit = SNES.BUTTONS[el.dataset.button];
        const press = (on) => (e) => { e.preventDefault(); if (on) this.keys |= bit; else this.keys &= ~bit; };
        el.addEventListener('touchstart', press(true), { passive: false });
        el.addEventListener('touchend', press(false), { passive: false });
        el.addEventListener('mousedown', press(true));
        el.addEventListener('mouseup', press(false));
        el.addEventListener('mouseleave', press(false));
      });
    }

    /* Combina teclado (só porta 1) com o estado atual dos gamepads. */
    pollGamepads() {
      const gamepads = global.navigator.getGamepads ? global.navigator.getGamepads() : [];
      for (let port = 0; port < 2; port++) {
        let state = port === 0 ? this.keys : 0;
        const gp = gamepads[port];
        if (gp) {
          for (const [index, name] of Object.entries(PAD_MAP)) {
            if (gp.buttons[index] && gp.buttons[index].pressed) state |= SNES.BUTTONS[name];
          }
          const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
          if (ax < -0.5) state |= SNES.BUTTONS.LEFT;
          if (ax > 0.5) state |= SNES.BUTTONS.RIGHT;
          if (ay < -0.5) state |= SNES.BUTTONS.UP;
          if (ay > 0.5) state |= SNES.BUTTONS.DOWN;
        }
        this.pads[port] = state;
      }
    }

    /* -------------------------------------------------------- estados ---- */
    saveState() {
      if (!this.system.rom) return;
      try {
        const state = this.system.saveState();
        const json = JSON.stringify(state);
        localStorage.setItem('snes-state:' + this.system.rom.title, json);
        this.setStatus('Estado salvo (F2). Use F4 para carregar.');
      } catch (err) {
        this.setStatus('Não foi possível salvar o estado: ' + err.message, true);
      }
    }

    loadState() {
      if (!this.system.rom) return;
      try {
        const json = localStorage.getItem('snes-state:' + this.system.rom.title);
        if (!json) { this.setStatus('Nenhum estado salvo para este jogo.', true); return; }
        this.system.loadState(JSON.parse(json));
        this.setStatus('Estado carregado.');
      } catch (err) {
        this.setStatus('Estado inválido: ' + err.message, true);
      }
    }

    /* ------------------------------------------------------------ ajustes */
    applyPreset(name) {
      const preset = PRESETS[name];
      if (!preset) return;
      const opts = Object.assign({}, SNES.Renderer.DEFAULTS, preset.opts);
      this.renderer.setOptions(opts);
      this.syncControls();
      $('preset').value = name;
    }

    /* Reflete os valores do renderer nos controles da barra lateral. */
    syncControls() {
      const o = this.renderer.options;
      const set = (id, value) => { const el = $(id); if (el) el.value = value; };
      set('filter', o.filter);
      set('filterStrength', o.filterStrength);
      set('internalScale', o.internalScale);
      set('sharpen', o.sharpen);
      set('bloom', o.bloom);
      set('scanline', o.scanline);
      set('scanlineBeam', o.scanlineBeam);
      set('maskType', o.maskType);
      set('maskStrength', o.maskStrength);
      set('curvature', o.curvature);
      set('vignette', o.vignette);
      set('ntsc', o.ntsc);
      set('saturation', o.saturation);
      set('contrast', o.contrast);
      set('brightness', o.brightness);
      set('gamma', o.gamma);
      set('aspect', o.aspect);
      doc.querySelectorAll('[data-value-for]').forEach((el) => {
        const src = $(el.dataset.valueFor);
        if (src) el.textContent = Number(src.value).toFixed(2).replace(/\.00$/, '');
      });
    }

    bindUI() {
      $('fileInput').addEventListener('change', (e) => {
        if (e.target.files[0]) this.openFile(e.target.files[0]);
      });
      $('btnOpen').addEventListener('click', () => $('fileInput').click());

      // Arrastar e soltar em qualquer lugar da página.
      ['dragenter', 'dragover'].forEach((type) => doc.addEventListener(type, (e) => {
        e.preventDefault();
        doc.body.classList.add('dragging');
      }));
      ['dragleave', 'drop'].forEach((type) => doc.addEventListener(type, (e) => {
        e.preventDefault();
        if (type === 'drop' && e.dataTransfer.files[0]) this.openFile(e.dataTransfer.files[0]);
        doc.body.classList.remove('dragging');
      }));

      $('btnDemo').addEventListener('click', () => {
        this.loadRom(SNES.buildDemoRom(), 'supernova-demo.sfc');
      });
      $('btnPause').addEventListener('click', () => this.togglePause());
      $('btnReset').addEventListener('click', () => {
        if (!this.system.rom) return;
        this.system.reset();
        this.setStatus('Console reiniciado.');
      });
      $('btnState').addEventListener('click', () => this.saveState());
      $('btnLoadState').addEventListener('click', () => this.loadState());
      $('btnShot').addEventListener('click', () => this.takeScreenshot());
      $('btnFullscreen').addEventListener('click', () => {
        const el = $('stage');
        if (doc.fullscreenElement) doc.exitFullscreen();
        else if (el.requestFullscreen) el.requestFullscreen();
      });

      $('preset').addEventListener('change', (e) => this.applyPreset(e.target.value));

      const bindOption = (id, key, transform = Number) => {
        const el = $(id);
        if (!el) return;
        el.addEventListener('input', () => {
          this.renderer.setOptions({ [key]: transform(el.value) });
          const label = doc.querySelector(`[data-value-for="${id}"]`);
          if (label) label.textContent = Number(el.value).toFixed(2).replace(/\.00$/, '');
        });
      };

      $('filter').addEventListener('change', (e) => {
        this.renderer.setOptions({ filter: e.target.value });
        // Filtros de multiplicação fixa combinam melhor com sua própria escala.
        const def = SNES.SHADERS.FILTERS[e.target.value];
        if (def && def.scale > 1) {
          this.renderer.setOptions({ internalScale: def.scale });
          $('internalScale').value = def.scale;
          const label = doc.querySelector('[data-value-for="internalScale"]');
          if (label) label.textContent = def.scale;
        }
      });
      bindOption('filterStrength', 'filterStrength');
      bindOption('internalScale', 'internalScale');
      bindOption('sharpen', 'sharpen');
      bindOption('bloom', 'bloom');
      bindOption('scanline', 'scanline');
      bindOption('scanlineBeam', 'scanlineBeam');
      bindOption('maskStrength', 'maskStrength');
      bindOption('curvature', 'curvature');
      bindOption('vignette', 'vignette');
      bindOption('ntsc', 'ntsc');
      bindOption('saturation', 'saturation');
      bindOption('contrast', 'contrast');
      bindOption('brightness', 'brightness');
      bindOption('gamma', 'gamma');
      $('maskType').addEventListener('change', (e) =>
        this.renderer.setOptions({ maskType: Number(e.target.value) }));
      $('aspect').addEventListener('change', (e) =>
        this.renderer.setOptions({ aspect: e.target.value }));

      // Régua de comparação antes/depois.
      const compare = $('compare');
      const comparePos = $('comparePos');
      const updateCompare = () => {
        this.renderer.setOptions({ split: compare.checked ? Number(comparePos.value) : -1 });
        comparePos.disabled = !compare.checked;
      };
      compare.addEventListener('change', updateCompare);
      comparePos.addEventListener('input', updateCompare);

      $('volume').addEventListener('input', (e) => this.audio.setVolume(Number(e.target.value)));
      $('mute').addEventListener('change', (e) => this.audio.setEnabled(!e.target.checked));

      $('btnPanel').addEventListener('click', () => doc.body.classList.toggle('panel-hidden'));

      global.addEventListener('beforeunload', () => this.saveSram());
      $('screen').addEventListener('click', () => this.audio.start());

      if (!this.renderer.usesWebGL) {
        this.setStatus('Sem WebGL2: os filtros de imagem ficam indisponíveis neste navegador.', true);
        doc.body.classList.add('no-webgl');
      }
    }

    togglePause() {
      if (!this.running) return;
      this.paused = !this.paused;
      $('btnPause').textContent = this.paused ? '▶ Continuar' : '⏸ Pausar';
      this.setStatus(this.paused ? 'Pausado.' : 'Rodando.');
    }

    takeScreenshot() {
      if (!this.system.rom) return;
      const url = this.renderer.screenshot();
      const a = doc.createElement('a');
      a.href = url;
      a.download = `${this.system.rom.title.replace(/\s+/g, '_') || 'snes'}.png`;
      a.click();
      this.setStatus('Captura salva.');
    }

    setStatus(text, warn = false) {
      const el = $('status');
      el.textContent = text;
      el.classList.toggle('warn', warn);
    }
  }

  App.PRESETS = PRESETS;
  SNES.App = App;
  global.addEventListener('DOMContentLoaded', () => { global.snesApp = new App(); });
})(typeof window !== 'undefined' ? window : globalThis);
