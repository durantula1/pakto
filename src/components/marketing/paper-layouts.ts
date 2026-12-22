import { lawTerm, today, type Leaf } from "./law-term";
import {
  createPaper,
  pause,
  randomizer,
  type Paper,
  type PaperOptions,
  type Sheet,
} from "./paper3d";

/*
 * The paper scenes of the marketing pages. One strong effect per page, the rest stays still:
 * hero: nothing until the visitor approves, then sheets sweep in and form a tick; said: four messages that
 * turn over into what Pakto has on record; law-days: a tear-off calendar from today to the end of a term.
 */

export type SceneKind = "hero" | "said" | "law-days";

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as Rgb;
const pick = <T>(list: T[], r: number) => list[Math.floor(r * list.length)];

const white = [rgb("#ffffff"), rgb("#f6f5f1"), rgb("#e9ecff")];
const deepGreen = [rgb("#064a26"), rgb("#075730"), rgb("#053c1f")];

/** Points spread evenly over a thick polyline, with the direction of the line at each. */
function along(points: [number, number][], n: number, thick: number) {
  const random = randomizer(5);
  const parts = points.slice(1).map((p, i) => {
    const [ax, ay] = points[i];
    return {
      ax,
      ay,
      dx: p[0] - ax,
      dy: p[1] - ay,
      length: Math.hypot(p[0] - ax, p[1] - ay),
    };
  });
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  return Array.from({ length: n }, (_, i) => {
    let d = ((i + 0.5) / n) * total;
    const part = parts.find((p) => (d -= p.length) <= 0) ?? parts.at(-1)!;
    const t = 1 + d / part.length;
    const side = (random() - 0.5) * thick;
    return {
      x: part.ax + part.dx * t - (part.dy / part.length) * side,
      y: part.ay + part.dy * t + (part.dx / part.length) * side,
      angle: Math.atan2(part.dy, part.dx),
    };
  });
}

function hero([w, h]: [number, number]): Sheet[] {
  const phone = w < h;
  const n = phone ? 110 : 230;
  const random = randomizer(3);
  const size = phone ? 0.42 : 0.62;
  const s = phone ? w * 0.42 : h * 0.62;
  // On a wide screen the tick stands between the text and the offer, clear of the paragraph.
  const cx = phone ? 0 : -w * 0.03;
  const up = phone ? 0 : 0.18 * h;
  const tick = along(
    [
      [cx - (phone ? 1.5 : 1.1) * s, 0.05 * s + up],
      [cx - (phone ? 0.5 : 0.3) * s, -1.05 * s + up],
      [cx + 1.55 * s, 1.3 * s + up],
    ],
    n,
    0.62 * s,
  );
  return tick.map(({ x, y, angle }) => {
    // Out of sight until the "да". On a wide screen nothing crosses the paragraph on the left: the sheets
    // come from the right, from above, or from below on the right.
    const z = -2 + random() * 4;
    const deep = (10 - z) / 10;
    const side = Math.floor(random() * 3);
    const [sx, sy] =
      side === 2
        ? [phone ? random() * 2 - 1 : 0.1 + random(), -1.5 - random() * 0.6]
        : side === 0 && !phone
          ? [random() * 1.6 - 0.6, 1.5 + random() * 0.6]
          : [(side ? 1 : -1) * (1.35 + random() * 0.7), random() * 2.4 - 1.2];
    return {
      from: [sx * w * deep, sy * h * deep, z],
      to: [x, y, (random() - 0.5) * 0.7],
      turn: [
        (random() - 0.5) * 0.7,
        (random() - 0.5) * 0.7,
        angle - Math.PI / 2 + (random() - 0.5) * 0.35,
      ],
      tumble: 1,
      size: size * (0.7 + random() * 0.6),
      color: pick(deepGreen, random()),
      colorTo: pick(deepGreen, random()),
      tile: -1,
    };
  });
}

