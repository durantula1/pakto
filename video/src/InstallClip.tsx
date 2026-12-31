import type { CSSProperties, ReactNode } from "react";
import {
  AbsoluteFill,
  continueRender,
  delayRender,
  Img,
  interpolate,
  staticFile,
  useCurrentFrame,
} from "remotion";

import { glide, progress, seconds } from "./theme";

/**
 * How Pakto gets on a phone, once for iPhone and once for Android: six steps with the same timing, which the
 * page reads from src/components/install/steps.ts (STEP_STARTS); change both together. The captions address
 * nobody, so the clip serves /advokati ("Вие") and the app ("ти"). The app's screens in public/install are
 * real screenshots (390 × 794 at 3x) of the demo law firm; take them again when those screens change.
 */
export type InstallPlatform = "iphone" | "android";

/** Only law firms have notifications on the phone, so the clip for the others ends with the open app. */
export type InstallFirm = "legal" | "general";

const starts = [0, 3, 7.5, 11.5, 15, 19.5].map(seconds);
export const installFrames = (firm: InstallFirm) =>
  firm === "legal" ? seconds(29) : starts[5]!;

const captions: Record<InstallPlatform, string[]> = {
  iphone: [
    "pakto.net в Safari или Chrome",
    "Менюто до адреса, после „Сподели“",
    "„Добави към Начален екран“",
    "„Добави“",
    "Pakto е на телефона",
    "Включване на известията",
  ],
  android: [
    "pakto.net в Chrome",
    "Трите точки горе вдясно",
    "„Инсталиране и създаване на пряк път“",
    "„Инсталиране“",
    "Pakto е на телефона",
    "Включване на известията",
  ],
};

const ink = "#0b0b0b";
const paper = "#f1f0eb";
const blue = "#1d36ff";
/** The phone's own buttons and grey, so they do not read as Pakto's. */
const system = "#0a6cff";
const grey = "#8b8b90";

const W = 390;
const H = 844;
const STATUS = 50;
const STRIP = 300;

// The clip draws with the site's font wherever it is rendered.
if (typeof document !== "undefined") {
  const handle = delayRender("Inter Tight");
  void Promise.all(
    [
      ["cyrillic", "U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116"],
      ["latin", "U+0000-00FF, U+2000-206F, U+20AC, U+2190-2193"],
    ].map(async ([name, unicodeRange]) => {
      const face = new FontFace(
        "Inter Tight",
        `url(${staticFile(`fonts/inter-tight-${name}-wght-normal.woff2`)})`,
        { weight: "100 900", unicodeRange },
      );
      document.fonts.add(await face.load());
    }),
  ).then(() => continueRender(handle));
}

type Point = { x: number; y: number };
/** `x`, `y`: the point of the phone in the middle of the picture; `z`: its scale. */
type View = Point & { z: number };

const wide = (y: number): View => ({ x: W / 2, y, z: 1.6 });
const TOP = 286;
const BOTTOM = 548;

const cameras: Record<InstallPlatform, { at: number; view: View }[]> = {
  iphone: [
    { at: 0, view: wide(TOP) },
    { at: 2.6, view: { x: 160, y: 650, z: 1.95 } },
    { at: 7.4, view: wide(BOTTOM) },
    { at: 11.4, view: wide(TOP) },
    { at: 14.8, view: wide(TOP + 20) },
    { at: 19.3, view: wide(TOP) },
  ],
  android: [
    { at: 0, view: wide(TOP) },
    { at: 2.9, view: { x: 232, y: 232, z: 1.95 } },
    { at: 7.2, view: { x: 222, y: 250, z: 1.95 } },
    { at: 11.2, view: wide(BOTTOM) },
    { at: 14.8, view: wide(TOP + 20) },
    { at: 19.3, view: wide(TOP) },
  ],
};

