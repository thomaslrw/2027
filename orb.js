// The glass orb in the hero: a WebGL sphere that refracts a warm, moving light,
// with a rainbow rim like real glass. It follows the pointer a little and pauses
// when it is off screen or the tab is hidden. Falls back to a CSS orb.

const canvas = document.getElementById("orb");
const gl = canvas && canvas.getContext("webgl", { premultipliedAlpha: false, antialias: true, alpha: true });

if (!gl) {
  document.body.classList.add("no-webgl");
} else {
  const vs = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;
  const fs = `
precision highp float;
uniform vec2 res; uniform float t; uniform vec2 m;

vec3 env(vec3 d){
  float a = t * 0.22;
  vec3 L = normalize(vec3(sin(a) * 0.55 + m.x * 0.5, 0.8 + m.y * 0.25, cos(a) * 0.5 + 0.35));
  vec3 L2 = normalize(vec3(-L.x * 0.8, -0.45, 0.6));
  vec3 orange = vec3(1.0, 0.42, 0.10);
  vec3 c = vec3(0.012, 0.010, 0.010);
  c += vec3(1.0, 0.97, 0.93) * pow(max(dot(d, L), 0.0), 140.0) * 14.0;      // key light
  c += vec3(1.0, 0.8, 0.6) * pow(max(dot(d, L), 0.0), 12.0) * 0.35;
  c += orange * pow(max(dot(d, L2), 0.0), 10.0) * 0.7;                   // warm fill from below
  c += orange * smoothstep(0.07, 0.0, abs(d.y + 0.12 + 0.04 * sin(t * 0.3))) * 0.45; // thin horizon line
  c += vec3(0.55, 0.62, 0.8) * pow(max(d.y, 0.0), 3.0) * 0.10;         // faint cool sky
  return c;
}

vec3 through(vec3 v, vec3 n, float ior){
  vec3 rd = refract(v, n, 1.0 / ior);
  float tt = -2.0 * dot(n, rd);
  vec3 q = n + tt * rd;
  vec3 rd2 = refract(rd, -q, ior);
  if (dot(rd2, rd2) < 0.001) rd2 = reflect(rd, -q);
  return rd2;
}

void main(){
  vec2 uv = (gl_FragCoord.xy - 0.5 * res) / min(res.x, res.y) * 2.0;
  float R = 0.74;
  vec2 p = uv / R;
  float r = length(p);
  vec3 col = vec3(0.0);
  float alpha = 0.0;

  // soft halo around the orb
  float halo = exp(-pow(max(r - 1.0, 0.0) * 3.2, 2.0)) * smoothstep(0.92, 1.02, r);
  col += vec3(1.0, 0.45, 0.12) * halo * 0.22;
  alpha = halo * 0.5;

  if (r < 1.0){
    vec3 n = normalize(vec3(p, sqrt(max(1.0 - r * r, 0.0))));
    vec3 v = vec3(0.0, 0.0, -1.0);
    float fr = 0.04 + 0.96 * pow(1.0 - n.z, 4.0);
    vec3 refl = env(reflect(v, n));
    vec3 tr = vec3(env(through(v, n, 1.42)).r, env(through(v, n, 1.47)).g, env(through(v, n, 1.53)).b);
    tr *= vec3(1.0, 0.86, 0.78);
    vec3 glass = mix(tr, refl, fr);

    // thin film rainbow on the rim
    float rim = smoothstep(0.80, 1.0, r);
    vec3 irid = 0.5 + 0.5 * cos(6.2831 * (r * 2.2 + p.y * 0.4 - t * 0.04 + vec3(0.0, 0.33, 0.67)));
    irid = mix(irid, vec3(1.0, 0.55, 0.25), 0.35);
    glass += irid * pow(rim, 2.0) * 0.30 * (0.45 + 0.55 * smoothstep(-0.7, 0.9, p.y));
    glass += vec3(1.0, 0.5, 0.15) * pow(rim, 8.0) * 0.45;
    glass += vec3(0.06, 0.065, 0.075) * (1.0 - r);   // faint body so it reads as glass
    // caustic: light focused through the glass into a bright V below the centre
    vec2 c0 = vec2(-0.25 * sin(t * 0.22) - 0.2 * m.x, -0.18 - 0.08 * m.y);
    vec2 q = p - c0;
    float vshape = exp(-pow(abs(q.y - abs(q.x) * 0.9), 1.0) * 14.0) * exp(-dot(q, q) * 5.0);
    float core = exp(-dot(q, q) * 60.0);
    glass += vec3(1.0, 0.92, 0.85) * (vshape * 0.55 + core * 0.9);
    glass += vec3(0.4, 0.55, 1.0) * exp(-dot(q - vec2(0.03, 0.0), q - vec2(0.03, 0.0)) * 25.0) * 0.12;
    // rainbow arc across the top inside the rim
    float arc = exp(-pow((r - 0.82) * 9.0, 2.0)) * smoothstep(-0.1, 0.6, p.y);
    vec3 bow = 0.5 + 0.5 * cos(6.2831 * (r * 3.2 - 2.4 + vec3(0.0, 0.33, 0.67)));
    glass += mix(bow, vec3(1.0, 0.6, 0.3), 0.4) * arc * 0.36;

    float edge = smoothstep(1.0, 0.985, r);
    col = mix(col, glass, edge);
    alpha = mix(alpha, 1.0, edge);
  }
  col = col / (1.0 + col * 0.35);          // soft tone map
  col = pow(col, vec3(0.92));
  gl_FragColor = vec4(col * alpha, alpha);
}`;

  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(prog);

  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    document.body.classList.add("no-webgl");
  } else {
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uRes = gl.getUniformLocation(prog, "res");
    const uT = gl.getUniformLocation(prog, "t");
    const uM = gl.getUniformLocation(prog, "m");
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    window.addEventListener("pointermove", (e) => {
      mouse.tx = (e.clientX / innerWidth) * 2 - 1;
      mouse.ty = -((e.clientY / innerHeight) * 2 - 1);
    }, { passive: true });

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      const size = canvas.clientWidth || 560;
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    window.addEventListener("resize", resize);

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let visible = true;
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(canvas);
    const start = performance.now();

    const frame = (now) => {
      if (visible && !document.hidden) {
        mouse.x += (mouse.tx - mouse.x) * 0.04;
        mouse.y += (mouse.ty - mouse.y) * 0.04;
        gl.uniform2f(uRes, canvas.width, canvas.height);
        gl.uniform1f(uT, still ? 6 : (now - start) / 1000);
        gl.uniform2f(uM, mouse.x, mouse.y);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      if (!still) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    document.body.classList.add("has-orb");
  }
}
