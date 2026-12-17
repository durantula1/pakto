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
          Делата, сроковете, клиентите.{" "}
          <span className="lb-blue">В едно приложение.</span>
        </h2>
        <p>
          Календар с напомняния, дела от ЕПЕП, досие с файлове, хонорари и личен
          линк за клиента.
        </p>
      </div>
      <div className="lb-grid">
        <div className="lb-t lb-white lb-c7 lb-r2">
          <span className="lb-n">
            <span>01 · Календар</span>
            <span>Седмица · Месец</span>
          </span>
          <h3>Седмицата на кантората с един поглед.</h3>
          <p>
            Всяко заседание и всеки срок са към делото си и имат отговорник.
          </p>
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
            <span>по желание</span>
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
          <h3>Имейл преди всеки срок и заседание.</h3>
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
            <div>
              <span>2 дни преди срока</span>
              <span className="mono">✓ на екипа</span>
            </div>
          </div>
        </div>

        <div className="lb-t lb-c5">
          <span className="lb-n">
            <span>04 · Производства</span>
            <span>едно дело, много номера</span>
          </span>
          <h3>От районния съд до ВКС. В едно дело.</h3>
          <p>
            Всяка инстанция е отделно производство със свой номер. Историята на
            делото остава цяла.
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
          <h3>Документите са в делото, не в пощата.</h3>
          <p>Папки, версии, снимка от телефона и цялото дело в един ZIP.</p>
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
            <span>06 · Свързване</span>
          </span>
          <h3>Заседанията и в телефона Ви.</h3>
          <p>Свързвате Google, Apple или Outlook. Промените идват до час.</p>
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
          <h3>Клиентът проверява сам, вместо да звъни.</h3>
          <div className="lb-viz lb-ph" aria-hidden="true">
            <div>
              <span className="lb-lb">Следващо заседание</span>14 януари, 10:30
              · зала 12
            </div>
            <div>
              <span className="lb-lb">Хонорар за потвърждение</span>
              Представителство, I инст. · 1 800 €
            </div>
            <div>
              <span className="lb-lb">Документи за Вас</span>Протокол 26.11.pdf
            </div>
            <div>
              <span className="lb-lb">Поискани от кантората</span>Нотариален акт
              · качете
            </div>
          </div>
        </div>
        <div className="lb-t lb-white lb-c4">
          <span className="lb-n">
            <span>08 · Хонорари</span>
            <span>потвърдени от клиента</span>
          </span>
          <h3>Клиентът потвърждава хонорара с едно натискане.</h3>
          <div className="lb-viz lb-fee" aria-hidden="true">
            <div>
              <span>Представителство, I инстанция</span>
              <span className="mono">1 800 €</span>
            </div>
            <div>
              <span>Изготвяне на въззивна жалба</span>
              <span className="mono">600 €</span>
            </div>
            <div className="okb">✓ Потвърден · 21.10 · 18:04</div>
          </div>
        </div>
        <div className="lb-t lb-c4">
          <span className="lb-n">
            <span>09 · ЕПЕП</span>
            <span>публична справка</span>
          </span>
          <h3>Делото се зарежда от ЕПЕП.</h3>
          <p>
            Съд, вид, номер и година, и заседанията и актовете идват сами.
            Обновяват се два пъти дневно.
          </p>
          <div className="lb-viz lb-fold" aria-hidden="true">
            <div>
              <span>Заседание · 14 януари, 10:30</span>
              <span>ново</span>
            </div>
            <div>
              <span>Акт · Определение</span>
              <span>вчера</span>
            </div>
            <div>
              <span>Статус: Спряно</span>
              <span>14.12</span>
            </div>
          </div>
        </div>

        <div className="lb-t lb-c8">
          <span className="lb-n">
            <span>10 · Страни</span>
            <span>по ЕИК</span>
          </span>
          <h3>Насрещната страна е под око.</h3>
          <p>
            Въвеждате ЕИК и името се попълва. Ако в Търговския регистър се
            промени нещо, например образувано производство по несъстоятелност,
            получавате известие и то влиза в хронологията на делото.
          </p>
          <div className="lb-viz lb-fold" aria-hidden="true">
            <div>
              <span>„Алфа Строй“ ООД · ЕИК 123456789</span>
              <span>следи се</span>
            </div>
            <div>
              <span>Промяна в регистъра · управител</span>
              <span>известие</span>
            </div>
            <div>
              <span>Свързани дела: частна жалба към определение</span>
              <span>2 дела</span>
            </div>
          </div>
        </div>
        <div className="lb-t lb-white lb-c4">
          <span className="lb-n">
            <span>11 · Изчисли срок</span>
            <span>с почивните дни</span>
          </span>
          <h3>Последният ден, сметнат вместо Вас.</h3>
          <p>
            Лихвата и държавната такса също, а шаблоните попълват документа от
            данните на делото.
          </p>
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
