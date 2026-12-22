/*
 * Sheets of paper in real 3D for the home page: one small WebGL2 program, no library. Every sheet moves in
 * the vertex shader (one instanced draw call), so the main thread only sets a few numbers per frame. Loaded
 * on demand by paper-scene.tsx, never part of the first paint.
 */

type Vec3 = [number, number, number];
type Rgb = [number, number, number];

export type Sheet = {
  /** Where it floats, and where it lands when `progress` is 1. */
  from: Vec3;
  to: Vec3;
  /** Final rotation, Euler angles in radians. */
  turn: Vec3;
  /** 1 tumbles freely; near 0 stays facing the camera, so its text can be read. */
  tumble: number;
  size: number;
  color: Rgb;
  colorTo: Rgb;
  /** Picture in the atlas, or -1 for a plain sheet. */
  tile: number;
  /** With a picture on the back, the sheet turns over on its way and lands showing it. */
  back?: number;
  /**
   * A standing sheet that falls backwards over its bottom edge, like a domino, by this angle. It has three
   * pictures in a row from `tile`: standing, hit, and put up again with `raise(slot)`.
   */
  fall?: { angle: number; slot: number };
  /** When it leaves, 0–1; in order of the list when missing. Below 0 it is already there. */
  delay?: number;
  /** How far it circles on its way; 1 when missing. Below 0 it also lifts toward the viewer first. */
  swirl?: number;
};

export type PaperOptions = {
  /** Lays the sheets out for the canvas; `half` is half the visible width and height at depth 0. */
  layout: (half: [number, number]) => Sheet[];
  atlas?: { canvas: HTMLCanvasElement; cols: number; rows: number };
  /** How far apart in time the sheets land, 0–1. */
  stagger: number;
  /** How fast the drawn progress follows the target, per second. */
  follow: number;
  /** Moves the progress evenly, this much per second, in place of `follow`. */
  speed?: number;
  /** Turns the whole scene (Euler angles) and moves it, for a canvas of this half size. */
  view?: (half: [number, number]) => { turn: Vec3; shift: Vec3 };
  maxScale: number;
  /** Dims the top left corner behind a heading: its right and bottom edge, 0–1, for a narrow or wide canvas. */
  quiet?: (narrow: boolean) => [number, number];
};

export type Paper = {
  progress: (value: number, jump?: boolean) => void;
  scroll: (value: number) => void;
  pointer: (x: number, y: number) => void;
  raise: (slot: number) => void;
  run: (on: boolean) => void;
  destroy: () => void;
};

const DISTANCE = 10;
const HALF_FOV = Math.tan((17.5 * Math.PI) / 180);

