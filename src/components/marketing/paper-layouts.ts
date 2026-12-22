import { createPaper, randomizer, type Paper, type Sheet } from "./paper3d";

/*
 * The three paper scenes of the home page: what the sheets look like, where they float and what they form.
 * hero: blue and white sheets that gather into a tick; said: a mess of messages that files itself;
 * close: sheets that spell "да".
 */

export type SceneKind = "hero" | "said" | "close";

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as Rgb;
const pick = <T>(list: T[], r: number) => list[Math.floor(r * list.length)];

const white = [rgb("#ffffff"), rgb("#f6f5f1"), rgb("#e9ecff")];
const deepBlue = [rgb("#1427d6"), rgb("#1a30ee"), rgb("#0f1fb4")];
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

/** Points inside a word, read from a small off-screen drawing. */
function inWord(word: string, n: number, font: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 220;
  canvas.height = 150;
  const c = canvas.getContext("2d", { willReadFrequently: true })!;
  c.font = `800 150px ${font}`;
  c.textAlign = "center";
  c.fillText(word, 110, 112);
  const { data } = c.getImageData(0, 0, 220, 150);
  const random = randomizer(9);
  const points: [number, number][] = [];
  for (let guard = 0; points.length < n && guard < 60000; guard++) {
    const x = Math.floor(random() * 220);
    const y = Math.floor(random() * 150);
    if (data[(y * 220 + x) * 4 + 3] > 128)
      points.push([(x - 110) / 110, (75 - y) / 110]);
  }
  return points;
}

function hero([w, h]: [number, number]): Sheet[] {
  const phone = w < h;
  const n = phone ? 110 : 230;
  const random = randomizer(3);
  const size = phone ? 0.42 : 0.62;
  const s = phone ? w * 0.42 : h * 0.62;
  const cx = phone ? 0 : -w * 0.12;
  const tick = along(
    [
      [cx - 1.5 * s, 0.05 * s],
      [cx - 0.5 * s, -1.05 * s],
      [cx + 1.55 * s, 1.3 * s],
    ],
    n,
    0.62 * s,
  );
  return tick.map(({ x, y, angle }) => {
    // Where it is seen on screen; deeper sheets need a wider position to appear there.
    const [sx, sy, z] = [
      (random() * 2 - 1) * 1.1,
      (random() * 2 - 1) * 1.1,
      -3.5 + random() * 4.5,
    ];
    const deep = (10 - z) / 10;
    // White paper stays clear of the white text: beside the card, behind it and under it.
    const free =
      (sx > 0.02 && sx < 0.17) ||
      sx > 1 ||
      (sx > 0.17 && (sy < -0.9 || (sy > -0.35 && sy < 0.3)));
    const bright = !phone && free && random() < 0.85;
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
      color: pick(bright ? white : deepBlue, random()),
      colorTo: pick(deepGreen, random()),
      tile: -1,
    };
  });
}

function said([w, h]: [number, number]): Sheet[] {
  const phone = w < h;
  const n = phone ? 80 : 130;
  const random = randomizer(21);
  const size = phone ? 1.5 : 2.5;
  // The file: from the approved offer in front to the oldest sheet far behind.
  const front = phone ? [0.25, -1.15, 1.4] : [w * 0.44, -0.55, 1.6];
  const back = phone ? [-w * 2.4, 0.4, -18] : [-w * 2.7, 1.1, -20];
  return Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    const note = i > 0 && i <= (phone ? 5 : 9);
    const spot = i - 1;
    const from: [number, number, number] = note
      ? phone
        ? [
            ((spot % 2) - 0.5) * w * 0.95,
            h * (0.28 - spot * 0.27),
            0.6 + (spot % 3) * 0.7,
          ]
        : [
            w * (-0.72 + (spot % 5) * 0.37),
            h * (spot < 5 ? 0.02 : -0.62) + (random() - 0.5) * 0.9,
            0.2 + random() * 1.7,
          ]
      : [
          (random() * 2 - 1) * w * 1.5,
          (random() * 2 - 1) * h * 1.35,
          -7 + random() * 6,
        ];
    return {
      from,
      to: [0, 1, 2].map((a) => front[a] + (back[a] - front[a]) * t) as [
        number,
        number,
        number,
      ],
      turn: [-0.06, phone ? -0.42 : -0.5, 0],
      tumble: note ? 0.04 : 1,
      size: note ? size * (phone ? 0.95 : 0.78) : size * 0.7,
      color: white[0],
      colorTo: white[0],
      tile: i === 0 ? 6 : note ? spot % 4 : 4 + (i % 2),
    } satisfies Sheet;
  })
    .map((sheet, i) => (i ? sheet : { ...sheet, size }))
    .reverse(); // the approved offer lands last, on top
}

