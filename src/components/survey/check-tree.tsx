import { cn } from "@/lib/utils";

/** Squares per row, from the top; every two rows are one rating step, lit from the bottom up. */
const rows = [1, 3, 5, 3, 5, 7, 5, 7, 9, 11];
const pitch = 12;
const size = 9;
const middle = 66;
const top = 22;

/**
 * The holiday tree of the survey, drawn with the squares of the "Ясно" style. A rating of 1 to 5 fills it
 * from the bottom; 5 also puts the Pakto tick on top. Before that only a few squares glow.
 */
export function CheckTree({
  lit,
  className,
}: {
  lit: number;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 132 154"
      className={cn("overflow-visible", className)}
      aria-hidden
    >
      <path
        d="M58 10.5l5.5 5.5L75 4.5"
        fill="none"
        stroke="#fff"
        strokeWidth="4"
        className={cn(
          "transition-opacity duration-300 motion-reduce:transition-none",
          lit >= 5 ? "opacity-100 delay-500" : "opacity-35",
        )}
      />
      {rows.flatMap((count, row) => {
        const fromBottom = rows.length - 1 - row;
        const on = Math.floor(fromBottom / 2) < lit;
        return Array.from({ length: count }, (_, column) => {
          const lamp = (row * 5 + column * 3) % 7 === 0;
          return (
            <rect
              key={`${row}-${column}`}
              x={middle + (column - (count - 1) / 2) * pitch - size / 2}
              y={top + row * pitch}
              width={size}
              height={size}
              fill="#fff"
              stroke="#fff"
              strokeOpacity={on ? 1 : 0.5}
              fillOpacity={on ? 1 : lamp ? 0.85 : 0}
              className={cn(
                "transition-[fill-opacity,stroke-opacity] duration-200 motion-reduce:transition-none",
                lamp && "survey-lamp",
              )}
              style={{
                transitionDelay: `${on ? fromBottom * 45 : 0}ms`,
                animationDelay: `${((row * 7 + column * 5) % 9) * -0.4}s`,
              }}
            />
          );
        });
      })}
      <rect
        x={middle - size / 2}
        y={top + rows.length * pitch}
        width={size}
        height={size + 3}
        fill="#fff"
      />
    </svg>
  );
}
