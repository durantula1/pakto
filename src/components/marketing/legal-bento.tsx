import Link from "next/link";
import { ArrowRight } from "lucide-react";

/**
 * "За адвокатски кантори" on the home page: everything a law firm gets, as a bento grid
 * (chosen by Mitko 01.12.2026, mockup legal/src/nachalna-bento.html). Each tile shows the real
 * screen in miniature instead of an icon.
 */
export function LegalBento() {
  return (
    <section id="vazmozhnosti" className="sec lb">
      <div className="g12 sh">
        <div className="num lbl">02 / Възможности</div>
        <h2>
          Всичко за кантората. <span className="lb-blue">На едно място.</span>
        </h2>
        <p>
          Календар със заседания и срокове, напомняния по имейл, досие и файлове
          за всяко дело и личен линк за клиента. Включвате само каквото Ви
          трябва.
        </p>
      </div>
      <div className="lb-grid">
        <div className="lb-t lb-white lb-c7 lb-r2">
          <span className="lb-n">
            <span>01 · Календар</span>
            <span>Седмица · Месец</span>
          </span>
          <h3>Заседания, срокове и срещи в една седмица.</h3>
          <p>Всяко събитие е вързано с делото си и има отговорник.</p>
          <div className="lb-viz lb-wk" aria-hidden="true">
            <div>
              <span className="lb-d">ПОН 07</span>
              <span className="lb-e h">
                <b>09:30 Заседание</b>гр.д. 1120 · СГС
              </span>
              <span className="lb-e m">
                <b>14:00 Среща</b>И. Петров
              </span>
            </div>
            <div>
              <span className="lb-d on">ВТ 08 · днес</span>
              <span className="lb-e m">
                <b>09:00 Среща</b>М. Колева
              </span>
              <span className="lb-e s">
                <b>Срок днес</b>Отговор на иск
              </span>
              <span className="lb-e h">
                <b>14:00 Заседание</b>адм.д. 301
              </span>
            </div>
            <div>
              <span className="lb-d">СР 09</span>
              <span className="lb-e h">
                <b>10:30 Заседание</b>т.д. 88 · СГС
              </span>
            </div>
            <div className="lb-x">
              <span className="lb-d">ЧЕТ 10</span>
              <span className="lb-e s">
                <b>Срок</b>Становище по СТЕ
              </span>
              <span className="lb-e h">
                <b>14:30 Заседание</b>гр.д. 1482 · СРС
              </span>
            </div>
            <div className="lb-x">
              <span className="lb-d">ПЕТ 11</span>
              <span className="lb-e s">
                <b>Срок</b>Въззивна жалба
              </span>
            </div>
          </div>
        </div>
        <div className="lb-t lb-blue-t lb-c5">
          <span className="lb-n">
            <span>02 · Сутрешен имейл</span>
            <span>пусни / спри</span>
          </span>
          <h3>Денят Ви в 7:30.</h3>
          <div className="lb-viz lb-mail" aria-hidden="true">
            <div className="lb-mh">Днес и утре · вторник, 8 декември</div>
            <div className="lb-row">
              <span className="mono">09:00</span>
              <span>Среща с М. Колева</span>
            </div>
            <div className="lb-row">
              <span className="mono">14:00</span>
              <span>Заседание · адм.д. 301, АССГ, зала 4</span>
            </div>
            <div className="lb-row late">
              <span className="mono">17:30</span>
              <span>Срок: отговор на иск · изтича днес</span>
            </div>
          </div>
        </div>
        <div className="lb-t lb-c5">
          <span className="lb-n">
            <span>03 · Напомняния</span>
            <span>по имейл</span>
          </span>
          <h3>Напомня на Вас, на колегата и на клиента.</h3>
          <div className="lb-viz lb-rem" aria-hidden="true">
            <div>
              <span>1 седмица преди срока</span>
              <span className="mono">✓ на мен</span>
            </div>
            <div>
              <span>1 час преди заседанието</span>
              <span className="mono">✓ на колегата</span>
            </div>
            <div>
              <span>1 ден преди срещата</span>
              <span className="mono">✓ на клиента</span>
            </div>
          </div>
        </div>

        <div className="lb-t lb-c5">
          <span className="lb-n">
            <span>04 · Производства</span>
            <span>едно дело, много номера</span>
          </span>
          <h3>От районния съд до ВКС, в едно дело.</h3>
          <p>
            Новата инстанция е ново производство в същото дело. Историята остава
            цяла.
          </p>
          <div className="lb-viz lb-chain" aria-hidden="true">
            <div>
              <b>I инст.</b>
              <span className="mono">СРС 1482/26</span>
            </div>
            <div className="cur">
              <b>II инст.</b>
              <span className="mono">СГС 3310/27</span>
            </div>
            <div>
              <b>ВКС</b>
              <span className="mono">—</span>
            </div>
            <div>
              <b>ЧСИ</b>
              <span className="mono">—</span>
            </div>
          </div>
        </div>
        <div className="lb-t lb-white lb-c4">
          <span className="lb-n">
            <span>05 · Хранилище</span>
            <span>файлове по дело</span>
          </span>
          <h3>Всеки документ на мястото си.</h3>
          <p>Папки, версии, снимка от телефона и всичко наведнъж в ZIP.</p>
          <div className="lb-viz lb-fold" aria-hidden="true">
            <div>
              <span>▸ Искове и жалби</span>
              <span>6</span>
            </div>
            <div>
              <span>▸ Протоколи</span>
              <span>4</span>
            </div>
            <div>
              <span>▸ Доказателства</span>
              <span>11</span>
            </div>
            <div>
              <span>▸ От клиента</span>
              <span>3</span>
            </div>
          </div>
        </div>
        <div className="lb-t lb-c3">
          <span className="lb-n">
            <span>06 · Абонамент</span>
          </span>
          <h3>В календара на телефона Ви.</h3>
          <p>
            Един личен адрес и заседанията се виждат в Google или Apple
            календар.
          </p>
          <div className="lb-viz lb-sub" aria-hidden="true">
            <span>Google</span>
            <span>Apple</span>
            <span>Outlook</span>
          </div>
        </div>

        <div className="lb-t lb-ink lb-c4">
          <span className="lb-n">
            <span>07 · Клиентски портал</span>
            <span>без регистрация</span>
          </span>
          <h3>Клиентът знае какво става, без да звъни.</h3>
          <div className="lb-viz lb-ph" aria-hidden="true">
            <div>
              <span className="lb-lb">Следващо заседание</span>14 януари, 10:30
              · зала 12
            </div>
            <div>
              <span className="lb-lb">Последно</span>Заседанието беше отложено
            </div>
            <div>
              <span className="lb-lb">Документи за Вас</span>Протокол 26.11.pdf
            </div>
          </div>
        </div>
        <div className="lb-t lb-white lb-c4">
          <span className="lb-n">
            <span>08 · Хонорари</span>
            <span>по избор</span>
          </span>
          <h3>Хонорарът, приет с код от имейла.</h3>
          <div className="lb-viz lb-fee" aria-hidden="true">
            <div>
              <span>Представителство, I инстанция</span>
              <span className="mono">1 800 €</span>
            </div>
            <div>
              <span>Явяване над третото заседание</span>
              <span className="mono">150 € / бр.</span>
            </div>
            <div className="okb">✓ Прието · 21.10 · 18:04</div>
          </div>
        </div>
        <div className="lb-t lb-c4">
          <span className="lb-n">
            <span>09 · Модули</span>
            <span>Настройки</span>
          </span>
          <h3>Включвате само нужното.</h3>
          <div className="lb-viz lb-tg" aria-hidden="true">
            <div>
              <span>Календар</span>
              <i className="sw" />
            </div>
            <div>
              <span>Сутрешен имейл</span>
              <i className="sw" />
            </div>
            <div>
              <span>Хонорари</span>
              <i className="sw" />
            </div>
            <div>
              <span>Задачи</span>
              <i className="sw" />
            </div>
            <div>
              <span>Каталог</span>
              <i className="sw off" />
            </div>
          </div>
        </div>

        <div className="lb-t lb-c8">
          <span className="lb-n">
            <span>10 · Говори като кантора</span>
            <span>тип фирма: Адвокатска кантора</span>
          </span>
          <h3>Pakto говори езика на кантората.</h3>
          <div className="lb-viz lb-terms">
            <div>
              <s>Проекти</s>
              <b>Дела</b>
            </div>
            <div>
              <s>Оферта</s>
              <b>Предложение за хонорар</b>
            </div>
            <div>
              <s>Оферти</s>
              <b>Хонорари</b>
            </div>
          </div>
        </div>
        <div className="lb-t lb-white lb-c4">
          <span className="lb-n">
            <span>11 · Срочник</span>
            <span>с празниците</span>
          </span>
          <h3>Pakto смята кога изтича срокът.</h3>
          <div className="lb-viz lb-dl" aria-hidden="true">
            <div>
              <span>Връчено</span>
              <span>10.11.2026</span>
            </div>
            <div>
              <span>Срок</span>
              <span>1 месец</span>
            </div>
            <div className="res">
              <span>Изтича</span>
              <span>10.12.2026</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** The small "Адвокат ли си?" band on the home page; everything else for law firms is on /advokati. */
export function LegalTeaser() {
  return (
    <section id="advokati" className="pad lt">
      <div className="lt-box">
        <div>
          <span className="lbl">За адвокати</span>
          <h2>
            Адвокат ли си? <span className="lb-blue">Pakto води и дела.</span>
          </h2>
          <p>
            Заседания и срокове с напомняния, досие и файлове за всяко дело и
            личен линк за клиента.
          </p>
        </div>
        <Link href="/advokati" className="btn p">
          Виж Pakto за адвокати <ArrowRight className="size-4" />
        </Link>
      </div>
    </section>
  );
}
