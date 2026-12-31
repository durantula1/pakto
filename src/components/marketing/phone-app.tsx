import { InstallGuide } from "@/components/install/install-guide";

/** "Pakto и на телефона ти." on the home page: the firms' clip and steps (the law firms' are in law-phone.tsx). */
export function PhoneApp() {
  return (
    <section id="telefon" className="phone-app pad">
      <div className="top">
        <h2>Pakto и на телефона ти.</h2>
        <p>
          Добавяш го на началния екран и където и да си, виждаш кой чака и какво
          закъснява. За iPhone и Android.
        </p>
      </div>
      <InstallGuide voice="informal" legal={false} large />
      <p className="phone-app-note">
        Без App Store и Google Play. Не се обновява ръчно: винаги отваряш
        последната версия. За работа е нужен интернет.
      </p>
    </section>
  );
}
