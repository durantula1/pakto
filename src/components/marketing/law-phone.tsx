import { InstallGuide } from "@/components/install/install-guide";

/** "Изтеглете Pakto на телефона си." on /advokati: a clip and the steps for iPhone and Android. */
export function LawPhone() {
  return (
    <section id="telefon" className="sec">
      <div className="law-head pad">
        <h2>Изтеглете Pakto на телефона си.</h2>
        <p>
          Знаете какво предстои и когато не сте в кантората. Pakto Ви напомня за
          срокове, заседания и срещи и Ви известява, щом излезе нов акт. За
          iPhone и Android.
        </p>
      </div>
      <div className="pad">
        <InstallGuide voice="formal" legal large />
        <p className="law-phone-note">
          Без App Store и Google Play. Не се обновява ръчно: винаги отваряте
          последната версия. На iPhone известията искат iOS 16.4 или по-нова
          версия. На заключен екран не се вижда име на клиент. За работа е нужен
          интернет.
        </p>
      </div>
    </section>
  );
}