/** Four loose messages; each turns over in its turn and they end edge to edge, as one project. */
function said([w, h]: [number, number]): Sheet[] {
  const phone = w < h;
  const size = phone
    ? Math.min(h * 0.46, w * 1.1)
    : Math.min(h * 0.98, w * 0.58);
  const width = size * 0.72;
  const cols = phone ? 2 : 4;
  const middle = phone ? -0.41 * h : -0.33 * h;
  const spot = (i: number): [number, number] => [
    ((i % cols) - (cols - 1) / 2) * width,
    middle + (phone ? (0.5 - Math.floor(i / 2)) * size : 0),
  ];
  const notes = quotes.map((_, i): Sheet => {
    const [x, y] = spot(i);
    return {
      from: [
        x * (phone ? 0.98 : 1.03) + [-0.05, 0.12, 0.02, 0.05][i] * size,
        y + (i % 2 ? 0.16 : -0.1) * size * (phone ? 0.4 : 1),
        [0.4, 0.1, 0.4, 0.2][i],
      ],
      to: [x, y, 0],
      turn: [0, 0, 0],
      tumble: 0,
      size: size * (phone ? 0.98 : 1),
      color: white[0],
      colorTo: white[0],
      tile: i,
      back: 4 + i,
      delay: i / 3,
      swirl: 0,
    };
  });
  return notes;
}

/**
 * The calendar itself. It runs backwards: at progress 1 all leaves are on the block, and as it falls to 0 the
 * days leave one by one, front first, and stay in the air behind. The last day never leaves.
 */
function lawDays([w, h]: [number, number], days: Leaf[]): Sheet[] {
  const phone = w < h;
  const random = randomizer(29);
  const size = phone
    ? Math.min(h * 0.72, w * 1.55)
    : Math.min(h * 1.35, w * 0.95);
  const [x, y] = phone ? [0, -h * 0.42] : [w * 0.46, -h * 0.04];
  const turn: [number, number, number] = [-0.1, phone ? -0.3 : -0.42, 0.02];
  const leaves = days.map((_, i): Sheet => {
    const last = i === days.length - 1;
    const back = i * 0.022;
    const place: [number, number, number] = [
      x + back * Math.sin(-turn[1]) * 1,
      y,
      0.6 - back,
    ];
    const z = -10 + random() * 5;
    const deep = (10 - z) / 10;
    return {
      from: last
        ? place
        : [
            (random() * 2.1 - 1.05) * w * deep,
            (random() * 2.1 - 1.05) * h * deep,
            z,
          ],
      to: place,
      turn,
      tumble: last ? 0 : 1,
      size,
      color: white[0],
      colorTo: white[0],
      tile: i,
      delay: last ? -0.2 : 1 - i / (days.length - 1),
      swirl: last ? 0 : -0.3,
    };
  });
  const board: Sheet = {
    from: [x + 0.1, y + size * 0.03, -0.25],
    to: [x + 0.1, y + size * 0.03, -0.25],
    turn,
    tumble: 0,
    size: size * 1.12,
    color: rgb("#1d36ff"),
    colorTo: rgb("#1d36ff"),
    tile: -1,
    delay: -0.2,
    swirl: 0,
  };
  return [...leaves, board];
}

const quotes = [
  ["SMS, 19:40", "Не помня такава цена.", "#ffffff", "#0b0b0b"],
  ["Пропуснато обаждане", "Кога ще е готово?", "#1d36ff", "#ffffff"],
  ["Имейл", "Това не беше в офертата.", "#ffffff", "#0b0b0b"],
  ["Viber, Мария", "Мислех, че съм ти платил.", "#e3e7ff", "#0b0b0b"],
];

/** What Pakto has on the back of each message, in the same order as the quotes. */
const records = [
  ["Цена", "8 474 €", "Одобрена на", "20.11 в 14:32", "#0b7a42", "#ffffff"],
  ["Срок", "12.12", "Етап 2 от 3", "", "#ffffff", "#0b0b0b"],
  ["Промяна 3", "+540 €", "Одобрена", "от клиента", "#0b7a42", "#ffffff"],
  ["Остават", "2 542 €", "Платени", "5 932 € от 8 474 €", "#ffffff", "#0b0b0b"],
];

const [tileW, tileH] = [512, 704];
type Paint = CanvasRenderingContext2D;

/** Draws the pictures of a scene side by side; every painter works in the same 512 × 704 units. */
async function drawAtlas(
  cols: number,
  scale: number,
  tiles: ((c: Paint) => void)[],
) {
  const rows = Math.ceil(tiles.length / cols);
  const canvas = document.createElement("canvas");
  canvas.width = tileW * scale * cols;
  canvas.height = tileH * scale * rows;
  const c = canvas.getContext("2d")!;
  for (const [index, paint] of tiles.entries()) {
    // A few at a time, so the page stays responsive while they are drawn.
    if (index % 4 === 0) await pause();
    c.save();
    c.scale(scale, scale);
    c.translate((index % cols) * tileW, Math.floor(index / cols) * tileH);
    c.beginPath();
    c.rect(0, 0, tileW, tileH);
    c.clip();
    paint(c);
    c.restore();
  }
  return { canvas, cols, rows };
}