/** Where and when the finger taps, in the phone's own pixels. */
const taps: Record<InstallPlatform, (Point & { at: number })[]> = {
  iphone: [
    { x: 97, y: 794, at: 4.4 },
    { x: 145, y: 677, at: 6.6 },
    { x: 200, y: 611, at: 10.4 },
    { x: 345, y: 122, at: 13.7 },
    { x: 67, y: 355, at: 17.4 },
    { x: 106, y: 381, at: 21.3 },
    { x: 270, y: 457, at: 23 },
  ],
  android: [
    { x: 362, y: 76, at: 4.6 },
    { x: 250, y: 321, at: 9.8 },
    { x: 180, y: 652, at: 13 },
    { x: 67, y: 355, at: 17.4 },
    { x: 106, y: 381, at: 21.3 },
    { x: 195, y: 432, at: 23 },
  ],
};

function useView(platform: InstallPlatform): View {
  const frame = useCurrentFrame();
  const [first, ...moves] = cameras[platform];
  return moves.reduce((from, { at, view }) => {
    const p = glide(frame, seconds(at), 24);
    return {
      x: from.x + (view.x - from.x) * p,
      y: from.y + (view.y - from.y) * p,
      z: from.z + (view.z - from.z) * p,
    };
  }, first!.view);
}

function Icon({
  d,
  size = 22,
  stroke = 2,
  style,
}: {
  d: string;
  size?: number;
  stroke?: number;
  style?: CSSProperties;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ flexShrink: 0, ...style }}
    >
      <path d={d} />
    </svg>
  );
}
const icons = {
  share:
    "M12 15V3M8 6.5 12 3l4 3.5M7 10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-1",
  plus: "M12 8v8M8 12h8M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z",
  back: "M15 5l-7 7 7 7",
  menu: "M5 7h14M5 12h14M5 17h10",
  tabs: "M9 4h9a2 2 0 0 1 2 2v9M6 8h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z",
  close: "M6 6l12 12M18 6 6 18",
  install:
    "M12 3v9M8.5 9 12 12.5 15.5 9M20 13v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h3M9 21h6",
  link: "M9 7H7a5 5 0 0 0 0 10h2M15 7h2a5 5 0 0 1 0 10h-2M8 12h8",
  home: "M4 11 12 4l8 7M6 9.5V20h12V9.5",
} as const;

function Dots({ vertical = false }: { vertical?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width={24} height={24} fill="currentColor">
      {[5, 12, 19].map((at) => (
        <circle
          key={at}
          cx={vertical ? 12 : at}
          cy={vertical ? at : 12}
          r={2.1}
        />
      ))}
    </svg>
  );
}

function AppIcon({ size, round = false }: { size: number; round?: boolean }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: round ? "50%" : size * 0.23,
        overflow: "hidden",
        background: ink,
      }}
    >
      <svg viewBox="0 0 80 80" width={size} height={size}>
        <g
          transform={
            round ? "translate(40 40) scale(.88) translate(-40 -40)" : undefined
          }
        >
          <rect x="19" y="16" width="12" height="50" rx="6" fill={paper} />
          <circle cx="43" cy="32" r="18" fill={blue} />
          <polyline
            points="34,32 40,38 52,26"
            fill="none"
            stroke="#fff"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </svg>
    </div>
  );
}

/** What the step does not need is a grey bar, so nobody searches for words that differ from phone to phone. */
function Bar({ width, style }: { width: number; style?: CSSProperties }) {
  return (
    <span
      style={{
        display: "block",
        width,
        height: 9,
        borderRadius: 5,
        background: "#dcdce0",
        ...style,
      }}
    />
  );
}

function Screen({ name, from = 0 }: { name: string; from?: number }) {
  const frame = useCurrentFrame();
  return (
    <Img
      src={staticFile(`install/${name}.png`)}
      style={{
        position: "absolute",
        left: 0,
        top: STATUS,
        width: W,
        height: H - STATUS,
        opacity: from ? progress(frame, from, 8) : 1,
      }}
    />
  );
}

function Dim({ amount }: { amount: number }) {
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: "#000",
        opacity: amount * 0.38,
      }}
    />
  );
}

