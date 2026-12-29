import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { lawFeatureCount } from "@/components/marketing/law-features";

/**
 * "За адвокатски кантори" on the home page: everything a law firm gets, as a bento grid
 * (chosen by Mitko 01.12.2026, mockup legal/src/nachalna-bento.html). Each tile shows the real
 * screen in miniature instead of an icon.
 */
export function LegalBento() {
  return (
    <section id="vazmozhnosti" className="sec lb">
      <div className="law-head pad">
        <h2>Дела, срокове и клиенти в едно приложение.</h2>
        <p>
          Календар с напомняния, дела от ЕПЕП, досие с файлове, хонорари и личен
          линк за клиента.
        </p>
      </div>
      <div className="lb-grid">
        <div className="lb-t lb-white lb-c7 lb-r2">
          <span className="lb-n">
            <span>Календар</span>
            <span>Седмица · Месец</span>
          </span>
          <h3>Седмицата на кантората с един поглед.</h3>
          <p>
            Всяко заседание и всеки срок са към делото си и имат отговорник.
          </p>
          <div className="lb-viz lb-wk" aria-hidden="true">
            <div>
              <span className="lb-d">ПОН</span>
              <span className="lb-e h">
                <b>09:30 Заседание</b>гр.д. 1120 · СГС
              </span>
              <span className="lb-e m">
                <b>14:00 Среща</b>И. Петров
              </span>
            </div>
            <div>
              <span className="lb-d on">ВТ</span>
              <span className="lb-e m">
                <b>09:00 Среща</b>М. Колева
              </span>
              <span className="lb-e s">
                <b>Срок</b>Отговор на иск
              </span>
              <span className="lb-e h">
                <b>14:00 Заседание</b>адм.д. 301
              </span>
            </div>
            <div>
              <span className="lb-d">СР</span>
              <span className="lb-e h">
                <b>10:30 Заседание</b>т.д. 88 · СГС
              </span>
            </div>
            <div className="lb-x">
              <span className="lb-d">ЧЕТ</span>
              <span className="lb-e s">
                <b>Срок</b>Становище по СТЕ
              </span>
              <span className="lb-e h">
                <b>14:30 Заседание</b>гр.д. 1482 · СРС
              </span>
            </div>
            <div className="lb-x">
              <span className="lb-d">ПЕТ</span>
              <span className="lb-e s">
                <b>Срок</b>Въззивна жалба
              </span>
            </div>
          </div>
        </div>
        <div className="lb-t lb-blue-t lb-c5">
          <span className="lb-n">
            <span>Сутрешен имейл</span>
            <span>по желание</span>
          </span>
          <h3>Денят Ви в 7:30.</h3>
          <div className="lb-viz lb-mail" aria-hidden="true">
            <div className="lb-mh">Днес и утре</div>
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
            <span>Напомняния</span>
            <span>имейл и телефон</span>
          </span>
          <h3>Напомняне преди всеки срок и заседание.</h3>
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
            <span>Производства</span>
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
            <span>Хранилище</span>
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
            <span>Свързване</span>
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
            <span>Клиентски портал</span>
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
            <span>Хонорари</span>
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
            <span>ЕПЕП</span>
            <span>публична справка</span>
          </span>
          <h3>Делата Ви се зареждат от ЕПЕП.</h3>
          <p>
            Поставяте списъка с номерата и заседанията и актовете идват сами.
            Проверяваме няколко пъти на работен ден.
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
              <span>Текстът на акта</span>
              <span>PDF</span>
            </div>
          </div>
        </div>

        <div className="lb-t lb-c8">
          <span className="lb-n">
            <span>Нов акт</span>
            <span>с почивните дни</span>
          </span>
          <h3>Излезе акт. Последният ден е сметнат.</h3>
          <p>
            Pakto Ви пита кога е връчен, смята срока за обжалване и го слага в
            календара с напомняния.
          </p>
          <div className="lb-viz lb-dl" aria-hidden="true">
            <div>
              <span>Решение № 412 · връчено</span>
              <span>18.12.2026</span>
            </div>
            <div>
              <span>Въззивна жалба</span>
              <span>2 седмици</span>
            </div>
            <div className="res">
              <span>Изтича</span>
              <span>04.01.2027</span>
            </div>
          </div>
          <p className="lb-try">
            Пробвайте без регистрация:{" "}
            <Link href="/advokati/kalkulator-srok">срок</Link> и{" "}
            <Link href="/advokati/kalkulator-lihva">законна лихва</Link>
          </p>
        </div>
        <div className="lb-t lb-white lb-c4">
          <span className="lb-n">
            <span>Страни</span>
            <span>по ЕИК</span>
          </span>
          <h3>Насрещната страна е под око.</h3>
          <p>
            Въвеждате ЕИК и името се попълва. Промени ли се нещо в Търговския
            регистър, получавате известие.
          </p>
          <div className="lb-viz lb-fold" aria-hidden="true">
            <div>
              <span>„Алфа Строй“ ООД</span>
              <span>следи се</span>
            </div>
            <div>
              <span>Нов управител</span>
              <span>известие</span>
            </div>
          </div>
        </div>
      </div>
      <p className="lb-all pad">
        <Link href="/advokati/funkcii" className="btn">
          Вижте всички {lawFeatureCount} функции{" "}
          <ArrowRight className="size-4" />
        </Link>
      </p>
    </section>
  );
}

/** The small "Адвокат ли си?" band on the home page; everything else for law firms is on /advokati. */
export function LegalTeaser() {
  return (
    <section id="advokati" className="pad lt">
      <div className="lt-box">
        <div>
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