function close([w, h]: [number, number], font: string): Sheet[] {
  const phone = w < h * 1.2;
  const n = phone ? 380 : 760;
  const random = randomizer(8);
  const s = phone ? w * 0.85 : h * 0.72;
  const [cx, cy] = phone ? [0, h * 0.42] : [w * 0.5, h * 0.36];
  return inWord("да", n, font).map(([x, y]) => ({
    from: [
      (random() * 2 - 1) * w * 1.3,
      (random() * 2 - 1) * h * 1.5,
      -5 + random() * 7,
    ],
    to: [cx + x * s, cy + y * s, (random() - 0.5) * 0.3],
    turn: [
      (random() - 0.5) * 0.8,
      (random() - 0.5) * 0.8,
      (random() - 0.5) * 1.2,
    ],
    tumble: 1,
    size: s * 0.13 * (0.7 + random() * 0.6),
    color: pick(white, random()),
    colorTo: pick(white, random()),
    tile: -1,
  }));
}

const quotes = [
  ["Viber, Мария", "Нали се разбрахме?", "#ffffff", "#0b0b0b"],
  ["SMS, 19:40", "Не помня такава цена.", "#1d36ff", "#ffffff"],
  ["Имейл", "Това не беше в офертата.", "#ffffff", "#0b0b0b"],
  ["Пропуснато обаждане", "Кога ще е готово?", "#e3e7ff", "#0b0b0b"],
];

/** Eight small pictures for the sheets: four messages, two offers, the approved one and an empty one. */
function drawAtlas(font: string) {
  const [tw, th] = [512, 704];
  const canvas = document.createElement("canvas");
  canvas.width = tw * 4;
  canvas.height = th * 2;
  const c = canvas.getContext("2d")!;
  const text = (
    value: string,
    x: number,
    y: number,
    size: number,
    weight: number,
    color: string,
  ) => {
    c.font = `${weight} ${size}px ${font}`;
    c.fillStyle = color;
    c.fillText(value, x, y);
  };
  const tile = (index: number, fill: string, paint: () => void) => {
    c.save();
    c.translate((index % 4) * tw, Math.floor(index / 4) * th);
    c.beginPath();
    c.rect(0, 0, tw, th);
    c.clip();
    c.fillStyle = fill;
    c.fillRect(0, 0, tw, th);
    paint();
    c.restore();
  };
  quotes.forEach(([from, quote, fill, ink], index) =>
    tile(index, fill, () => {
      text(from, 40, 72, 30, 500, ink);
      let line = "";
      let y = 210;
      c.letterSpacing = "-3px";
      for (const word of [...quote.split(" "), ""]) {
        c.font = `700 82px ${font}`;
        if (!word || c.measureText(`${line} ${word}`).width > tw - 70) {
          text(line, 38, y, 82, 700, ink);
          y += 88;
          line = word;
        } else line = line ? `${line} ${word}` : word;
      }
      c.letterSpacing = "0px";
    }),
  );
  const rows = (y: number, n: number) => {
    for (let i = 0; i < n; i++) {
      c.fillStyle = "#dddcd5";
      c.fillRect(40, y + i * 58, tw - 80, 2);
      c.fillStyle = "#b9b8b1";
      c.fillRect(40, y + 24 + i * 58, 150 + ((i * 67) % 130), 12);
      c.fillRect(tw - 120, y + 24 + i * 58, 80, 12);
    }
  };
  tile(4, "#ffffff", () => {
    text("Версия 1", 40, 90, 46, 700, "#0b0b0b");
    rows(150, 8);
  });
  tile(5, "#ffffff", () => {
    text("Версия 2", 40, 90, 46, 700, "#1d36ff");
    rows(150, 8);
  });
  tile(6, "#ffffff", () => {
    text("Студио Линия", 40, 66, 26, 500, "#52524d");
    text("Кухня,", 38, 140, 60, 700, "#0b0b0b");
    text("ул. Шипка 9", 38, 204, 60, 700, "#0b0b0b");
    rows(250, 3);
    c.fillStyle = "#0b7a42";
    c.fillRect(0, 440, tw, 264);
    text("Одобрена версия 2", 40, 500, 34, 600, "#ffffff");
    c.letterSpacing = "-5px";
    text("8 474 €", 36, 602, 100, 700, "#ffffff");
    c.letterSpacing = "0px";
    text("20.11.2026, 14:32", 40, 660, 30, 500, "#ffffff");
  });
  tile(7, "#ffffff", () => {});
  return canvas;
}

export async function mountScene(
  kind: SceneKind,
  canvas: HTMLCanvasElement,
): Promise<Paper | null> {
  const font = getComputedStyle(canvas).fontFamily;
  await document.fonts.ready;
  const maxScale = innerWidth < 768 ? 1.5 : 1.75;
  if (kind === "hero")
    return createPaper(
      canvas,
      { layout: hero, stagger: 0.7, follow: 1.7, maxScale },
      { amount: 0, color: rgb("#1d36ff") },
    );
  if (kind === "close")
    return createPaper(
      canvas,
      {
        layout: (half) => close(half, font),
        stagger: 0.6,
        follow: 1.5,
        maxScale,
      },
      { amount: 0, color: rgb("#1d36ff") },
    );
  const atlas = drawAtlas(font);
  return createPaper(
    canvas,
    {
      layout: said,
      atlas,
      stagger: 0.55,
      follow: 7,
      maxScale,
      quiet: (narrow) => (narrow ? [1.3, 0.56] : [0.5, 0.6]),
    },
    { amount: 0.06, color: rgb("#0b0b0b") },
  );
}