/** 0 → 1 at `from`, back to 0 at `to`. */
function useShown(from: number, to: number, duration = 12) {
  const frame = useCurrentFrame();
  return (
    progress(frame, seconds(from), duration) *
    (1 - progress(frame, seconds(to), 8))
  );
}

const row: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 14,
  height: 50,
  padding: "0 18px",
  fontSize: 16.5,
  fontWeight: 600,
};

function SafariBar() {
  const glass: CSSProperties = {
    display: "grid",
    placeItems: "center",
    height: 48,
    borderRadius: 24,
    background: "rgba(255,255,255,.96)",
    boxShadow: "0 4px 18px rgba(0,0,0,.22)",
    color: ink,
  };
  return (
    <div
      style={{
        position: "absolute",
        left: 13,
        right: 13,
        bottom: 26,
        display: "flex",
        gap: 10,
      }}
    >
      <div style={{ ...glass, width: 48 }}>
        <Icon d={icons.back} />
      </div>
      {/* iOS 27: the page menu sits in the address field, and the tabs took the place of the three dots. */}
      <div
        style={{
          ...glass,
          position: "relative",
          flex: 1,
          fontSize: 17,
          fontWeight: 600,
        }}
      >
        <Icon d={icons.menu} style={{ position: "absolute", left: 15 }} />
        pakto.net
      </div>
      <div style={{ ...glass, width: 48 }}>
        <Icon d={icons.tabs} />
      </div>
    </div>
  );
}

function IphoneBrowser({ firm }: { firm: InstallFirm }) {
  const menu = useShown(4.6, 6.9);
  const sheet = useShown(7.1, 10.7, 16);
  const dialog = useShown(10.9, 14, 16);
  return (
    <>
      <Screen name={`site-${firm}`} />
      <SafariBar />
      <div
        style={{
          position: "absolute",
          left: 40,
          bottom: 84,
          width: 250,
          padding: "8px 0",
          borderRadius: 28,
          background: "#fff",
          boxShadow: "0 14px 50px rgba(0,0,0,.35)",
          opacity: menu,
          transform: `scale(${0.6 + menu * 0.4})`,
          transformOrigin: "22% 100%",
        }}
      >
        {[120, 150, 0, 96].map((width) =>
          width ? (
            <div key={width} style={row}>
              <Bar width={20} style={{ height: 20 }} />
              <Bar width={width} />
            </div>
          ) : (
            <div key="share" style={{ ...row, color: ink }}>
              <Icon d={icons.share} /> Сподели
            </div>
          ),
        )}
      </div>

      <Dim amount={Math.max(sheet, dialog)} />
      <div
        style={{
          position: "absolute",
          inset: "300px 0 0",
          borderRadius: "34px 34px 0 0",
          background: "#f2f2f6",
          transform: `translateY(${(1 - sheet) * 560}px)`,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 14,
            padding: "24px 22px 18px",
          }}
        >
          <AppIcon size={50} />
          <div>
            <div style={{ fontSize: 17, fontWeight: 700 }}>Pakto</div>
            <div style={{ fontSize: 14.5, color: grey }}>pakto.net</div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 20, padding: "8px 22px 20px" }}>
          {[0, 1, 2, 3, 4].map((item) => (
            <div key={item} style={{ display: "grid", gap: 8 }}>
              <span
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 14,
                  background: "#dcdce0",
                }}
              />
              <Bar width={40} style={{ margin: "0 auto", height: 7 }} />
            </div>
          ))}
        </div>
        <div style={{ margin: "0 16px", borderRadius: 22, background: "#fff" }}>
          {[130, 170].map((width) => (
            <div key={width} style={{ ...row, borderBottom: "1px solid #eee" }}>
              <Bar width={22} style={{ height: 22 }} />
              <Bar width={width} />
            </div>
          ))}
          <div style={{ ...row, color: ink, borderBottom: "1px solid #eee" }}>
            <Icon d={icons.plus} /> Добави към Начален екран
          </div>
          <div style={row}>
            <Bar width={22} style={{ height: 22 }} />
            <Bar width={110} />
          </div>
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          inset: "88px 0 0",
          borderRadius: "34px 34px 0 0",
          background: "#f2f2f6",
          transform: `translateY(${(1 - dialog) * 780}px)`,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "14px 14px 20px",
          }}
        >
          <span
            style={{
              display: "grid",
              placeItems: "center",
              width: 40,
              height: 40,
              borderRadius: 20,
              background: "#fff",
            }}
          >
            <Icon d={icons.close} size={18} />
          </span>
          <span style={{ fontSize: 14.5, fontWeight: 700 }}>
            Добави към Начален екран
          </span>
          <span
            style={{
              padding: "10px 16px",
              borderRadius: 20,
              background: system,
              color: "#fff",
              fontSize: 15.5,
              fontWeight: 700,
            }}
          >
            Добави
          </span>
        </div>
        <div style={{ margin: "0 16px", borderRadius: 22, background: "#fff" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 16,
              padding: 18,
            }}
          >
            <AppIcon size={62} />
            <div style={{ flex: 1 }}>
              <div
                style={{
                  paddingBottom: 9,
                  borderBottom: "1px solid #e4e4e8",
                  fontSize: 18,
                }}
              >
                Pakto
              </div>
              <div style={{ paddingTop: 9, fontSize: 14.5, color: grey }}>
                https://pakto.net
              </div>
            </div>
          </div>
        </div>
        <div
          style={{
            ...row,
            margin: "16px 16px 0",
            height: 58,
            justifyContent: "space-between",
            borderRadius: 22,
            background: "#fff",
            fontWeight: 500,
          }}
        >
          Отвори като уеб приложение
          <span
            style={{
              display: "flex",
              justifyContent: "flex-end",
              width: 56,
              padding: 3,
              borderRadius: 16,
              background: "#34c759",
            }}
          >
            <span
              style={{
                width: 32,
                height: 24,
                borderRadius: 12,
                background: "#fff",
              }}
            />
          </span>
        </div>
      </div>
    </>
  );
}

