import { InstallGuide } from "@/components/install/install-guide";

/** "Изтеглете Pakto на телефона си." on /advokati: a clip and the steps for iPhone and Android. */
export function LawPhone() {
  return (
    <section id="telefon" className="sec">
      <div className="law-head pad">
        <h2>Изтеглете Pakto на телефона си.</h2>
        <p>
          На iPhone и Android. Отваря се от икона на началния екран, а срокът,
          новият акт и промяната в заседание идват като известие.
        </p>
      </div>
      <div className="pad">
        <InstallGuide voice="formal" legal large />
        <p className="law-phone-note">
          Инсталира се от браузъра, без App Store и Google Play. На iPhone
          известията искат iOS 16.4 или по-нова версия. На заключен екран не се
          вижда име на клиент. За работа е нужен интернет.
        </p>
      </div>
    </section>
  );
}
