/*
 * The scroll story behind the first screens of / (hero-story.tsx) and /advokati (law-story.tsx); the styles
 * are in src/app/story.css. The stage stays pinned while four scenes slide over one another. Every
 * `[data-scene]` layer has a speed (`data-speed`): 1 moves with the page, below 1 lags behind (far away),
 * above 1 runs ahead (close). One blue block with a word in it (`mark`) travels through all of them: it grows
 * from the client's card to the full screen, lands in the slot of scene 1, then of scene 2, and ends as one
 * tile of a picture made of tiles. No library: transforms, a clip-path and one 2D canvas.
 */

type Rect = { x: number; y: number; w: number; h: number };
type Tile = { x: number; y: number; k: number; z: number; color?: string };

/** A tile in its own colour with a label: `[data-flag]` number N belongs to flag N. */
export type Flag = {
  /** Where on the picture, 0 to 1. */
  at: [number, number];
  color: string;
  /** Beside the tile by default. */
  label?: "above" | "below";
};

export type Story = {
  /** The word in the travelling block. */
  mark: string;
  /** The last picture: a word, or a drawing in a grid where one tile is 8 × 8 units. */
  picture:
    string | ((c: CanvasRenderingContext2D, w: number, h: number) => void);
  /** The tile that the travelling block becomes, 0 to 1. */
  home: [number, number];
  /** Written on the tiles while they are still close. */
  names: string[];
  amount: (k: number) => string;
  size: (
    w: number,
    h: number,
    phone: boolean,
    textHeight: number,
  ) => { cols: number; rows: number; w: number; h: number };
  flags: (phone: boolean) => Flag[];
  /** Scene 2 holds still while its own time runs from 0 to 1. */
  time: (q: number) => void;
};

const BLUE = "#1d36ff";
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const between = (a: Rect, b: Rect, t: number): Rect => ({
  x: mix(a.x, b.x, t),
  y: mix(a.y, b.y, t),
  w: mix(a.w, b.w, t),
  h: mix(a.h, b.h, t),
});
const ease = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
/** How far the change from scene N to N + 1 is, with a short rest at both ends. */
const turn = (t: number) => ease(clamp((t - 0.12) / 0.76));

/** The font size of the word in story.css, and how much smaller it is measured. */
const MARK_SIZE = 600;
const MEASURE = 100;