function AndroidBrowser({ firm }: { firm: InstallFirm }) {
  const menu = useShown(4.8, 10.1);
  const sheet = useShown(10.4, 13.3, 16);
  return (
    <>
      <div
        style={{ position: "absolute", inset: "52px 0 0", overflow: "hidden" }}
      >
        <Screen name={`site-${firm}`} />
      </div>
      <div
        style={{
          position: "absolute",
          inset: `${STATUS}px 0 auto`,
          display: "flex",
          alignItems: "center",
          gap: 14,
          height: 54,
          padding: "0 16px",
          background: "#fff",
          color: "#3c4043",
        }}
      >
        <Icon d={icons.home} />
        <span
          style={{
            flex: 1,
            padding: "9px 18px",
            borderRadius: 22,
            background: "#eef0f3",
            fontSize: 16,
            fontWeight: 500,
          }}
        >
          pakto.net
        </span>
        <Dots vertical />
      </div>
      <div
        style={{
          position: "absolute",
          top: 58,
          right: 8,
          width: 292,
          padding: "10px 0",
          borderRadius: 18,
          background: "#fff",
          boxShadow: "0 10px 40px rgba(0,0,0,.35)",
          opacity: menu,
          transform: `scale(${0.6 + menu * 0.4})`,
          transformOrigin: "96% 0",
        }}
      >
        {[128, 92, 150, 116].map((width) => (
          <div key={width} style={{ ...row, height: 54 }}>
            <Bar width={20} style={{ height: 20 }} />
            <Bar width={width} />
          </div>
        ))}
        <div
          style={{
            ...row,
            height: 68,
            color: ink,
            fontSize: 16,
            lineHeight: 1.25,
          }}
        >
          <Icon d={icons.install} />
          Инсталиране и създаване на пряк път
        </div>
        {[104, 138].map((width) => (
          <div key={width} style={{ ...row, height: 54 }}>
            <Bar width={20} style={{ height: 20 }} />
            <Bar width={width} />
          </div>
        ))}
      </div>

      <Dim amount={sheet} />
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: 330,
          borderRadius: "28px 28px 0 0",
          background: "#fff",
          transform: `translateY(${(1 - sheet) * 340}px)`,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 16,
            padding: "28px 24px 20px",
          }}
        >
          <AppIcon size={52} round />
          <div>
            <div style={{ fontSize: 19, fontWeight: 700 }}>Pakto</div>
            <div style={{ fontSize: 15, color: grey }}>pakto.net</div>
          </div>
        </div>
        {(
          [
            [icons.install, "Инсталиране", true],
            [icons.link, "Създаване на пряк път", false],
          ] as const
        ).map(([d, label, on]) => (
          <div
            key={label}
            style={{
              ...row,
              height: 76,
              margin: "0 16px 10px",
              borderRadius: 18,
              background: on ? "#e6eeff" : "#f4f5f7",
              color: on ? ink : grey,
              fontSize: 17.5,
              fontWeight: on ? 700 : 500,
            }}
          >
            <Icon d={d} /> {label}
          </div>
        ))}
      </div>
    </>
  );
}