const fill = (c: Paint, color: string) => {
  c.fillStyle = color;
  c.fillRect(0, 0, tileW, tileH);
};

const writer =
  (font: string) =>
  (
    c: Paint,
    value: string,
    x: number,
    y: number,
    size: number,
    weight: number,
    color: string,
    spacing = 0,
  ) => {
    c.font = `${weight} ${size}px ${font}`;
    c.letterSpacing = `${spacing * size}px`;
    c.fillStyle = color;
    c.fillText(value, x, y);
    return c.measureText(value).width;
  };

function saidAtlas(font: string) {
  const write = writer(font);
  return drawAtlas(4, 1, [
    ...quotes.map(([from, quote, paper, ink]) => (c: Paint) => {
      fill(c, paper);
      write(c, from, 40, 84, 38, 500, ink);
      let line = "";
      let y = 250;
      for (const word of [...quote.split(" "), ""]) {
        c.font = `700 84px ${font}`;
        c.letterSpacing = "-3px";
        if (!word || c.measureText(`${line} ${word}`).width > tileW - 70) {
          write(c, line, 38, y, 84, 700, ink, -0.035);
          y += 90;
          line = word;
        } else line = line ? `${line} ${word}` : word;
      }
    }),
    ...records.map(([label, value, one, two, paper, ink], i) => (c: Paint) => {
      fill(c, paper);
      write(c, `„${quotes[i][1]}“`, 38, 84, 34, 500, ink, -0.01);
      c.fillRect(0, 124, tileW, 3);
      write(c, label, 40, 250, 42, 500, ink);
      write(c, value, 34, 400, 106, 700, ink, -0.05);
      write(c, one, 40, 590, 42, 500, ink);
      write(c, two, 40, 644, 42, 500, ink);
    }),
  ]);
}

function calendarAtlas(font: string, scale: number, days: Leaf[]) {
  const write = writer(font);
  return drawAtlas(
    8,
    scale,
    days.map(({ day, month, weekday, rest, note, mark }) => (c: Paint) => {
      const paper = mark === "last" ? "#c2371f" : mark ? "#1d36ff" : "#ffffff";
      const ink = paper === "#ffffff" ? "#0b0b0b" : "#ffffff";
      fill(c, paper);
      write(c, month, 40, 84, 44, 600, ink);
      const wide = write(c, weekday, 0, -100, 34, 500, ink);
      write(c, weekday, tileW - 40 - wide, 84, 34, 500, ink);
      c.fillRect(0, 122, tileW, 4);
      const number = String(day);
      const width = write(c, number, 0, -400, 380, 800, ink, -0.06);
      write(
        c,
        number,
        (tileW - width) / 2 - 10,
        510,
        380,
        800,
        rest && ink !== "#ffffff" ? "#a5a49d" : ink,
        -0.06,
      );
      if (note) write(c, note, 40, 652, 38, 600, ink);
    }),
  );
}

export async function mountScene(
  kind: SceneKind,
  canvas: HTMLCanvasElement,
): Promise<Paper | null> {
  const font = getComputedStyle(canvas).fontFamily;
  await document.fonts.ready;
  const phone = innerWidth < 768;
  const maxScale = phone ? 1.5 : 1.75;
  const start = (
    options: Omit<PaperOptions, "maxScale">,
    amount: number,
    color: string,
  ) =>
    createPaper(
      canvas,
      { ...options, maxScale },
      { amount, color: rgb(color) },
    );
  switch (kind) {
    case "hero":
      return start({ layout: hero, stagger: 0.7, follow: 1.7 }, 0, "#1d36ff");
    case "said":
      return start(
        {
          layout: said,
          atlas: await saidAtlas(font),
          stagger: 1.6,
          follow: 7,
          quiet: (narrow) => (narrow ? [1.3, 0.72] : [1.3, 0.76]),
        },
        0.075,
        "#0b0b0b",
      );
    case "law-days": {
      const { leaves } = lawTerm(today());
      return start(
        {
          layout: (half) => lawDays(half, leaves),
          atlas: await calendarAtlas(font, phone ? 0.6 : 0.8, leaves),
          stagger: (leaves.length - 1) / 2,
          follow: 7,
          quiet: (narrow) => (narrow ? [1.3, 0.68] : [0.46, -0.2]),
        },
        0.115,
        "#0b0b0b",
      );
    }
  }
}
