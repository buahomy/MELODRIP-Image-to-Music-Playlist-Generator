// Draws the meditating figure from the video with its pale studio background
// keyed out on the GPU, so only the person floats over the stars. Bright
// pixels with little colour become transparent; the dark glossy figure and its
// iridescent highlights stay.

const VERT = `attribute vec2 p; varying vec2 uv;
void main(){ uv = vec2((p.x+1.0)*0.5, 1.0-(p.y+1.0)*0.5); gl_Position = vec4(p,0.0,1.0); }`;
const FRAG = `precision mediump float; varying vec2 uv; uniform sampler2D tex;
void main(){
  vec4 c = texture2D(tex, uv);
  float lum = dot(c.rgb, vec3(0.299, 0.587, 0.114));
  float sat = max(max(c.r,c.g),c.b) - min(min(c.r,c.g),c.b);
  float bg = smoothstep(0.62, 0.8, lum) * (1.0 - smoothstep(0.12, 0.3, sat));
  float a = 1.0 - bg;
  gl_FragColor = vec4(c.rgb * a, a);
}`;

export function startFigure(canvas: HTMLCanvasElement, video: HTMLVideoElement) {
  const gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true });
  if (!gl) return null;
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
    gl.texParameteri(gl.TEXTURE_2D, k, v);

  let frame = 0;
  const draw = () => {
    frame = requestAnimationFrame(draw);
    if (video.readyState < 2) return;
    const w = video.videoWidth, h = video.videoHeight;
    if (canvas.width !== w) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  frame = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(frame);
    gl.getExtension("WEBGL_lose_context")?.loseContext(); // iOS caps live WebGL contexts
  };
}