function Home({ round }: { round: boolean }) {
  const frame = useCurrentFrame();
  const landed = progress(frame, seconds(15.2), 16);
  const gone = progress(frame, seconds(17.7), 10);
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: "linear-gradient(170deg, #cfd6e6, #8f9cc0)",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: "96px 27px auto",
          display: "grid",
          gridTemplateColumns: "repeat(4, 80px)",
          justifyContent: "space-between",
          rowGap: 30,
        }}
      >
        {Array.from({ length: 16 }, (_, index) =>
          index === 8 ? (
            <div
              key={index}
              style={{
                display: "grid",
                justifyItems: "center",
                gap: 8,
                fontSize: 13.5,
                fontWeight: 600,
                color: ink,
                opacity: landed,
                transform: `scale(${interpolate(landed, [0, 1], [2.2, 1]) * (1 + gone * 0.06)})`,
              }}
            >
              <AppIcon size={64} round={round} />
              Pakto
            </div>
          ) : (
            <div
              key={index}
              style={{ display: "grid", justifyItems: "center", gap: 14 }}
            >
              <span
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: round ? "50%" : 15,
                  background: "rgba(255,255,255,.42)",
                }}
              />
              <span
                style={{
                  width: 38,
                  height: 7,
                  borderRadius: 4,
                  background: "rgba(255,255,255,.5)",
                }}
              />
            </div>
          ),
        )}
      </div>
    </div>
  );
}

/** The real app: opens from the icon, then its settings; the phone asks and the switches come on. */
type Variant = { platform: InstallPlatform; firm: InstallFirm };

