import Link from "next/link";
import { ArrowRight } from "lucide-react";

/** The small "Адвокат ли си?" band on the home page; everything else for law firms is on /advokati. */
export function LegalTeaser() {
  return (
    <section id="advokati" className="pad lt">
      <div className="lt-box">
        <div>
          <h2>Адвокат ли си? Pakto води и дела.</h2>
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
