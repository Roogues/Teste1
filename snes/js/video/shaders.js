/* =========================================================================
   shaders.js — Pipeline de melhoria de imagem em WebGL2.

   Passo 1 (ampliação): transforma os 256x224 originais em uma textura
   ampliada usando um dos algoritmos de escala.
   Passo 2 (acabamento): nitidez, brilho difuso, máscara de CRT, scanlines,
   curvatura, cor e a régua de comparação antes/depois.
   ========================================================================= */
(function (global) {
  'use strict';
  const SNES = (global.SNES = global.SNES || {});

  /* Vértice do passo final: a textura chega com a linha 0 no topo, enquanto o
     eixo Y do espaço de recorte cresce para cima — por isso o V é invertido. */
  const VERTEX = `#version 300 es
precision highp float;
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

  /* Vértice do passo de ampliação: escreve num framebuffer intermediário, que
     mantém a mesma orientação da textura de origem. Inverter aqui também
     desfaria a inversão do passo final. */
  const VERTEX_PASS = `#version 300 es
precision highp float;
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

  /* Cabeçalho comum aos filtros de ampliação. */
  const FILTER_HEADER = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uTex;
uniform vec2 uTexSize;     // tamanho da textura de origem em pixels
uniform vec2 uOutSize;     // tamanho do alvo em pixels
uniform float uStrength;   // intensidade do filtro (0 a 1)

vec3 fetch(vec2 uv) { return texture(uTex, uv).rgb; }
vec3 pix(vec2 base, float dx, float dy) {
  return texture(uTex, base + vec2(dx, dy) / uTexSize).rgb;
}
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
float dist(vec3 a, vec3 b) { return abs(dot(a - b, LUMA)) + 0.15 * length(a - b); }
bool same(vec3 a, vec3 b) { return dist(a, b) < 0.055; }
`;

  /* ---------------------------------------------------------- vizinho mais próximo */
  const F_NEAREST = FILTER_HEADER + `
void main() {
  vec2 texel = floor(vUv * uTexSize) + 0.5;
  fragColor = vec4(fetch(texel / uTexSize), 1.0);
}`;

  /* ------------------------------------------------------------------ bilinear */
  const F_BILINEAR = FILTER_HEADER + `
void main() {
  fragColor = vec4(fetch(vUv), 1.0);
}`;

  /* ------------------------------------------- bilinear nítido (sharp bilinear)
     Mantém o pixel quadrado e suaviza só a fronteira, na largura de um pixel
     da tela — elimina a irregularidade de escalas não inteiras sem borrar. */
  const F_SHARP_BILINEAR = FILTER_HEADER + `
void main() {
  vec2 scale = max(uOutSize / uTexSize, vec2(1.0));
  vec2 texel = vUv * uTexSize;
  vec2 texelFloor = floor(texel);
  vec2 s = fract(texel);
  vec2 regionRange = 0.5 - 0.5 / scale;
  vec2 centerDist = s - 0.5;
  vec2 f = (centerDist - clamp(centerDist, -regionRange, regionRange)) * scale + 0.5;
  fragColor = vec4(fetch((texelFloor + f) / uTexSize), 1.0);
}`;

  /* ---------------------------------------------------------------- Scale2x/EPX
     Regra clássica: um canto só é substituído quando os dois vizinhos
     ortogonais concordam e os opostos discordam. Sem cores novas. */
  const F_SCALE2X = FILTER_HEADER + `
void main() {
  vec2 texel = vUv * uTexSize;
  vec2 base = (floor(texel) + 0.5) / uTexSize;
  vec2 f = fract(texel);

  vec3 E = fetch(base);
  vec3 B = pix(base, 0.0, -1.0);
  vec3 D = pix(base, -1.0, 0.0);
  vec3 F = pix(base, 1.0, 0.0);
  vec3 H = pix(base, 0.0, 1.0);

  vec3 result = E;
  if (!same(B, H) && !same(D, F)) {
    if (f.x < 0.5 && f.y < 0.5) result = same(D, B) ? D : E;
    else if (f.x >= 0.5 && f.y < 0.5) result = same(B, F) ? F : E;
    else if (f.x < 0.5) result = same(D, H) ? D : E;
    else result = same(H, F) ? F : E;
  }
  fragColor = vec4(mix(E, result, uStrength), 1.0);
}`;

  /* ------------------------------------------------------------------ Scale3x */
  const F_SCALE3X = FILTER_HEADER + `
void main() {
  vec2 texel = vUv * uTexSize;
  vec2 base = (floor(texel) + 0.5) / uTexSize;
  vec2 f = floor(fract(texel) * 3.0); // sub-pixel 0,1,2 em cada eixo

  vec3 A = pix(base, -1.0, -1.0), B = pix(base, 0.0, -1.0), C = pix(base, 1.0, -1.0);
  vec3 D = pix(base, -1.0, 0.0),  E = fetch(base),          F = pix(base, 1.0, 0.0);
  vec3 G = pix(base, -1.0, 1.0),  H = pix(base, 0.0, 1.0),  I = pix(base, 1.0, 1.0);

  vec3 r = E;
  if (!same(D, F) && !same(B, H)) {
    if (f.y < 0.5) {
      if (f.x < 0.5)       r = same(D, B) ? D : E;
      else if (f.x < 1.5)  r = (same(D, B) && !same(E, C)) || (same(B, F) && !same(E, A)) ? B : E;
      else                 r = same(B, F) ? F : E;
    } else if (f.y < 1.5) {
      if (f.x < 0.5)       r = (same(D, B) && !same(E, G)) || (same(D, H) && !same(E, A)) ? D : E;
      else if (f.x < 1.5)  r = E;
      else                 r = (same(B, F) && !same(E, I)) || (same(H, F) && !same(E, C)) ? F : E;
    } else {
      if (f.x < 0.5)       r = same(D, H) ? D : E;
      else if (f.x < 1.5)  r = (same(D, H) && !same(E, I)) || (same(H, F) && !same(E, G)) ? H : E;
      else                 r = same(H, F) ? F : E;
    }
  }
  fragColor = vec4(mix(E, r, uStrength), 1.0);
}`;

  /* ---------------------------------------------------------------------- xBR
     Adaptação das regras de detecção de borda do xBR (Hyllian) em forma
     livre de escala: o quadrante do fragmento é reorientado para que uma
     única regra cubra as quatro diagonais. Curva as bordas em vez de
     escadeá-las, preservando o interior dos blocos de cor. */
  const F_XBR = FILTER_HEADER + `
void main() {
  vec2 texel = vUv * uTexSize;
  vec2 base = (floor(texel) + 0.5) / uTexSize;
  vec2 delta = fract(texel) - 0.5;
  vec2 s = vec2(delta.x >= 0.0 ? 1.0 : -1.0, delta.y >= 0.0 ? 1.0 : -1.0);

  // Vizinhança reorientada: F é o vizinho horizontal do quadrante, H o vertical.
  vec3 E  = fetch(base);
  vec3 B  = pix(base,  0.0, -s.y);
  vec3 C  = pix(base,  s.x, -s.y);
  vec3 D  = pix(base, -s.x,  0.0);
  vec3 F  = pix(base,  s.x,  0.0);
  vec3 G  = pix(base, -s.x,  s.y);
  vec3 H  = pix(base,  0.0,  s.y);
  vec3 I  = pix(base,  s.x,  s.y);
  vec3 F4 = pix(base,  2.0 * s.x, 0.0);
  vec3 I4 = pix(base,  2.0 * s.x, s.y);
  vec3 H5 = pix(base,  0.0, 2.0 * s.y);
  vec3 I5 = pix(base,  s.x, 2.0 * s.y);

  // Peso das duas diagonais concorrentes.
  float weightEdge  = dist(E, C) + dist(E, G) + dist(I, H5) + dist(I, F4) + 4.0 * dist(H, F);
  float weightFlat  = dist(H, D) + dist(H, I5) + dist(F, I4) + dist(F, B) + 4.0 * dist(E, I);

  float edge = weightEdge < weightFlat ? 1.0 : 0.0;
  // Não interpola quando o vizinho do canto já é igual ao centro.
  if (same(E, F) && same(E, H)) edge = 0.0;

  vec3 neighbour = dist(E, F) <= dist(E, H) ? F : H;

  // O canto externo do quadrante (|dx|+|dy| > 0.5) recebe a cor do vizinho,
  // com uma faixa de transição do tamanho de um pixel de saída.
  float corner = abs(delta.x) + abs(delta.y);
  float aa = clamp(1.0 / max(uOutSize.x / uTexSize.x, 1.0), 0.02, 0.35);
  float t = smoothstep(0.5 - aa, 0.5 + aa, corner);

  fragColor = vec4(mix(E, neighbour, t * edge * uStrength), 1.0);
}`;

  /* ------------------------------------------------- suavização direcional
     Média ponderada 3x3 guiada pelo gradiente local: tira o serrilhado de
     bordas diagonais mantendo áreas planas intactas. Útil combinado com
     escalas inteiras grandes. */
  const F_EDGE_AA = FILTER_HEADER + `
void main() {
  vec2 texel = vUv * uTexSize;
  vec2 base = (floor(texel) + 0.5) / uTexSize;
  vec2 f = fract(texel) - 0.5;

  vec3 E = fetch(base);
  vec3 B = pix(base, 0.0, -1.0), H = pix(base, 0.0, 1.0);
  vec3 D = pix(base, -1.0, 0.0), F = pix(base, 1.0, 0.0);

  float gx = dot(F - D, LUMA);
  float gy = dot(H - B, LUMA);
  float mag = length(vec2(gx, gy));

  // Direção perpendicular ao gradiente = direção da borda.
  vec2 dir = mag > 0.001 ? normalize(vec2(-gy, gx)) : vec2(0.0);
  float along = dot(f, dir);
  vec3 blended = mix(E, mix(D, F, clamp(0.5 + along, 0.0, 1.0)), clamp(mag * 4.0, 0.0, 1.0));

  fragColor = vec4(mix(E, blended, uStrength * smoothstep(0.02, 0.25, mag)), 1.0);
}`;

  /* ================================================================ pós-processo */
  const POST = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTex;      // imagem já ampliada
uniform sampler2D uRaw;      // original 256x224, para a régua de comparação
uniform vec2 uTexSize;
uniform vec2 uOutSize;
uniform vec2 uSourceSize;

uniform float uSharpen;
uniform float uBloom;
uniform float uScanline;
uniform float uScanlineBeam;
uniform float uMaskStrength;
uniform int   uMaskType;      // 0 nenhum, 1 grade Trinitron, 2 shadow mask, 3 slot mask
uniform float uCurvature;
uniform float uVignette;
uniform float uNtsc;
uniform float uSaturation;
uniform float uContrast;
uniform float uBrightness;
uniform float uGamma;
uniform float uSplit;         // < 0 desliga a comparação
uniform float uScanlineCount; // linhas visíveis da imagem original

const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

vec2 curve(vec2 uv) {
  if (uCurvature <= 0.0) return uv;
  vec2 c = uv * 2.0 - 1.0;
  float r2 = dot(c, c);
  c *= 1.0 + uCurvature * r2 * 0.35;
  return c * 0.5 + 0.5;
}

vec3 sampleSharp(vec2 uv) {
  vec3 c = texture(uTex, uv).rgb;
  if (uSharpen <= 0.0) return c;
  // Máscara de nitidez: subtrai a média dos vizinhos.
  vec2 px = 1.0 / uTexSize;
  vec3 blur = texture(uTex, uv + vec2(px.x, 0.0)).rgb
            + texture(uTex, uv - vec2(px.x, 0.0)).rgb
            + texture(uTex, uv + vec2(0.0, px.y)).rgb
            + texture(uTex, uv - vec2(0.0, px.y)).rgb;
  blur *= 0.25;
  return clamp(c + (c - blur) * uSharpen * 1.6, 0.0, 1.0);
}

vec3 bloomSample(vec2 uv) {
  if (uBloom <= 0.0) return vec3(0.0);
  vec2 px = 3.0 / uTexSize;
  vec3 sum = vec3(0.0);
  for (int y = -2; y <= 2; y++) {
    for (int x = -2; x <= 2; x++) {
      vec3 c = texture(uTex, uv + vec2(float(x), float(y)) * px).rgb;
      float b = max(0.0, dot(c, LUMA) - 0.55);
      sum += c * b;
    }
  }
  return sum * (1.0 / 25.0) * uBloom * 3.0;
}

vec3 ntscBleed(vec2 uv, vec3 base) {
  if (uNtsc <= 0.0) return base;
  // Sangramento de croma para a direita, como num sinal composto.
  vec2 px = vec2(2.0 / uTexSize.x, 0.0);
  vec3 a = texture(uTex, uv - px).rgb;
  vec3 b = texture(uTex, uv - px * 2.0).rgb;
  vec3 chroma = (a * 0.6 + b * 0.4);
  float lumaBase = dot(base, LUMA);
  vec3 mixed = vec3(lumaBase) + (chroma - vec3(dot(chroma, LUMA)));
  return mix(base, mixed, uNtsc * 0.75);
}

vec3 applyMask(vec3 color, vec2 fragPos) {
  if (uMaskType == 0 || uMaskStrength <= 0.0) return color;
  vec3 mask = vec3(1.0);
  if (uMaskType == 1) {                       // grade de abertura (Trinitron)
    float i = mod(fragPos.x, 3.0);
    mask = i < 1.0 ? vec3(1.0, 0.55, 0.55)
         : i < 2.0 ? vec3(0.55, 1.0, 0.55)
                   : vec3(0.55, 0.55, 1.0);
  } else if (uMaskType == 2) {                // shadow mask
    float i = mod(fragPos.x, 2.0);
    float j = mod(fragPos.y, 2.0);
    mask = i < 1.0 ? (j < 1.0 ? vec3(1.0, 0.6, 0.6) : vec3(0.6, 0.6, 1.0))
                   : (j < 1.0 ? vec3(0.6, 1.0, 0.6) : vec3(1.0, 1.0, 0.6));
  } else {                                     // slot mask
    float i = mod(fragPos.x, 4.0);
    float j = mod(fragPos.y + (i < 2.0 ? 0.0 : 2.0), 4.0);
    float dim = j < 2.0 ? 1.0 : 0.7;
    mask = (i < 1.0 ? vec3(1.0, 0.6, 0.6)
          : i < 2.0 ? vec3(0.6, 1.0, 0.6)
          : i < 3.0 ? vec3(0.6, 0.6, 1.0)
                    : vec3(0.8)) * dim;
  }
  return color * mix(vec3(1.0), mask, uMaskStrength);
}

vec3 applyScanlines(vec3 color, vec2 uv) {
  if (uScanline <= 0.0) return color;
  float line = uv.y * uScanlineCount;
  float d = abs(fract(line) - 0.5) * 2.0;
  float beam = mix(1.0, 1.0 - pow(d, uScanlineBeam * 4.0 + 1.0), uScanline);
  // Linhas claras perdem menos brilho: imita o ganho do fósforo.
  float luma = dot(color, LUMA);
  return color * mix(beam, 1.0, luma * 0.35 * uScanline);
}

vec3 grade(vec3 c) {
  c = pow(max(c, 0.0), vec3(1.0 / max(uGamma, 0.01)));
  float l = dot(c, LUMA);
  c = mix(vec3(l), c, uSaturation);
  c = (c - 0.5) * uContrast + 0.5 + uBrightness;
  return clamp(c, 0.0, 1.0);
}

void main() {
  vec2 uv = curve(vUv);
  vec2 fragPos = vUv * uOutSize;

  // Fora da tela curvada fica preto (moldura do tubo).
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    fragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  // Lado esquerdo da régua mostra a imagem original sem tratamento.
  if (uSplit >= 0.0 && vUv.x < uSplit) {
    vec3 raw = texture(uRaw, uv).rgb;
    float edge = smoothstep(uSplit - 0.0015, uSplit, vUv.x);
    fragColor = vec4(mix(raw, vec3(1.0), edge), 1.0);
    return;
  }

  vec3 color = sampleSharp(uv);
  color = ntscBleed(uv, color);
  color += bloomSample(uv);
  color = applyScanlines(color, uv);
  color = applyMask(color, fragPos);
  color = grade(color);

  if (uVignette > 0.0) {
    vec2 c = uv * 2.0 - 1.0;
    float v = 1.0 - uVignette * dot(c, c) * 0.35;
    color *= clamp(v, 0.0, 1.0);
  }

  fragColor = vec4(color, 1.0);
}`;

  SNES.SHADERS = {
    VERTEX,
    VERTEX_PASS,
    POST,
    FILTERS: {
      nearest: { name: 'Pixel puro', source: F_NEAREST, linear: false, scale: 1 },
      bilinear: { name: 'Suavizado (bilinear)', source: F_BILINEAR, linear: true, scale: 1 },
      sharp: { name: 'Bilinear nítido', source: F_SHARP_BILINEAR, linear: true, scale: 1 },
      scale2x: { name: 'Scale2x / EPX', source: F_SCALE2X, linear: false, scale: 2 },
      scale3x: { name: 'Scale3x', source: F_SCALE3X, linear: false, scale: 3 },
      xbr: { name: 'xBR (bordas curvas)', source: F_XBR, linear: false, scale: 4 },
      edgeaa: { name: 'Antisserrilhado direcional', source: F_EDGE_AA, linear: false, scale: 3 },
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