function App({ platform, firm }: Variant) {
  const frame = useCurrentFrame();
  const open = progress(frame, seconds(17.7), 14);
  const ask = useShown(21.6, 23.2, 8);
  if (!open) return null;
  const iphone = platform === "iphone";
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: paper,
        borderRadius: (1 - open) * 60,
        opacity: Math.min(1, open * 3),
        overflow: "hidden",
        transform: `scale(${0.17 + open * 0.83})`,
        transformOrigin: "67px 355px",
      }}
    >
      <Screen name={`today-${firm}`} />
      <Screen name="notifications-off" from={seconds(19.5)} />
      <Screen name="notifications-on" from={seconds(23.4)} />
      <Dim amount={ask} />
      <div
        style={{
          position: "absolute",
          left: 45,
          top: 300,
          width: 300,
          padding: iphone ? "22px 18px 18px" : "24px 22px 18px",
          borderRadius: 30,
          background: "#fff",
          opacity: ask,
          transform: `scale(${1.12 - ask * 0.12})`,
        }}
      >
        <p style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
          {iphone
            ? "„Pakto“ иска да изпраща известия"
            : "Да се разреши ли на Pakto да изпраща известия?"}
        </p>
        <Bar width={210} style={{ marginTop: 14 }} />
        {iphone ? <Bar width={150} style={{ marginTop: 9 }} /> : null}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: iphone ? "1fr 1fr" : "1fr",
            gap: 10,
            marginTop: iphone ? 40 : 22,
          }}
        >
          {(iphone ? [false, true] : [true, false]).map((yes) => (
            <span
              key={String(yes)}
              style={{
                display: "grid",
                placeItems: "center",
                height: 44,
                borderRadius: 22,
                background: yes ? system : "#ececf0",
                color: "#fff",
                fontSize: 16.5,
                fontWeight: 700,
              }}
            >
              {yes ? (
                "Разреши"
              ) : (
                <Bar width={64} style={{ background: "#c9c9cf" }} />
              )}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function LockScreen({ round }: { round: boolean }) {
  const frame = useCurrentFrame();
  const shown = progress(frame, seconds(24.9), 12);
  const note = progress(frame, seconds(25.7), 16);
  if (!shown) return null;
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: "linear-gradient(170deg, #20284f, #0d1024)",
        color: "#fff",
        opacity: shown,
        textAlign: "center",
      }}
    >
      <p style={{ margin: "92px 0 0", fontSize: 19, fontWeight: 600 }}>
        вторник, 29 декември
      </p>
      <p
        style={{
          margin: 0,
          fontSize: 92,
          fontWeight: 600,
          letterSpacing: "-0.03em",
          lineHeight: 1.1,
        }}
      >
        9:00
      </p>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 14,
          margin: "44px 14px 0",
          padding: "16px 16px",
          borderRadius: 26,
          background: "#fff",
          color: ink,
          textAlign: "left",
          opacity: note,
          transform: `translateY(${(1 - note) * -40}px) scale(${0.94 + note * 0.06})`,
        }}
      >
        <AppIcon size={46} round={round} />
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 17, fontWeight: 700 }}>Наближава срок</div>
          <div style={{ fontSize: 16 }}>Изтича на 31.12.2026</div>
        </div>
        <span style={{ alignSelf: "flex-start", fontSize: 13, color: grey }}>
          сега
        </span>
      </div>
    </div>
  );
}

