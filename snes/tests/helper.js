/* Carrega os módulos do emulador no escopo global do Node para os testes. */
'use strict';
const path = require('path');

const FILES = [
  'core/rom.js', 'core/cpu.js', 'core/ppu.js', 'core/dsp.js', 'core/spc700.js',
  'core/apu.js', 'core/bus.js', 'core/snes.js', 'demo/demo.js',
];

for (const file of FILES) require(path.join(__dirname, '..', 'js', file));

/* Cria um sistema mínimo com uma ROM LoROM contendo `code` em $008000. */
function systemWithCode(code, options = {}) {
  const size = options.size || 0x8000;
  const data = new Uint8Array(size);
  data.set(code, 0);

  const h = 0x7fb0;
  const title = (options.title || 'TESTE').padEnd(21, ' ');
  for (let i = 0; i < 21; i++) data[h + 0x10 + i] = title.charCodeAt(i);
  data[h + 0x25] = 0x20;
  data[h + 0x27] = 0x08;
  data[h + 0x28] = options.ramSizeCode || 0x00;
  data[h + 0x29] = 0x01;
  data[h + 0x2e] = 0xff; data[h + 0x2f] = 0xff;
  data[h + 0x4c] = 0x00; data[h + 0x4d] = 0x80; // reset em $8000

  const rom = new SNES.Rom(data);
  const system = new SNES.System();
  system.loadRom(rom);
  return system;
}

/* Executa `count` instruções da CPU. */
function stepCpu(system, count) {
  for (let i = 0; i < count; i++) system.cpu.step();
}

/* Cor RGB de um pixel do framebuffer. */
function pixel(system, x, y) {
  const o = (y * 256 + x) * 4;
  const fb = system.frameBuffer;
  return [fb[o], fb[o + 1], fb[o + 2]];
}

module.exports = { SNES: global.SNES, systemWithCode, stepCpu, pixel };
