import { FileCheck, Link2, Lock, ShieldCheck, Users } from "lucide-react";

const points = [
  {
    icon: Lock,
    title: "Изпратената оферта се заключва",
    text: "За всяка промяна правиш нова версия, а старата остава в историята.",
  },
  {
    icon: FileCheck,
    title: "Клиентът получава разписка",
    text: "След всяко решение идва PDF по имейл. Ако нещо не е наред, клиентът може да оспори и ти веднага разбираш.",
  },
  {
    icon: Link2,
    title: "Линк, който можеш да смениш",
    text: "Всеки клиент има свой линк, който не може да се налучка. Със „Смени линка“ старият спира веднага.",
  },
  {
    icon: Users,
    title: "Ти решаваш кой какво вижда",
    text: "Всяка фирма работи в свое пространство. Клиентът вижда само своя проект, екипът само това, което му разрешиш.",
  },
  {
    icon: ShieldCheck,
    title: "Резервно копие всяка нощ",
    text: "Връзката с Pakto е криптирана, а данните се архивират всяка нощ на отделно място.",
  },
] as const;

/*
 * The fingerprint is a stack of dashed ellipses. A fixed seed keeps the server and client markup identical
 * (no hydration mismatch) and the print the same on every visit.
 */
function fingerprintRidges() {
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: 17 }, (_, i) => {
    const rx = 5 + i * 4.3;
    const ry = 7 + i * 5.6;
    const length = 2 * Math.PI * Math.sqrt((rx * rx + ry * ry) / 2);
    const dashes: string[] = [];
    for (let run = 0; run < length;) {
      const dash = 8 + rand() * 38;
      const gap = 2 + rand() * 7;
      dashes.push(dash.toFixed(1), gap.toFixed(1));
      run += dash + gap;
    }
    return {
      cx: (rand() * 4 - 2).toFixed(1),
      cy: (i * 0.9 - 6).toFixed(1),
      rx,
      ry,
      dash: dashes.join(" "),
      rotate: (rand() * 16 - 8).toFixed(1),
    };
  });
}

const ridges = fingerprintRidges();

export function DataSecurity({ num }: { num: string }) {
  return (
    <section id="danni" className="dsec">
      <div className="g12 dsec-in">
        <div className="dsec-copy">
          <div className="lbl dsec-num">{num}</div>
          <h2 className="rv">Договореното остава договорено.</h2>
          <p className="dsec-lead rv">
            Какво пази теб и клиента ти, ако някой по-късно не помни. Данните на
            фирмата виждаш само ти и хората, на които дадеш достъп.
          </p>
          <ul>
            {points.map(({ icon: Icon, title, text }) => (
              <li key={title} className="rv">
                <span className="dsec-ic" aria-hidden>
                  <Icon strokeWidth={1.6} />
                </span>
                <div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="dsec-vis" aria-hidden>
          <span className="lbl dsec-corner">Достъп / Фирма</span>
          <svg viewBox="-80 -100 160 200" className="dsec-fp">
            <defs>
              <clipPath id="dsec-shape">
                <ellipse cx="0" cy="0" rx="70" ry="92" />
              </clipPath>
              <linearGradient id="dsec-glow" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--blue)" stopOpacity="0" />
                <stop offset="1" stopColor="var(--blue)" stopOpacity="0.55" />
              </linearGradient>
            </defs>
            <g
              clipPath="url(#dsec-shape)"
              fill="none"
              stroke="var(--paper)"
              strokeLinecap="round"
              strokeWidth="2.6"
            >
              {ridges.map((r) => (
                <ellipse
                  key={r.rx}
                  cx={r.cx}
                  cy={r.cy}
                  rx={r.rx}
                  ry={r.ry}
                  strokeDasharray={r.dash}
                  transform={`rotate(${r.rotate})`}
                />
              ))}
            </g>
            <g clipPath="url(#dsec-shape)">
              <g className="dsec-scan">
                <rect
                  x="-80"
                  y="-40"
                  width="160"
                  height="40"
                  fill="url(#dsec-glow)"
                />
                <line
                  x1="-80"
                  x2="80"
                  y1="0"
                  y2="0"
                  stroke="#4d63ff"
                  strokeWidth="2"
                />
              </g>
            </g>
          </svg>
          <div className="dsec-badge">
            <b>
              <span className="dsec-dot" />
              Твоята фирма
            </b>
          </div>
        </div>
        <div className="lbl dsec-strip">
          <span>Криптирана връзка</span>
          <span>Ежедневен архив</span>
          <span>Изтегли или изтрий данните си по всяко време</span>
        </div>
      </div>
    </section>
  );
}
