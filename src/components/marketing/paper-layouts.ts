import {
  createPaper,
  pause,
  randomizer,
  type Paper,
  type PaperOptions,
  type Sheet,
} from "./paper3d";

/*
 * The paper scenes of the marketing pages: what the sheets look like, where they float and what they form.
 * hero: blue and white sheets that gather into a tick; said: four messages that turn over into what Pakto has
 * on record; close: sheets that spell "да"; projects: loose sheets that end under the projects table;
 * prices: seven sent offers standing like dominoes and the new price that knocks them over; law-hero and law-days: the leaves of a tear-off calendar.
 */

export type SceneKind =
  "hero" | "said" | "close" | "projects" | "prices" | "law-hero" | "law-days";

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

/** Four loose messages; each turns over in its turn and they end edge to edge, as one project. */
function said([w, h]: [number, number]): Sheet[] {
  const phone = w < h;
  const random = randomizer(21);
  const size = phone
    ? Math.min(h * 0.5, w * 1.15)
    : Math.min(h * 0.98, w * 0.58);
  const width = size * 0.72;
  const cols = phone ? 2 : 4;
  const middle = phone ? -0.3 * h : -0.33 * h;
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
  // The other loose papers, far behind, that end under the project.
  const rest = Array.from({ length: phone ? 26 : 60 }, (): Sheet => {
    const [x, y] = spot(Math.floor(random() * 4));
    return {
      from: [
        (random() * 2 - 1) * w * 1.9,
        (random() * 2 - 1) * h * 1.6,
        -9 + random() * 5,
      ],
      to: [x, y, -0.5 - random() * 0.4],
      turn: [0, 0, 0],
      tumble: 1,
      size: size * 0.6,
      color: white[0],
      colorTo: white[0],
      tile: 8,
      delay: random(),
      swirl: 0,
    };
  });
  return [...notes, ...rest];
}

/** Loose sheets in the status colours from every side; they end under the table, as the rows land on it. */
function projects([w, h]: [number, number]): Sheet[] {
  const phone = w < h;
  const random = randomizer(31);
  const colors = [
    "#1d36ff",
    "#0b7a42",
    "#c2371f",
    "#1d36ff",
    "#ffffff",
    "#ffffff",
    "#d9ddff",
  ].map(rgb);
  return Array.from({ length: phone ? 60 : 96 }, () => {
    const z = -5 + random() * 7;
    const deep = (10 - z) / 10;
    const color = pick(colors, random());
    return {
      from: [
        (random() * 2.6 - 1.3) * w * deep,
        (random() * 2.4 - 1.2) * h * deep,
        z,
      ],
      to: [
        (random() * 1.5 - 0.75) * w,
        phone ? (0.1 - random() * 0.8) * h : (-0.05 - random() * 0.36) * h,
        -0.6 - random(),
      ],
      turn: [0, 0, 0],
      tumble: 1,
      size: (phone ? 0.34 : 0.72) * (0.7 + random() * 0.7),
      color,
      colorTo: color,
      tile: -1,
      delay: random(),
      swirl: 0.7,
    };
  });
}

/** The seven sent offers of the example; together they lose 2 840 €. The first two have a button on the page. */
const hits = [
  ["0142", "−231 €"],
  ["0139", "−462 €"],
  ["0136", "−518 €"],
  ["0134", "−390 €"],
  ["0129", "−447 €"],
  ["0127", "−352 €"],
  ["0125", "−440 €"],
];

const domino = { size: 2.9, gap: 1.75 };

function prices(): Sheet[] {
  const { size, gap } = domino;
  const row = hits.map((_, i): Sheet => ({
    from: [0, 0, (2 - i) * gap],
    to: [0, 0, (2 - i) * gap],
    turn: [0, 0, 0],
    tumble: 0,
    size,
    color: white[0],
    colorTo: white[0],
    tile: i * 3,
    fall: { angle: 1.4, slot: i },
    delay: 0.3 + (i / 6) * 0.7,
  }));
  const price: Sheet = {
    from: [-3, 7, 9],
    to: [0.25, -size * 0.46, 2.85 * gap],
    turn: [-1.5, 0, 0.12],
    tumble: 1,
    size: size * 0.86,
    color: rgb("#c2371f"),
    colorTo: rgb("#c2371f"),
    tile: 21,
    delay: 0,
    swirl: 0,
  };
  return [...row, price];
}

/** From the day the act is served to the last day of the one-month term, the example used across the page. */
const days = Array.from({ length: 31 }, (_, i) => {
  const date = new Date(Date.UTC(2026, 10, 10 + i));
  return {
    day: date.getUTCDate(),
    month: date.getUTCMonth() === 10 ? "ноември" : "декември",
    weekday: [
      "неделя",
      "понеделник",
      "вторник",
      "сряда",
      "четвъртък",
      "петък",
      "събота",
    ][date.getUTCDay()],
    rest: date.getUTCDay() % 6 === 0,
  };
});

/** The leaves burst out from behind the inbox and stay in the air around it. */
function lawHero([w, h]: [number, number]): Sheet[] {
  const phone = w < h;
  const random = randomizer(17);
  return Array.from({ length: phone ? 34 : 62 }, (_, i) => {
    const z = -5 + random() * 5.6;
    const deep = (10 - z) / 10;
    // Mostly around the inbox on the right; on a phone, mostly in the lower half where it stands.
    const x = phone ? random() * 2.2 - 1.1 : -1.1 + 2.2 * Math.sqrt(random());
    const y = phone ? 1.1 - 2.2 * Math.sqrt(random()) : random() * 2.3 - 1.15;
    return {
      from: [x * w * deep, y * h * deep, z],
      to: phone ? [0, -h * 0.45, -1] : [w * 0.5, 0, -1],
      turn: [0, 0, 0],
      tumble: 0.75,
      size: (phone ? 0.85 : 1.5) * (0.75 + random() * 0.5),
      color: white[0],
      colorTo: white[0],
      tile: (i * 7) % 31,
      delay: random(),
      swirl: 0.5,
    };
  });
}

