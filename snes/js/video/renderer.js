/* =========================================================================
   renderer.js — Saída de vídeo em WebGL2 com dois passos: ampliação por
   filtro e acabamento (CRT, nitidez, cor). Cai para canvas 2D quando o
   navegador não tem WebGL2.
   ========================================================================= */
(function (global) {
  'use strict';
  const SNES = (global.SNES = global.SNES || {});

  const QUAD = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);

  const DEFAULTS = {
    filter: 'xbr',
    filterStrength: 1.0,
    internalScale: 4,       // multiplicador da textura intermediária
    sharpen: 0.15,
    bloom: 0.12,
    scanline: 0.0,
    scanlineBeam: 0.5,
    maskType: 0,
    maskStrength: 0.25,
    curvature: 0.0,
    vignette: 0.0,
    ntsc: 0.0,
    saturation: 1.05,
    contrast: 1.02,
    brightness: 0.0,
    gamma: 1.0,
    split: -1,              // < 0 desliga a régua de comparação
    aspect: '4:3',          // '4:3', '8:7' ou 'integer'
  };

  function compile(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error('Falha ao compilar shader: ' + log);
    }
    return shader;
  }

  function link(gl, vsSource, fsSource) {
    const program = gl.createProgram();
    const vs = compile(gl, gl.VERTEX_SHADER, vsSource);
    const fs = compile(gl, gl.FRAGMENT_SHADER, fsSource);
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.bindAttribLocation(program, 0, 'aPos');
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error('Falha ao ligar programa: ' + gl.getProgramInfoLog(program));
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    // Cache das localizações de uniformes usadas pelo pipeline.
    const uniforms = {};
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(program, i);
      uniforms[info.name] = gl.getUniformLocation(program, info.name);
    }
    return { program, uniforms };
  }

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.options = Object.assign({}, DEFAULTS);
      this.sourceWidth = 256;
      this.sourceHeight = 224;
      this.gl = canvas.getContext('webgl2', {
        alpha: false, antialias: false, depth: false,
        preserveDrawingBuffer: true, powerPreference: 'high-performance',
      });

      if (!this.gl) {
        this.fallback = canvas.getContext('2d');
        this.fallbackImage = null;
        return;
      }
      this.initGL();
    }

    get usesWebGL() { return !!this.gl; }

    initGL() {
      const gl = this.gl;
      this.vao = gl.createVertexArray();
      gl.bindVertexArray(this.vao);
      this.quadBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, QUAD, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

      // Textura de origem (framebuffer do PPU).
      this.sourceTexture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.sourceTexture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

      // Alvo intermediário do primeiro passo.
      this.stageTexture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.stageTexture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      this.framebuffer = gl.createFramebuffer();
      this.stageWidth = 0;
      this.stageHeight = 0;

      this.programs = {};
      this.postProgram = link(gl, SNES.SHADERS.VERTEX, SNES.SHADERS.POST);
      this.setFilter(this.options.filter);
    }

    filterProgram(name) {
      const gl = this.gl;
      if (!this.programs[name]) {
        const def = SNES.SHADERS.FILTERS[name];
        if (!def) throw new Error('Filtro desconhecido: ' + name);
        this.programs[name] = link(gl, SNES.SHADERS.VERTEX_PASS, def.source);
      }
      return this.programs[name];
    }

    setFilter(name) {
      if (!SNES.SHADERS.FILTERS[name]) return;
      this.options.filter = name;
      if (!this.gl) return;
      this.filterProgram(name); // compila sob demanda
      const def = SNES.SHADERS.FILTERS[name];
      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, this.sourceTexture);
      const mode = def.linear ? gl.LINEAR : gl.NEAREST;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mode);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mode);
    }

    setOptions(opts) {
      Object.assign(this.options, opts);
      if (opts.filter) this.setFilter(opts.filter);
    }

    /* Dimensão do quadro na tela respeitando a proporção escolhida. */
    layout(canvasWidth, canvasHeight) {
      const src = this.sourceWidth / this.sourceHeight;
      let ratio;
      switch (this.options.aspect) {
        case '8:7': ratio = src; break;
        case 'integer': {
          const scale = Math.max(1, Math.min(
            Math.floor(canvasWidth / this.sourceWidth),
            Math.floor(canvasHeight / this.sourceHeight)));
          const w = this.sourceWidth * scale;
          const h = this.sourceHeight * scale;
          return { x: Math.floor((canvasWidth - w) / 2), y: Math.floor((canvasHeight - h) / 2), w, h };
        }
        default: ratio = 4 / 3; break;
      }
      let w = canvasWidth;
      let h = Math.round(w / ratio);
      if (h > canvasHeight) { h = canvasHeight; w = Math.round(h * ratio); }
      return { x: Math.floor((canvasWidth - w) / 2), y: Math.floor((canvasHeight - h) / 2), w, h };
    }

    resizeStage(width, height) {
      const gl = this.gl;
      if (this.stageWidth === width && this.stageHeight === height) return;
      this.stageWidth = width;
      this.stageHeight = height;
      // Trabalha sempre na unidade 0, que é reatribuída logo em seguida.
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.stageTexture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.stageTexture, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    /* Desenha um quadro. `pixels` é RGBA de 8 bits, largura x altura. */
    render(pixels, width, height) {
      this.sourceWidth = width;
      this.sourceHeight = height;
      if (!this.gl) return this.renderFallback(pixels, width, height);

      const gl = this.gl;
      const canvas = this.canvas;
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      const targetW = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const targetH = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      // O alvo intermediário é redimensionado antes de qualquer bind de
      // textura: assim a textura de destino nunca fica presa numa unidade
      // ativa durante o passo 1 (o que criaria um laço de realimentação).
      const scale = Math.max(1, Math.min(8, this.options.internalScale));
      const stageW = width * scale;
      const stageH = height * scale;
      gl.bindVertexArray(this.vao);
      this.resizeStage(stageW, stageH);

      // ---------------------------------------------------------- textura
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.sourceTexture);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      if (this.uploadedWidth !== width || this.uploadedHeight !== height) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE,
          pixels.subarray(0, width * height * 4));
        this.uploadedWidth = width;
        this.uploadedHeight = height;
      } else {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE,
          pixels.subarray(0, width * height * 4));
      }

      // ------------------------------------------------- passo 1: ampliação
      const filter = this.filterProgram(this.options.filter);
      gl.useProgram(filter.program);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
      gl.viewport(0, 0, stageW, stageH);
      gl.uniform1i(filter.uniforms.uTex, 0);
      if (filter.uniforms.uTexSize) gl.uniform2f(filter.uniforms.uTexSize, width, height);
      if (filter.uniforms.uOutSize) gl.uniform2f(filter.uniforms.uOutSize, stageW, stageH);
      if (filter.uniforms.uStrength) gl.uniform1f(filter.uniforms.uStrength, this.options.filterStrength);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // ------------------------------------------------ passo 2: acabamento
      const view = this.layout(canvas.width, canvas.height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.viewport(view.x, view.y, view.w, view.h);

      const post = this.postProgram;
      const o = this.options;
      gl.useProgram(post.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.stageTexture);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.sourceTexture);
      const u = post.uniforms;
      gl.uniform1i(u.uTex, 0);
      gl.uniform1i(u.uRaw, 1);
      gl.uniform2f(u.uTexSize, stageW, stageH);
      gl.uniform2f(u.uOutSize, view.w, view.h);
      gl.uniform2f(u.uSourceSize, width, height);
      gl.uniform1f(u.uSharpen, o.sharpen);
      gl.uniform1f(u.uBloom, o.bloom);
      gl.uniform1f(u.uScanline, o.scanline);
      gl.uniform1f(u.uScanlineBeam, o.scanlineBeam);
      gl.uniform1f(u.uMaskStrength, o.maskStrength);
      gl.uniform1i(u.uMaskType, o.maskType | 0);
      gl.uniform1f(u.uCurvature, o.curvature);
      gl.uniform1f(u.uVignette, o.vignette);
      gl.uniform1f(u.uNtsc, o.ntsc);
      gl.uniform1f(u.uSaturation, o.saturation);
      gl.uniform1f(u.uContrast, o.contrast);
      gl.uniform1f(u.uBrightness, o.brightness);
      gl.uniform1f(u.uGamma, o.gamma);
      gl.uniform1f(u.uSplit, o.split);
      gl.uniform1f(u.uScanlineCount, height);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return undefined;
    }

    renderFallback(pixels, width, height) {
      const ctx = this.fallback;
      if (!ctx) return;
      const canvas = this.canvas;
      if (canvas.width !== canvas.clientWidth || canvas.height !== canvas.clientHeight) {
        canvas.width = canvas.clientWidth;
        canvas.height = canvas.clientHeight;
      }
      if (!this.fallbackImage || this.fallbackImage.width !== width || this.fallbackImage.height !== height) {
        this.fallbackImage = ctx.createImageData(width, height);
        this.fallbackCanvas = global.document.createElement('canvas');
        this.fallbackCanvas.width = width;
        this.fallbackCanvas.height = height;
      }
      this.fallbackImage.data.set(pixels.subarray(0, width * height * 4));
      this.fallbackCanvas.getContext('2d').putImageData(this.fallbackImage, 0, 0);
      const view = this.layout(canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = this.options.filter !== 'nearest';
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(this.fallbackCanvas, view.x, view.y, view.w, view.h);
    }

    /* Captura o conteúdo atual do canvas em PNG. */
    screenshot() {
      return this.canvas.toDataURL('image/png');
    }
  }

  Renderer.DEFAULTS = DEFAULTS;
  SNES.Renderer = Renderer;
})(typeof window !== 'undefined' ? window : globalThis);