const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec2 corner;
layout(location=1) in vec4 from;
layout(location=2) in vec3 to;
layout(location=3) in vec4 turn;
layout(location=4) in vec4 seed;
layout(location=5) in vec4 look;
layout(location=6) in vec3 color;
layout(location=7) in vec3 colorTo;
layout(location=8) in vec2 fall;
uniform float time, progress, stagger, aspect, scroll, push;
uniform vec2 pointer, halfView;
uniform float raised[8]; uniform vec4 view; uniform vec3 shift;
out vec2 uv; out vec3 world, tint, normal; flat out vec2 tile;
vec4 mul(vec4 a, vec4 b){return vec4(a.w*b.xyz+b.w*a.xyz+cross(a.xyz,b.xyz),a.w*b.w-dot(a.xyz,b.xyz));}
vec4 axis(vec3 v,float a){return vec4(v*sin(a*.5),cos(a*.5));}
vec3 spin(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
void main(){
  float raw=clamp(progress*(1.+stagger)-seed.x*stagger,0.,1.), k=raw;
  k=k*k*k*(k*(k*6.-15.)+10.);
  float loose=1.-k, tumble=look.x, size=look.y;
  tile=look.zw; uv=corner+.5; tint=mix(color,colorTo,k);

  float t=time*(.12+.16*seed.y)+seed.z*6.283;
  vec4 a=mul(axis(vec3(0,1,0),mix(sin(t)*.35,t*1.7+seed.y*6.,tumble)),
             axis(vec3(1,0,0),mix(cos(t*.8)*.25,t+seed.w*6.,tumble)));
  a=mul(axis(vec3(0,0,1),mix((seed.w-.5)*.7,seed.w*6.283,tumble)),a);
  vec4 b=turn; if(dot(a,b)<0.)b=-b;
  vec4 q=normalize(mix(a,b,k));
  bool flips=look.w>=0.;
  if(flips)q=mul(axis(vec3(0,1,0),k*3.14159),q);

  /* Paper is never flat: it curls while it falls and straightens when it lands. */
  vec3 p=vec3(corner.x*.72,corner.y,0.)*size;
  float bend=mix(.22,.75,tumble)*loose+.04*tumble+(flips?sin(k*3.1416)*.7:0.);
  float e=sin(t*2.+seed.x*9.)*bend, g=cos(t*1.6+seed.y*9.)*bend;
  p.z+=(corner.x*corner.x*e+corner.x*corner.y*g)*size;
  normal=spin(q,normalize(vec3(-(2.*corner.x*e+corner.y*g)/.72,-corner.x*g,1.)));

  vec3 c=mix(from.xyz+vec3(sin(t*1.3),cos(t),sin(t*.9))*vec3(.35,.4,.5)*mix(.5,1.,tumble),to,k);
  float swirl=sin(k*3.1416)*(.7+seed.y*1.4)*abs(from.w);
  c.xz=mat2(cos(swirl),-sin(swirl),sin(swirl),cos(swirl))*c.xz;
  c.z+=sin(k*3.1416)*(flips?1.6:from.w<0.?5.:(seed.w-.2)*3.*from.w);
  vec2 d=c.xy-pointer*halfView;
  c+=vec3(normalize(d+1e-4),.8)*exp(-dot(d,d)*.7)*.9*(loose+.12)*push;
  c.y+=scroll*(2.2+c.z*.5);

  if(fall.x!=0.){
    float up=raised[int(fall.y)];
    float down=raw<.8?raw*raw*1.5625:1.-sin((raw-.8)*15.708)*.06;
    tile=vec2(look.z+(up>.5?2.:raw>.3?1.:0.));
    vec4 h=axis(vec3(1,0,0),-fall.x*down*(1.-up));
    p=spin(h,vec3(corner.x*.72*size,(corner.y+.5)*size,corner.x*corner.x*.1*size))-vec3(0,.5*size,0);
    normal=spin(h,normalize(vec3(-corner.x*.28,0,1)));
    q=vec4(0,0,0,1); c=to;
  }
  world=spin(view,c+spin(q,p))+shift;
  normal=spin(view,normal);
  vec3 eye=world-vec3(pointer*vec2(.45,.3),${DISTANCE}.);
  gl_Position=vec4(eye.x/(${HALF_FOV.toFixed(5)}*aspect),eye.y/${HALF_FOV.toFixed(5)},(-eye.z*1.00334-.20033),-eye.z);
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 uv; in vec3 world, tint, normal; flat in vec2 tile;
uniform sampler2D atlas; uniform float fog;
uniform vec3 fogColor;
uniform vec2 quiet, pixels, grid;
out vec4 result;
void main(){
  vec3 n=normalize(gl_FrontFacing?normal:-normal);
  vec3 light=normalize(vec3(-.45,.75,.8)), view=normalize(vec3(0,0,${DISTANCE}.)-world);
  float lit=.6+.46*max(dot(n,light),0.);
  float shine=pow(max(dot(n,normalize(light+view)),0.),28.)*.14;
  vec3 c=tint;
  float face=gl_FrontFacing?tile.x:tile.y;
  if(face>=0.){
    vec2 at=(vec2(mod(face,grid.x),floor(face/grid.x))+clamp(vec2(gl_FrontFacing?uv.x:1.-uv.x,1.-uv.y),.004,.996))/grid;
    c=textureGrad(atlas,at,dFdx(uv)/grid,dFdy(uv)/grid).rgb;
  }
  c=c*lit+shine;
  /* The light falls away behind the heading, so the text over the sheets stays readable. */
  vec2 at2=gl_FragCoord.xy/pixels;
  float hush=(1.-smoothstep(quiet.x-.12,quiet.x+.1,at2.x))*smoothstep(quiet.y-.12,quiet.y+.02,at2.y)*.86;
  result=vec4(mix(c,fogColor,max(hush,clamp((-world.z-1.)*fog,0.,.94))),1.);
}`;

/** The same "random" numbers on every visit. */
export function randomizer(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function quaternion([x, y, z]: Vec3) {
  const [cx, sx, cy, sy, cz, sz] = [x, y, z].flatMap((a) => [
    Math.cos(a / 2),
    Math.sin(a / 2),
  ]);
  return [
    sx * cy * cz - cx * sy * sz,
    cx * sy * cz + sx * cy * sz,
    cx * cy * sz - sx * sy * cz,
    cx * cy * cz + sx * sy * sz,
  ];
}

export const pause = () => new Promise((done) => setTimeout(done, 16));

export async function createPaper(
  canvas: HTMLCanvasElement,
  options: PaperOptions,
  fog: { amount: number; color: Rgb },
): Promise<Paper | null> {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
    // A computer without a graphics card keeps the plain page instead of a slow one.
    failIfMajorPerformanceCaveat: true,
  });
  if (!gl) return null;

  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  // The driver compiles on its own thread; asking for the result earlier would block the page.
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  await pause();
  while (
    parallel &&
    !gl.isContextLost() &&
    !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)
  )
    await pause();
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const at = (name: string) => gl.getUniformLocation(program, name);
  const u = {
    time: at("time"),
    progress: at("progress"),
    aspect: at("aspect"),
    scroll: at("scroll"),
    push: at("push"),
    pointer: at("pointer"),
    halfView: at("halfView"),
    quiet: at("quiet"),
    pixels: at("pixels"),
    view: at("view"),
    shift: at("shift"),
    raised: at("raised"),
  };
  gl.uniform1f(at("stagger"), options.stagger);
  gl.uniform1f(at("fog"), fog.amount);
  gl.uniform3fv(at("fogColor"), fog.color);
  gl.enable(gl.DEPTH_TEST);

  // One sheet: a 6 × 8 grid, enough for a soft bend.
  const [nx, ny] = [6, 8];
  const grid: number[] = [];
  for (let y = 0; y < ny; y++)
    for (let x = 0; x < nx; x++)
      for (const [dx, dy] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [0, 1],
        [1, 0],
        [1, 1],
      ])
        grid.push((x + dx) / nx - 0.5, (y + dy) / ny - 0.5);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(grid), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  const widths = [4, 3, 4, 4, 4, 3, 3, 2];
  const stride = widths.reduce((a, b) => a + b);
  let offset = 0;
  widths.forEach((width, index) => {
    gl.enableVertexAttribArray(index + 1);
    gl.vertexAttribPointer(
      index + 1,
      width,
      gl.FLOAT,
      false,
      stride * 4,
      offset * 4,
    );
    gl.vertexAttribDivisor(index + 1, 1);
    offset += width;
  });

  if (options.atlas) {
    gl.uniform2f(at("grid"), options.atlas.cols, options.atlas.rows);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      options.atlas.canvas,
    );
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR,
    );
    const sharp = gl.getExtension("EXT_texture_filter_anisotropic");
    if (sharp)
      gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  }

  let count = 0;
  let scale = Math.min(devicePixelRatio, options.maxScale);
  let dirty = true;
  const measure = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    dirty = false;
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const half: [number, number] = [
      DISTANCE * HALF_FOV * (w / h),
      DISTANCE * HALF_FOV,
    ];
    gl.uniform1f(u.aspect, w / h);
    gl.uniform2f(u.pixels, canvas.width, canvas.height);
    gl.uniform2fv(u.quiet, options.quiet?.(w < h) ?? [-1, 2]);
    gl.uniform2fv(u.halfView, half);
    const view = options.view?.(half);
    gl.uniform4fv(u.view, quaternion(view?.turn ?? [0, 0, 0]));
    gl.uniform3fv(u.shift, view?.shift ?? [0, 0, 0]);
    const random = randomizer(11);
    const sheets = options.layout(half);
    count = sheets.length;
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array(
        sheets.flatMap((s, i) => [
          ...s.from,
          s.swirl ?? 1,
          ...s.to,
          ...quaternion(s.turn),
          s.delay ?? i / count,
          random(),
          random(),
          random(),
          s.tumble,
          s.size,
          s.tile,
          s.back ?? -1,
          ...s.color,
          ...s.colorTo,
          s.fall?.angle ?? 0,
          s.fall?.slot ?? 0,
        ]),
      ),
      gl.STATIC_DRAW,
    );
  };
  const resize = new ResizeObserver(() => (dirty = true));
  resize.observe(canvas);

  let frame = 0;
  let last = 0;
  let time = 20;
  let slow = 0;
  let target = 0;
  let shown = 0;
  let scrolled = 0;
  // The pointer pushes sheets away only once there is one.
  let pushing = 0;
  let push = 0;
  const up = new Set<number>();
  const raised = new Float32Array(8);
  const aim = [0, 0];
  const mouse = [0, 0];

  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    const gap = last ? now - last : 16;
    last = now;
    const step = Math.min(gap, 50) / 1000;
    time += step;
    // Too slow for this device: fewer pixels, the same picture.
    slow = gap > 26 && gap < 200 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 24 && scale > 0.75) {
      scale = Math.max(0.75, scale * 0.75);
      slow = 0;
      dirty = true;
    }
    if (dirty) measure();
    if (options.speed)
      shown +=
        Math.sign(target - shown) *
        Math.min(Math.abs(target - shown), step * options.speed);
    else shown += (target - shown) * (1 - Math.exp(-step * options.follow));
    for (const slot of up)
      raised[slot] += (1 - raised[slot]) * (1 - Math.exp(-step * 6));
    gl.uniform1fv(u.raised, raised);
    push += (pushing - push) * (1 - Math.exp(-step * 3));
    mouse[0] += (aim[0] - mouse[0]) * (1 - Math.exp(-step * 5));
    mouse[1] += (aim[1] - mouse[1]) * (1 - Math.exp(-step * 5));
    gl.uniform1f(u.time, time);
    gl.uniform1f(u.progress, shown);
    gl.uniform1f(u.scroll, scrolled);
    gl.uniform1f(u.push, push);
    gl.uniform2f(u.pointer, mouse[0], mouse[1]);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, nx * ny * 6, count);
  };

  return {
    progress: (value, jump) => {
      target = value;
      if (jump) shown = value;
    },
    scroll: (value) => {
      scrolled = value;
    },
    raise: (slot) => {
      up.add(slot);
    },
    pointer: (x, y) => {
      pushing = 1;
      aim[0] = x;
      aim[1] = y;
    },
    run: (on) => {
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
      if (on) frame = requestAnimationFrame(draw);
    },
    destroy: () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
