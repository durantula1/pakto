import Image from "next/image";

/*
 * The safe of the security sections on the home page and /advokati: what belongs to the firm goes in, the
 * door closes and the lock turns. Plain HTML and CSS 3D (src/app/safe.css) on a scroll timeline, so it ships no
 * JavaScript; where the timeline is unsupported or motion is reduced the safe simply stands locked.
 */

const companyPapers = [
  ["Оферта", "8 474 €"],
  ["Бележка", "Плотът идва в петък"],
  ["Печалба", "1 860 €"],
] as const;

const ticks = Array.from({ length: 40 }, (_, i) => i * 9);

/** `papers`: three private things of the firm, each a name and a short value. */
export function Safe({
  papers = companyPapers,
}: {
  papers?: readonly (readonly [name: string, value: string])[];
}) {
  return (
    <div className="safe" aria-hidden="true">
      <div className="safe-body">
        <i className="safe-in back" />
        <i className="safe-in left" />
        <i className="safe-in right" />
        <i className="safe-in top" />
        <i className="safe-in bottom" />
        <i className="safe-out right" />
        <i className="safe-out top" />
        {papers.map(([name, value]) => (
          <div className="safe-paper" key={name}>
            <span>{name}</span>
            <b className="num">{value}</b>
          </div>
        ))}
        <i className="safe-frame" />
        <div className="safe-door">
          <i className="safe-door-back" />
          <i className="safe-door-edge left" />
          <i className="safe-door-edge right" />
          <i className="safe-door-edge top" />
          <div className="safe-door-front">
            <Image src="/pakto-logo.svg" alt="" width={97} height={32} />
          </div>
          <div className="safe-lock">
            <svg viewBox="0 0 200 200" className="safe-dial">
              <circle cx="100" cy="100" r="98" />
              {ticks.map((angle) => (
                <line
                  key={angle}
                  x1="100"
                  y1="8"
                  x2="100"
                  y2={angle % 45 === 0 ? 26 : 17}
                  transform={`rotate(${angle} 100 100)`}
                />
              ))}
            </svg>
            <i className="safe-hub" />
            <div className="safe-wheel">
              <i />
              <i />
              <i />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