function Finger({ platform }: { platform: InstallPlatform }) {
  const frame = useCurrentFrame();
  return taps[platform].map(({ x, y, at }) => {
    const t = frame - seconds(at);
    if (t < -18 || t > 14) return null;
    const near = progress(t, -18, 14);
    const pressed = interpolate(t, [-3, 0, 4], [1, 0.78, 1], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
    const ring = progress(t, 0, 14);
    return (
      <div key={at} style={{ position: "absolute", left: x, top: y }}>
        <span
          style={{
            position: "absolute",
            inset: -25,
            borderRadius: "50%",
            border: `3px solid ${blue}`,
            opacity: t >= 0 ? 1 - ring : 0,
            transform: `scale(${1 + ring * 0.9})`,
          }}
        />
        <span
          style={{
            position: "absolute",
            inset: -22,
            borderRadius: "50%",
            background: "rgba(29,54,255,.32)",
            border: "2.5px solid #fff",
            boxShadow: `0 0 0 1.5px ${blue}`,
            opacity: near * (1 - progress(t, 6, 8)),
            transform: `translateY(${(1 - near) * 46}px) scale(${pressed})`,
          }}
        />
      </div>
    );
  });
}

function Phone({ platform, firm }: Variant) {
  const frame = useCurrentFrame();
  const iphone = platform === "iphone";
  const home = progress(frame, seconds(14), 10);
  const light = frame >= seconds(25);
  return (
    <div
      style={{
        position: "relative",
        width: W,
        height: H,
        borderRadius: iphone ? 58 : 40,
        background: paper,
        boxShadow: `0 0 0 11px ${ink}, 0 0 0 13px #3a3a38, 0 40px 90px 10px rgba(0,0,20,.4)`,
        color: ink,
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          overflow: "hidden",
          borderRadius: "inherit",
        }}
      >
        {iphone ? (
          <IphoneBrowser firm={firm} />
        ) : (
          <AndroidBrowser firm={firm} />
        )}
        {home ? (
          <div style={{ position: "absolute", inset: 0, opacity: home }}>
            <Home round={!iphone} />
          </div>
        ) : null}
        <App platform={platform} firm={firm} />
        <LockScreen round={!iphone} />
        <div
          style={{
            position: "absolute",
            inset: "0 0 auto",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            height: STATUS,
            padding: iphone ? "6px 34px 0" : "0 24px",
            fontSize: 16,
            fontWeight: 700,
            color: light ? "#fff" : ink,
          }}
        >
          <span>9:00</span>
          <span
            style={{
              position: "absolute",
              left: "50%",
              top: iphone ? 12 : 14,
              width: iphone ? 112 : 20,
              height: iphone ? 32 : 20,
              marginLeft: iphone ? -56 : -10,
              borderRadius: 20,
              background: "#000",
            }}
          />
          <span
            style={{
              width: 26,
              height: 13,
              borderRadius: 4,
              background: "currentColor",
            }}
          />
        </div>
        <span
          style={{
            position: "absolute",
            left: "50%",
            bottom: 8,
            width: 134,
            height: 5,
            marginLeft: -67,
            borderRadius: 3,
            background: light ? "#fff" : ink,
          }}
        />
        <Finger platform={platform} />
      </div>
    </div>
  );
}

function Caption({
  children,
  from,
  to,
  last,
}: {
  children: ReactNode;
  from: number;
  to: number;
  last: boolean;
}) {
  const frame = useCurrentFrame();
  // Already in place at `from`, so a jump to a step never lands on an empty caption.
  const shown = from ? progress(frame, from - 8, 12) : 1;
  const gone = last ? 0 : progress(frame, to - 14, 6);
  return (
    <div
      style={{
        position: "absolute",
        inset: "0 64px 20px",
        display: "flex",
        alignItems: "center",
        gap: 40,
        opacity: shown * (1 - gone),
        transform: `translateY(${(1 - shown) * 26}px)`,
      }}
    >
      {children}
    </div>
  );
}

export function InstallClip({ platform, firm }: Variant) {
  const end = installFrames(firm);
  const steps = starts.filter((start) => start < end);
  const frame = useCurrentFrame();
  const view = useView(platform);
  const step = steps.filter((start) => frame >= start).length - 1;
  return (
    <AbsoluteFill
      style={{
        background: "#d9d7ce",
        fontFamily: '"Inter Tight", Arial, sans-serif',
        overflow: "hidden",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: 540 - view.x * view.z,
          top: STRIP + 525 - view.y * view.z,
          transform: `scale(${view.z})`,
          transformOrigin: "0 0",
        }}
      >
        <Phone platform={platform} firm={firm} />
      </div>
      <div
        style={{
          position: "absolute",
          inset: "0 0 auto",
          height: STRIP,
          background: blue,
          color: "#fff",
        }}
      >
        {captions[platform].slice(0, steps.length).map((text, index) => (
          <Caption
            key={text}
            from={steps[index]!}
            to={steps[index + 1] ?? end}
            last={index === steps.length - 1}
          >
            <span
              style={{
                fontSize: 190,
                fontWeight: 800,
                letterSpacing: "-0.06em",
                lineHeight: 1,
              }}
            >
              {index + 1}
            </span>
            <span
              style={{
                fontSize: 62,
                fontWeight: 700,
                letterSpacing: "-0.03em",
                lineHeight: 1.08,
                textWrap: "balance",
              }}
            >
              {text}
            </span>
          </Caption>
        ))}
        <div
          style={{
            position: "absolute",
            inset: "auto 64px 30px",
            display: "flex",
            gap: 10,
          }}
        >
          {steps.map((start, index) => (
            <span
              key={start}
              style={{
                flex: 1,
                height: 8,
                background: "rgba(255,255,255,.3)",
              }}
            >
              <span
                style={{
                  display: "block",
                  height: 8,
                  background: "#fff",
                  width: `${
                    index < step
                      ? 100
                      : index > step
                        ? 0
                        : ((frame - start) /
                            ((steps[index + 1] ?? end) - start)) *
                          100
                  }%`,
                }}
              />
            </span>
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
}