export function mountStory(root: HTMLElement, story: Story) {
  const one = <T extends Element = HTMLElement>(selector: string) =>
    root.querySelector<T>(selector)!;
  const stage = one(".st-stage");
  const block = one(".st-s0");
  const word = one(".st-mark");
  const cell = one("[data-slot='0']");
  const slots = [one("[data-slot='1']"), one("[data-slot='2']")];
  const lastText = one(".st-t3");
  const canvas = one<HTMLCanvasElement>("canvas");
  const c = canvas.getContext("2d")!;
  const scenes = [".st-s1", ".st-s2", ".st-s3"].map((name) => one(name));
  const layers = [...root.querySelectorAll<HTMLElement>("[data-speed]")].map(
    (node) => ({
      node,
      scene: Number(node.dataset.scene),
      speed: Number(node.dataset.speed),
    }),
  );
  const labels = [...root.querySelectorAll<HTMLElement>("[data-flag]")];
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const family = getComputedStyle(root).fontFamily;

  let W = 0;
  let H = 0;
  let phone = false;
  let tile = [0, 0];
  let tiles: Tile[] = [];
  let home: Tile;
  let glyph: Rect;
  let ready = false;
  let gone = false;
  let now = 0;
  let frame = 0;
  // The mouse moves the near layers a little more than the far ones.
  let mouse = [0, 0];
  let mouseTo = [0, 0];
  let mouseFrame = 0;

  const outline = (text: string) => {
    const m = c.measureText(text);
    return {
      left: m.actualBoundingBoxLeft,
      top: m.actualBoundingBoxAscent,
      w: m.actualBoundingBoxRight + m.actualBoundingBoxLeft,
      h: m.actualBoundingBoxAscent + m.actualBoundingBoxDescent,
      base:
        MEASURE / 2 + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2,
    };
  };

  function measure() {
    W = stage.clientWidth;
    H = stage.clientHeight;
    phone = W <= 768;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.font = `800 ${MEASURE}px ${family}`;
    c.letterSpacing = `${-0.045 * MEASURE}px`;

    // The real outline of the word, so that it stands exactly in the middle of the block.
    const m = outline(story.mark);
    const up = MARK_SIZE / MEASURE;
    glyph = {
      x: -m.left * up,
      y: (m.base - m.top) * up,
      w: m.w * up,
      h: m.h * up,
    };

    const size = story.size(W, H, phone, lastText.offsetHeight);
    const { cols, rows } = size;
    tile = [size.w / cols, size.h / rows];
    const left = phone ? (W - size.w) / 2 : W - size.w - W * 0.04;
    const top = H * 0.04;
    const shape = document.createElement("canvas");
    shape.width = cols * 8;
    shape.height = rows * 8;
    const s = shape.getContext("2d", { willReadFrequently: true })!;
    if (typeof story.picture === "string") {
      const o = outline(story.picture);
      s.font = c.font;
      s.letterSpacing = c.letterSpacing;
      s.setTransform(shape.width / o.w, 0, 0, shape.height / o.h, 0, 0);
      s.fillText(story.picture, o.left, o.top);
    } else story.picture(s, shape.width, shape.height);
    const pixels = s.getImageData(0, 0, shape.width, shape.height).data;

    tiles = [];
    let nearest = Infinity;
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < cols; col++) {
        let ink = 0;
        for (let y = 0; y < 8; y++)
          for (let x = 0; x < 8; x++)
            ink += pixels[((row * 8 + y) * shape.width + col * 8 + x) * 4 + 3];
        if (ink / 64 < 120) continue;
        const k = ((row * cols + col) * 7919 + row * 31) % 97;
        const next: Tile = {
          x: left + (col + 0.5) * tile[0],
          y: top + (row + 0.5) * tile[1],
          k,
          z: [0, 0.35, 0.8, 1.5][k % 4],
        };
        tiles.push(next);
        const far = Math.hypot(
          col - cols * story.home[0],
          row - rows * story.home[1],
        );
        if (far < nearest) {
          nearest = far;
          home = next;
        }
      }
    home.z = 0;

    story.flags(phone).forEach(({ at, color, label }, index) => {
      const x = left + size.w * at[0];
      const y = top + size.h * at[1];
      const far = (t: Tile) => Math.hypot(t.x - x, (t.y - y) * 1.2);
      const mine = tiles
        .filter((t) => t !== home && !t.color)
        .reduce((a, b) => (far(b) < far(a) ? b : a));
      mine.color = color;
      const node = labels[index];
      const [w, h] = [node.offsetWidth, node.offsetHeight];
      const inside = (value: number) => Math.max(8, Math.min(W - w - 8, value));
      const [lx, ly] = label
        ? [
            inside(mine.x - w / 2),
            label === "below"
              ? mine.y + tile[1] * 0.8
              : mine.y - tile[1] * 0.8 - h,
          ]
        : [
            mine.x + tile[0] + w < W - 8
              ? mine.x + tile[0] * 0.7
              : inside(mine.x - w - tile[0] * 0.7),
            mine.y - h / 2,
          ];
      node.style.transform = `translate(${lx}px, ${ly}px)`;
    });
    // The far tiles first.
    tiles.sort((a, b) => a.z - b.z);
  }

  /** Draws the picture (q: 0 flying in, 1 in place) and says where the block's own tile is. */
  function wall(q: number): Rect {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const [w, h] = [Math.round(W * dpr), Math.round(H * dpr)];
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    c.letterSpacing = "0px";
    const e = 1 - Math.pow(1 - q, 1.6);
    const zoom = mix(phone ? 7 : 5.2, 1, e);
    for (const t of tiles) {
      if (t === home) continue;
      const away = mix(1 + t.z * 1.1, 1, e) * zoom;
      const grow = mix(zoom * (1 + t.z * 0.35), 1, e);
      const x = home.x + (t.x - home.x) * away + mouse[0] * t.z * 14;
      const y =
        home.y +
        (t.y - home.y) * away +
        mouse[1] * t.z * 14 +
        (1 - e) * t.z * H * 0.9;
      const tw = tile[0] * grow - 1.5;
      const th = tile[1] * grow - 1.5;
      if (x + tw / 2 < 0 || x - tw / 2 > W || y + th / 2 < 0 || y - th / 2 > H)
        continue;
      c.fillStyle = t.color ?? BLUE;
      c.fillRect(x - tw / 2, y - th / 2, tw, th);
      if (tw <= 58) continue;
      const font = tw * 0.105;
      const from = x - tw * 0.42;
      c.fillStyle = "#fff";
      c.font = `600 ${font}px ${family}`;
      c.fillText(story.names[t.k % story.names.length], from, y - th * 0.18);
      c.fillStyle = "rgb(255 255 255 / 0.35)";
      c.fillRect(from, y + th * 0.02, tw * 0.84, th * 0.06);
      c.fillStyle = "#fff";
      c.fillRect(
        from,
        y + th * 0.02,
        (tw * 0.84 * ((t.k % 5) + 1)) / 5,
        th * 0.06,
      );
      c.font = `700 ${font * 1.35}px ${family}`;
      c.fillText(story.amount(t.k), from, y + th * 0.36);
    }
    return {
      x: home.x - (tile[0] * zoom) / 2,
      y: home.y - (tile[1] * zoom) / 2,
      w: tile[0] * zoom - 1.5,
      h: tile[1] * zoom - 1.5,
    };
  }

  const rect = (node: Element): Rect => {
    const box = node.getBoundingClientRect();
    const origin = stage.getBoundingClientRect();
    return {
      x: box.left - origin.left,
      y: box.top - origin.top,
      w: box.width,
      h: box.height,
    };
  };

  function draw(u: number) {
    // Between 1.96 and 3.04 scene 2 holds still while its days run.
    const p =
      u < 1.96 ? u : u < 3.04 ? 1.96 + ((u - 1.96) / 1.08) * 0.08 : u - 1;
    story.time(calm ? 0.62 : clamp((u - 1.86) / 1.2));
    labels.forEach((node) => node.classList.toggle("on", p > 2.95));

    // The next scene slides over the current one, which falls behind.
    scenes.forEach((node, index) => {
      const n = index + 1;
      const enter = n === 1 ? 1 : turn(p - n + 1);
      const leave = n < 3 ? turn(p - n) : 0;
      node.classList.toggle("on", leave < 1 && (n === 1 ? p > 0 : enter > 0));
      node.style.transform = `translate3d(0, ${(1 - enter) * H - leave * H * 0.3}px, 0)`;
    });
    for (const { node, scene, speed } of layers) {
      const d = scene - p;
      if (Math.abs(d) > 1.3 && scene) continue;
      const near = speed - 1;
      const y = calm
        ? 0
        : scene === 0
          ? -ease(clamp(p / 0.75)) * speed * H * 0.62
          : Math.sign(d) * Math.max(0, Math.abs(d) - 0.04) * near * H * 0.75;
      node.style.transform = `translate3d(${(mouse[0] * near * 18).toFixed(2)}px, ${(y + mouse[1] * near * 12).toFixed(2)}px, 0)`;
      if (scene === 0) {
        const opacity = 1 - clamp((p - 0.2) / 0.22);
        node.style.opacity = String(opacity);
        node.style.visibility = opacity ? "" : "hidden";
      }
    }

    const last = p > 2 ? wall(calm ? 1 : clamp((p - 2.1) / 0.86)) : null;
    if (last) last.y += (1 - turn(p - 2)) * H;
    const step = Math.min(2, Math.floor(p));
    const stops = [
      () => ({ x: 0, y: 0, w: W, h: H }),
      () => rect(slots[0]),
      () => rect(slots[1]),
      () => last ?? rect(slots[1]),
    ];
    const r =
      p >= 3
        ? stops[3]()
        : between(stops[step](), stops[step + 1](), turn(p - step));
    const edge = (value: number) => `${Math.max(0, value)}px`;
    block.style.clipPath = `inset(${edge(r.y)} ${edge(W - r.x - r.w)} ${edge(H - r.y - r.h)} ${edge(r.x)})`;

    // The word stands inside the block. At the start it is the answer on the client's card.
    const inner = (box: Rect): Rect => ({
      x: box.x + box.w * 0.16,
      y: box.y + box.h * 0.16,
      w: box.w * 0.68,
      h: box.h * 0.68,
    });
    const at = step
      ? inner(r)
      : between(inner(rect(cell)), inner(r), ease(clamp((p - 0.08) / 0.42)));
    const scale = Math.min(at.w / glyph.w, at.h / glyph.h);
    word.style.transform = `translate(${at.x + at.w / 2 - (glyph.x + glyph.w / 2) * scale}px, ${at.y + at.h / 2 - (glyph.y + glyph.h / 2) * scale}px) scale(${scale})`;
  }

  const wanted = () => {
    const box = root.getBoundingClientRect();
    const pinned = parseFloat(getComputedStyle(stage).top) || 0;
    const travel = Math.max(1, (box.height - H) * 0.95);
    return 4 * clamp((pinned - box.top) / travel);
  };
  function loop() {
    frame = 0;
    const want = wanted();
    if (calm) now = Math.round(want);
    else {
      now += (want - now) * 0.14;
      if (Math.abs(want - now) < 0.0006) now = want;
    }
    draw(now);
    if (!calm && now !== want) kick();
  }
  function kick() {
    if (!frame && ready) frame = requestAnimationFrame(loop);
  }
  function drift() {
    mouseFrame = 0;
    mouse = mouse.map((value, i) => value + (mouseTo[i] - value) * 0.09);
    kick();
    if (mouse.some((value, i) => Math.abs(mouseTo[i] - value) > 0.002))
      mouseFrame = requestAnimationFrame(drift);
  }
  const point = (event: PointerEvent) => {
    if (calm || event.pointerType !== "mouse") return;
    mouseTo = [
      -(event.clientX / innerWidth - 0.5) * 2,
      -(event.clientY / innerHeight - 0.5) * 2,
    ];
    if (!mouseFrame) mouseFrame = requestAnimationFrame(drift);
  };
  /** After a resize or new content. */
  const refresh = () => {
    if (!ready) return;
    measure();
    draw(now);
    kick();
  };

  document.fonts
    .load(`800 ${MEASURE}px ${family}`, story.mark)
    .catch(() => [])
    .then(() => {
      if (gone) return;
      ready = true;
      measure();
      now = calm ? Math.round(wanted()) : wanted();
      draw(now);
      root.setAttribute("data-ready", "");
    });
  const resized = new ResizeObserver(refresh);
  resized.observe(stage);
  addEventListener("scroll", kick, { passive: true });
  stage.addEventListener("pointermove", point);

  return {
    refresh,
    /** True while the visitor has not started to scroll. */
    atTop: () => ready && wanted() < 0.04,
    destroy() {
      gone = true;
      ready = false;
      cancelAnimationFrame(frame);
      cancelAnimationFrame(mouseFrame);
      resized.disconnect();
      removeEventListener("scroll", kick);
      stage.removeEventListener("pointermove", point);
    },
  };
}
