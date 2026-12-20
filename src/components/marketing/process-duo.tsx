"use client";

import { useEffect, useRef, useState } from "react";

/*
 * "02 / Как работи": one project seen from both sides while the visitor scrolls. The section is pinned
 * (sticky) and scroll progress picks one of six states: draft, sent, change requested, v2 sent, approved,
 * payments created. Everything else (what is shown in the staff window and on the client's phone) is
 * CSS in site.css (`.duo`, `[data-s]` and the reached-state classes `r1`…`r5`).
 */

const STATES = 6;
const capOf = [0, 0, 1, 1, 2, 3];
const signals: Record<number, ["r" | "l", string]> = {
  1: ["r", "линк по имейл"],
  2: ["l", "искане за промяна"],
  3: ["r", "нова версия"],
  4: ["l", "одобрение"],
  5: ["r", "плащания"],
};

export function ProcessDuo() {
  const ref = useRef<HTMLDivElement>(null);
  const [s, setS] = useState(0);
  const [p, setP] = useState(0);
  const [wire, setWire] = useState<{
    n: number;
    dir: "r" | "l" | null;
    label: string;
  }>({
    n: 0,
    dir: null,
    label: "",
  });
  const prev = useRef(0);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const rect = node.getBoundingClientRect();
      const stick = node.firstElementChild as HTMLElement | null;
      const range = rect.height - (stick?.offsetHeight ?? 0);
      const progress =
        range > 0 ? Math.max(0, Math.min(1, -rect.top / range)) : 0;
      setP(progress);
      setS(Math.min(STATES - 1, Math.floor(progress * (STATES + 0.2))));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onScroll);
    };
  }, []);

  useEffect(() => {
    const before = prev.current;
    prev.current = s;
    const signal = signals[s];
    if (s <= before || !signal) return;
    // Not during the effect itself: the signal restarts on the next frame with a new key.
    const frame = requestAnimationFrame(() =>
      setWire((w) => ({ n: w.n + 1, dir: signal[0], label: signal[1] })),
    );
    return () => cancelAnimationFrame(frame);
  }, [s]);

  const cap = capOf[s];
  const duoClass = [
    "duo",
    ...[1, 2, 3, 4, 5].filter((n) => s >= n).map((n) => `r${n}`),
  ].join(" ");
  const stepClass = (k: number) =>
    k === cap ? "on" : k < cap ? "done" : undefined;
  const hint =
    s === 0 ? "↓ скролни надолу" : s === 2 ? "Подготвяш новата версия…" : "";

  return (
    <div
      ref={ref}
      className={duoClass}
      id="duo"
      data-s={s}
      style={{ "--p": p } as React.CSSProperties}
    >
      <div className="duo-stick">
        <div className="duo-top pad">
          <ol className="duo-steps mono">
            <li className={stepClass(0)}>01 Оферта</li>
            <li className={stepClass(1)}>02 Промяна</li>
            <li className={stepClass(2)}>03 Одобрение</li>
            <li className={stepClass(3)}>04 Плащания</li>
          </ol>
          <div className="duo-bar">
            <i />
          </div>
        </div>
        <div className="duo-cap pad">
          <div
            className={`duo-capin${cap === 0 ? " on" : ""}`}
            aria-hidden={cap !== 0}
          >
            <b className="duo-n">01</b>
            <div>
              <h3>Изпращаш офертата.</h3>
              <p>
                Клиентът я получава по имейл и я отваря от телефона си, без
                регистрация.
              </p>
            </div>
          </div>
          <div
            className={`duo-capin${cap === 1 ? " on" : ""}`}
            aria-hidden={cap !== 1}
          >
            <b className="duo-n">02</b>
            <div>
              <h3>Клиентът иска промяна.</h3>
              <p>
                Клиентът пише какво да се промени. Ти пращаш нова версия, а той
                вижда разликите ред по ред.
              </p>
            </div>
          </div>
          <div
            className={`duo-capin${cap === 2 ? " on" : ""}`}
            aria-hidden={cap !== 2}
          >
            <b className="duo-n">03</b>
            <div>
              <h3>Клиентът казва „да“.</h3>
              <p>
                Одобрява с името си и 6-цифрен код от имейла. Pakto записва кой,
                кога и коя версия е одобрил.
              </p>
            </div>
          </div>
          <div
            className={`duo-capin${cap === 3 ? " on" : ""}`}
            aria-hidden={cap !== 3}
          >
            <b className="duo-n">04</b>
            <div>
              <h3>Плащанията са готови.</h3>
              <p>
                След одобрението Pakto разпределя сумата по етапи: аванс,
                междинно и окончателно плащане. Клиентът ги вижда в портала.
              </p>
            </div>
          </div>
        </div>
        <div className="duo-stage pad">
          <div className="duo-side lbl duo-l">Твоят екран в Pakto</div>
          <div className="duo-side lbl duo-r">Телефонът на клиента</div>

          <div className="win" aria-hidden>
            <div className="win-bar">
              <i />
              <i />
              <i />
              <span className="mono">
                pakto.net/app/proekti/kuhnya-shipka-9
              </span>
            </div>
            <div className="win-body">
              <div className="win-main">
                <div className="win-h">
                  <div>
                    <b>Кухня, ул. Шипка 9</b>
                    <small>Г. Иванов · Студио Линия</small>
                  </div>
                  <span className="tag st st0">v1 · чернова</span>
                  <span className="tag b st st1">v1 · изпратена</span>
                  <span className="tag w st st2">поискана промяна</span>
                  <span className="tag b st st3">v2 · изпратена</span>
                  <span className="tag ok st st4">v2 · одобрена</span>
                </div>
                <div className="win-rows">
                  <div className="wr">
                    <span>Шкафове, 4,2 л.м.</span>
                    <span className="mono">5 460 €</span>
                  </div>
                  <div className="wr chg">
                    <span>
                      <span className="o1">Плот кварц</span>
                      <span className="o2">Плот гранит</span>, 4,2 л.м.
                    </span>
                    <span className="mono">
                      <s className="o2">1 974</s>{" "}
                      <span className="o1">1 974 €</span>
                      <span className="o2">1 754 €</span>
                    </span>
                  </div>
                  <div className="wr">
                    <span>Монтаж</span>
                    <span className="mono">720 €</span>
                  </div>
                  <div className="wr nw">
                    <span>+ Осветление под шкафовете</span>
                    <span className="mono">540 €</span>
                  </div>
                </div>
                <div className="win-tot">
                  <span className="lbl">
                    Общо без ДДС <em className="o2">+320 € спрямо v1</em>
                  </span>
                  <b className="mono">
                    <span className="o1">8 154 €</span>
                    <span className="o2">8 474 €</span>
                  </b>
                </div>
                <div className="win-act">
                  <span className="btn p sendb">
                    <span className="o1">Изпрати на клиента</span>
                    <span className="o2">Изпрати v2</span>
                  </span>
                  <span className="win-hint mono">{hint}</span>
                </div>
                <div className="pays">
                  <div>
                    <span className="lbl">Аванс 30%</span>
                    <b className="mono">2 542 €</b>
                    <i className="tag b">чака плащане</i>
                  </div>
                  <div>
                    <span className="lbl">Етап 2 · 40%</span>
                    <b className="mono">3 390 €</b>
                    <i className="tag">след етап 2</i>
                  </div>
                  <div>
                    <span className="lbl">Окончателно</span>
                    <b className="mono">2 542 €</b>
                    <i className="tag">при предаване</i>
                  </div>
                </div>
                <div className="stamp mono">
                  Одобрено<small>20.11 · 14:32 · v2</small>
                </div>
              </div>
              <div className="win-feed">
                <span className="lbl">История</span>
                <div className="ev e1">
                  <small className="mono">18.11 · 09:14</small>Изпратена оферта
                  v1
                </div>
                <div className="ev e1b">
                  <small className="mono">18.11 · 19:40</small>Г. Иванов отвори
                  офертата
                </div>
                <div className="ev e2 w">
                  <small className="mono">20.11 · 11:08</small>Поискана промяна:
                  „Може ли и осветление под шкафовете? И гранит вместо кварц?“
                </div>
                <div className="ev e3">
                  <small className="mono">20.11 · 13:55</small>Изпратена v2 ·
                  +320 €
                </div>
                <div className="ev e4 ok">
                  <small className="mono">20.11 · 14:32</small>Одобрена от
                  Георги Иванов · код от имейла
                </div>
                <div className="ev e5">
                  <small className="mono">20.11 · 14:32</small>Плащанията по
                  етапи са създадени · 8 474 €
                </div>
              </div>
            </div>
          </div>

          <div
            key={wire.n}
            className={`wire${wire.dir ? ` go-${wire.dir}` : ""}`}
            aria-hidden
          >
            <span className="wire-l"></span>
            <span className="dot"></span>
            <span className="wire-t mono">{wire.label}</span>
          </div>

          <div className="phone" aria-hidden>
            <div className="ph-in">
              <div className="ph-bar mono">
                <span className="ph-time">14:32</span>
                <span>●●● 5G</span>
              </div>

              <div className="scr scr0">
                <div className="lock-t">14:32</div>
                <div className="lock-d">четвъртък, 20 ноември</div>
                <div className="notif">
                  <b>Имейл · Студио Линия</b>
                  <span>
                    Оферта за Кухня, ул. Шипка 9. Вижте я и отговорете от
                    телефона.
                  </span>
                </div>
              </div>

              <div className="scr scr1">
                <div className="pt">
                  <span className="lbl">Студио Линия · №0218</span>
                  <span className="tag b v1t">v1</span>
                  <span className="tag w v2t">v2 · разлики</span>
                </div>
                <b className="pt-h">Кухня, ул. Шипка 9</b>
                <div className="prow">
                  <span>Шкафове</span>
                  <span className="mono">5 460 €</span>
                </div>
                <div className="prow chg">
                  <span>
                    <span className="o1">Плот кварц</span>
                    <span className="o2">Плот гранит</span>
                  </span>
                  <span className="mono">
                    <span className="o1">1 974 €</span>
                    <span className="o2">−220 €</span>
                  </span>
                </div>
                <div className="prow">
                  <span>Монтаж</span>
                  <span className="mono">720 €</span>
                </div>
                <div className="prow nw">
                  <span>+ Осветление</span>
                  <span className="mono">+540 €</span>
                </div>
                <div className="prow tot">
                  <b>Общо</b>
                  <b className="mono">
                    <span className="o1">8 154 €</span>
                    <span className="o2">8 474 €</span>
                  </b>
                </div>
                <div className="pbtn">
                  <span className="yes">Одобрявам</span>
                  <span className="no">Искам промяна</span>
                </div>
                <div className="bubble">
                  Може ли и осветление под шкафовете? И гранит вместо кварц?
                </div>
              </div>

              <div className="scr scr4">
                <span className="lbl">Одобряване на v2 · 8 474 €</span>
                <span className="fl">Име и фамилия</span>
                <div className="inp typed">
                  <span>Георги Иванов</span>
                </div>
                <span className="fl">Код от имейла</span>
                <div className="code mono">
                  <i>4</i>
                  <i>8</i>
                  <i>2</i>
                  <i>9</i>
                  <i>1</i>
                  <i>3</i>
                </div>
                <div className="okb">✓ Одобрено · 14:32</div>
                <small className="mono rc">
                  Разписка с PDF е изпратена на имейла Ви
                </small>
              </div>

              <div className="scr scr5">
                <span className="lbl">Плащания по проекта</span>
                <div className="pp now">
                  <span>Аванс 30%</span>
                  <b className="mono">2 542 €</b>
                  <em>Платих</em>
                </div>
                <div className="pp">
                  <span>Етап 2 · 40%</span>
                  <b className="mono">3 390 €</b>
                </div>
                <div className="pp">
                  <span>Окончателно</span>
                  <b className="mono">2 542 €</b>
                </div>
                <small className="mono rc">Етап 1 от 3 · срок 12.12</small>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