/**
 * The calendar itself. It runs backwards: at progress 1 all leaves are on the block, and as it falls to 0 the
 * days leave one by one, front first, and stay in the air behind. The last day never leaves.
 */
function lawDays([w, h]: [number, number]): Sheet[] {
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
      delay: last ? -0.2 : 1 - i / 30,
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

/** What Pakto has on the back of each message, in the same order as the quotes. */
const records = [
  ["Оферта", "Версия 2", "Одобрена на", "20.11 в 14:32", "#0b7a42", "#ffffff"],
  ["Цена", "8 474 €", "Изпратена", "и заключена", "#ffffff", "#0b0b0b"],
  ["Промяна 3", "+540 €", "Одобрена", "от клиента", "#0b7a42", "#ffffff"],
  ["Срок", "12.12", "Етап 2 от 3", "", "#ffffff", "#0b0b0b"],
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
    ...records.map(([label, value, one, two, paper, ink]) => (c: Paint) => {
      fill(c, paper);
      write(c, label, 40, 84, 38, 500, ink);
      c.fillRect(0, 124, tileW, 3);
      write(c, value, 34, 400, 106, 700, ink, -0.05);
      write(c, one, 40, 590, 42, 500, ink);
      write(c, two, 40, 644, 42, 500, ink);
    }),
    (c) => {
      fill(c, "#ffffff");
      c.fillStyle = "#c9c8c1";
      for (let i = 0; i < 9; i++)
        c.fillRect(40, 90 + i * 64, 200 + ((i * 97) % 220), 12);
    },
  ]);
}

function pricesAtlas(font: string, scale: number) {
  const write = writer(font);
  const offer =
    (number: string, value: string, note: string, paper: string, ink: string) =>
    (c: Paint) => {
      fill(c, paper);
      write(c, `Оферта ${number}`, 36, 84, 50, 600, ink);
      c.fillRect(0, 122, tileW, 4);
      write(c, value, 32, 250, 100, 700, ink, -0.055);
      write(c, note, 36, 340, 42, 500, ink);
      c.globalAlpha = 0.28;
      for (let i = 0; i < 5; i++) {
        c.fillRect(36, 430 + i * 50, 170 + ((i * 83) % 130), 12);
        c.fillRect(tileW - 116, 430 + i * 50, 80, 12);
      }
      c.globalAlpha = 1;
    };
  return drawAtlas(8, scale, [
    ...hits.flatMap(([number, loss]) => [
      offer(number, "Изпратена", "", "#ffffff", "#0b0b0b"),
      offer(number, loss, "по-малко печалба", "#c2371f", "#ffffff"),
      offer(number, "Версия 2", "готова за преглед", "#0b7a42", "#ffffff"),
    ]),
    (c) => {
      fill(c, "#c2371f");
      write(c, "Нова цена", 36, 90, 50, 600, "#ffffff");
      c.fillRect(0, 128, tileW, 4);
      write(c, "689 €", 28, 370, 180, 700, "#ffffff", -0.06);
      write(c, "Беше 612 €", 36, 640, 50, 500, "#ffffff");
    },
  ]);
}

function calendarAtlas(font: string, scale: number) {
  const write = writer(font);
  return drawAtlas(
    8,
    scale,
    days.map(({ day, month, weekday, rest }, i) => (c: Paint) => {
      const note = [
        [0, "Връчено"],
        [23, "Имейл, 1 седмица преди"],
        [29, "Имейл, 1 ден преди"],
        [30, "Последен ден"],
      ].find(([at]) => at === i)?.[1] as string | undefined;
      const paper =
        i === 30 ? "#c2371f" : i === 23 || i === 29 ? "#1d36ff" : "#ffffff";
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
    case "close":
      return start(
        { layout: (half) => close(half, font), stagger: 0.6, follow: 1.5 },
        0,
        "#1d36ff",
      );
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
    case "projects":
      return start(
        {
          layout: projects,
          stagger: 0.8,
          follow: 5,
          quiet: (narrow) => (narrow ? [1.3, 0.72] : [0.55, 0.6]),
        },
        0.05,
        "#f1f0eb",
      );
    case "prices":
      return start(
        {
          layout: prices,
          atlas: await pricesAtlas(font, phone ? 0.6 : 0.8),
          stagger: 3.2,
          follow: 1,
          speed: 0.36,
          // The narrower the canvas, the further away, so the whole row fits.
          view: ([w]) => ({
            turn: [0.42, -0.62, 0],
            shift: [-0.15, 0.4, -4 - Math.max(0, 3.1 - w) * 5.5],
          }),
        },
        0.032,
        "#0b0b0b",
      );
    case "law-hero":
      return start(
        {
          layout: lawHero,
          atlas: await calendarAtlas(font, 0.4),
          stagger: 0.5,
          follow: 1.3,
          quiet: (narrow) => (narrow ? [1.3, 0.42] : [0.55, -0.2]),
        },
        0.07,
        "#f1f0eb",
      );
    case "law-days":
      return start(
        {
          layout: lawDays,
          atlas: await calendarAtlas(font, phone ? 0.6 : 0.8),
          stagger: 15,
          follow: 7,
          quiet: (narrow) => (narrow ? [1.3, 0.68] : [0.46, -0.2]),
        },
        0.115,
        "#0b0b0b",
      );
  }
}
