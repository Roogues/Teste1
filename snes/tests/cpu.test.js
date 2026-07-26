/* Testes do núcleo 65816: modos, flags, aritmética e pilha. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { systemWithCode, stepCpu } = require('./helper');

test('após o reset a CPU inicia em modo de emulação no vetor de reset', () => {
  const sys = systemWithCode([0xea]);
  assert.strictEqual(sys.cpu.e, 1);
  assert.strictEqual(sys.cpu.PC, 0x8000);
  assert.strictEqual(sys.cpu.PB, 0);
  assert.strictEqual(sys.cpu.i, 1);
});

test('CLC + XCE entra em modo nativo e REP #$30 abre 16 bits', () => {
  const sys = systemWithCode([0x18, 0xfb, 0xc2, 0x30]);
  stepCpu(sys, 3);
  assert.strictEqual(sys.cpu.e, 0);
  assert.strictEqual(sys.cpu.m, 0);
  assert.strictEqual(sys.cpu.x, 0);
});

test('LDA imediato de 16 bits carrega os dois bytes e ajusta N/Z', () => {
  //            CLC   XCE   REP #$30   LDA #$8123
  const sys = systemWithCode([0x18, 0xfb, 0xc2, 0x30, 0xa9, 0x23, 0x81]);
  stepCpu(sys, 4);
  assert.strictEqual(sys.cpu.A, 0x8123);
  assert.strictEqual(sys.cpu.n, 1);
  assert.strictEqual(sys.cpu.z, 0);
});

test('ADC de 8 bits acerta carry e overflow', () => {
  //            SEC   LDA #$7F   ADC #$00   (0x7F + 0 + 1 = 0x80: overflow)
  const sys = systemWithCode([0x38, 0xa9, 0x7f, 0x69, 0x00]);
  stepCpu(sys, 3);
  assert.strictEqual(sys.cpu.A & 0xff, 0x80);
  assert.strictEqual(sys.cpu.v, 1, 'overflow deve ser sinalizado');
  assert.strictEqual(sys.cpu.n, 1);
  assert.strictEqual(sys.cpu.c, 0);
});

test('SBC de 8 bits: 0x50 - 0x30 = 0x20 com carry', () => {
  const sys = systemWithCode([0x38, 0xa9, 0x50, 0xe9, 0x30]);
  stepCpu(sys, 3);
  assert.strictEqual(sys.cpu.A & 0xff, 0x20);
  assert.strictEqual(sys.cpu.c, 1);
  assert.strictEqual(sys.cpu.v, 0);
});

test('ADC decimal (flag D) soma em BCD', () => {
  //            SED   CLC   LDA #$19   ADC #$01  => $20
  const sys = systemWithCode([0xf8, 0x18, 0xa9, 0x19, 0x69, 0x01]);
  stepCpu(sys, 4);
  assert.strictEqual(sys.cpu.A & 0xff, 0x20);
});

test('pilha: PHA/PLA preservam o acumulador de 16 bits', () => {
  //            CLC XCE REP#$30 LDA #$1234 PHA LDA #$0000 PLA
  const sys = systemWithCode([0x18, 0xfb, 0xc2, 0x30, 0xa9, 0x34, 0x12,
                              0x48, 0xa9, 0x00, 0x00, 0x68]);
  stepCpu(sys, 8);
  assert.strictEqual(sys.cpu.A, 0x1234);
});

test('JSR/RTS voltam para a instrução seguinte', () => {
  //  $8000: JSR $8005 ; $8003: LDA #$AA ; $8005: RTS
  const sys = systemWithCode([0x20, 0x05, 0x80, 0xa9, 0xaa, 0x60]);
  stepCpu(sys, 1);
  assert.strictEqual(sys.cpu.PC, 0x8005);
  stepCpu(sys, 1);
  assert.strictEqual(sys.cpu.PC, 0x8003);
  stepCpu(sys, 1);
  assert.strictEqual(sys.cpu.A & 0xff, 0xaa);
});

test('endereçamento longo escreve na WRAM do banco $7E', () => {
  //  LDA #$5A ; STA $7E1234
  const sys = systemWithCode([0xa9, 0x5a, 0x8f, 0x34, 0x12, 0x7e]);
  stepCpu(sys, 2);
  assert.strictEqual(sys.bus.wram[0x1234], 0x5a);
});

test('página direta acompanha o registrador D', () => {
  //  CLC XCE REP#$20 LDA #$0200 TCD SEP#$20 LDA #$77 STA $10
  const sys = systemWithCode([0x18, 0xfb, 0xc2, 0x20, 0xa9, 0x00, 0x02, 0x5b,
                              0xe2, 0x20, 0xa9, 0x77, 0x85, 0x10]);
  stepCpu(sys, 8);
  assert.strictEqual(sys.bus.wram[0x0210], 0x77);
});

test('índices de 8 bits fazem wrap quando X está ativo', () => {
  //  LDX #$FF ; INX  => $00
  const sys = systemWithCode([0xa2, 0xff, 0xe8]);
  stepCpu(sys, 2);
  assert.strictEqual(sys.cpu.X, 0x00);
  assert.strictEqual(sys.cpu.z, 1);
});

test('branch relativo soma deslocamento com sinal', () => {
  //  $8000: BRA +2 ; $8002: (pulado) ; $8004: alvo
  const sys = systemWithCode([0x80, 0x02, 0xea, 0xea, 0xa9, 0x01]);
  stepCpu(sys, 1);
  assert.strictEqual(sys.cpu.PC, 0x8004);
});

test('MVN copia um bloco e deixa A em $FFFF', () => {
  //  CLC XCE REP#$30 LDA #$0003 LDX #$0000 LDY #$0100 MVN $7E,$7E
  const sys = systemWithCode([0x18, 0xfb, 0xc2, 0x30,
                              0xa9, 0x03, 0x00, 0xa2, 0x00, 0x00, 0xa0, 0x00, 0x01,
                              0x54, 0x7e, 0x7e]);
  for (let i = 0; i < 4; i++) sys.bus.wram[i] = 0x10 + i;
  stepCpu(sys, 6);
  // MVN repete até A dar a volta; roda 4 vezes (contagem = A + 1).
  for (let i = 0; i < 8; i++) sys.cpu.step();
  assert.deepStrictEqual(Array.from(sys.bus.wram.subarray(0x100, 0x104)), [0x10, 0x11, 0x12, 0x13]);
  assert.strictEqual(sys.cpu.A, 0xffff);
});

test('interrupção NMI empilha o contexto e salta pelo vetor', () => {
  const sys = systemWithCode([0x18, 0xfb, 0xea, 0xea, 0xea]);
  // Vetor NMI nativo ($00FFEA) aponta para $9000.
  sys.rom.data[0x7fea] = 0x00;
  sys.rom.data[0x7feb] = 0x90;
  stepCpu(sys, 2);              // entra em modo nativo
  const stackBefore = sys.cpu.S;
  sys.cpu.triggerNMI();
  sys.cpu.step();
  assert.strictEqual(sys.cpu.PC, 0x9000);
  assert.strictEqual(sys.cpu.S, (stackBefore - 4) & 0xffff, 'PB + PC + P na pilha');
  assert.strictEqual(sys.cpu.i, 1);
});
