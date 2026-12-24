import { cn } from "@/lib/utils";

/* Drawn square by square, like the tree: w white, r red, s skin, k ink, b the sack. */
const santa = [
  "..........rrrr........",
  ".........rrrrrr.......",
  ".......rrrrrrrrr......",
  "......ww.wwwwwwww.....",
  "......ww.wssksks......",
  ".........wssssssr.....",
  "..bbb....wwwwwwww.....",
  ".bbbbb...wwwwwwww.....",
  "bbbbbbb.rrwwwwwwr.....",
  "bbbbbbbrrrrwwwwrrrrww.",
  "bbbbbbbrrrrrwwrrrrrww.",
  "wbbbbbbrrrrrrrrr......",
  "wwbbbbbkkkkkkkkk....ww",
  "wwwwwwwwwwwwwwwwwwwwww",
  ".wwwwwwwwwwwwwwwwwwww.",
  "..wwwwwwwwwwwwwwwwww..",
  "....w...........w.....",
  "w...w...........w...ww",
  "wwwwwwwwwwwwwwwwwwwww.",
];
const deer = [
  "........w..w.w..w",
  "........ww.w.w.ww",
  ".........www.www.",
  "...........w.w...",
  "..........wwwww..",
  "..........wwwkwww",
  "..........wwwwwwn",
  "w.........wwww...",
  ".wwwwwwwwwwww....",
  ".wwwwwwwwwwww....",
  ".wwwwwwwwwwww....",
  ".wwwwwwwwwww.....",
];
const legs = [
  [".ww......www.....", "ww.w.....w.ww....", "w...w...w....w..."],
  [".www.....www.....", "..www.....ww.....", "..w.w....w.w....."],
];
const colors: Record<string, string> = {
  w: "#fff",
  r: "#ff4a36",
  n: "#ff4a36",
  s: "#ffd2b3",
  k: "#0b0b0b",
  b: "#b9c1ff",
};

/** One path per colour, so a figure is a handful of nodes and not hundreds of squares. */
function Pixels({
  grid,
  x = 0,
  y = 0,
  className,
}: {
  grid: string[];
  x?: number;
  y?: number;
  className?: string;
}) {
  const paths: Record<string, string> = {};
  grid.forEach((line, row) => {
    for (const run of line.matchAll(/([a-z])\1*/g))
      paths[run[1]!] =
        `${paths[run[1]!] ?? ""}M${x + run.index} ${y + row}h${run[0].length}v1h-${run[0].length}z`;
  });
  return (
    <g className={className} shapeRendering="crispEdges">
      {Object.entries(paths).map(([key, d]) => (
        <path key={key} d={d} fill={colors[key]} />
      ))}
    </g>
  );
}

/** Santa's sleigh with two reindeer. `away` sends it once around the panel (after the answer is sent). */
export function Sleigh({
  away,
  className,
}: {
  away: boolean;
  className?: string;
}) {
  const team = [
    { x: 26, y: 5 },
    { x: 46, y: 1 },
  ];
  return (
    <svg
      viewBox="0 0 64 26"
      className={cn("overflow-visible", away && "survey-away", className)}
      aria-hidden
    >
      <g className="survey-bob">
        <path
          d="M21 16.5L36 14.5L56 10.5"
          fill="none"
          stroke="#fff"
          strokeWidth=".5"
        />
        <Pixels grid={santa} y={7} />
        {team.map(({ x, y }) => (
          <g key={x}>
            <Pixels grid={deer} x={x} y={y} />
            {legs.map((grid, frame) => (
              <Pixels
                key={frame}
                grid={grid}
                x={x}
                y={y + deer.length}
                className={frame ? "survey-step-b" : "survey-step-a"}
              />
            ))}
          </g>
        ))}
      </g>
    </svg>
  );
}
