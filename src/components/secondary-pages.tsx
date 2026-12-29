import Link from "next/link";
import { href, type Lang, type PageKey } from "@/lib/i18n";
import type { Project } from "@/content/projects";
import { ProjectCards, Closing } from "./content-blocks";
import { CurrentDonationScope } from "./donation-channel";
import { MonthlyCancellationNotice } from "./monthly-cancellation-notice";

const contact = "mailto:contacto@fundacionalmaarcoiris.org";
export function ProjectsIndex({
  lang,
  projects,
}: {
  lang: Lang;
  projects: Project[];
}) {
  const es = lang === "es";
  return (
    <>
      <section className="section page-intro">
        <span className="eyebrow">
          {es ? "PROYECTOS EN TERRITORIO" : "COMMUNITY PROJECTS"}
        </span>
        <h1>
          {es
            ? "Cuatro territorios. Un propósito compartido."
            : "Four territories. One shared purpose."}
        </h1>
        <p>
          {es
            ? "Empoderamos a los guardianes ancestrales de la biodiversidad global. Ejecutamos proyectos de doble impacto que conectan la sabiduría indígena con el desarrollo sostenible. Conoce su trabajo y elige la misión que quieres apoyar"
            : "We empower the ancestral guardians of global biodiversity. We carry out projects with a dual impact that connect Indigenous wisdom with sustainable development. Discover their work and choose the mission you want to support."}
        </p>
      </section>
      <section className="section" style={{ paddingTop: 0 }}>
        <ProjectCards lang={lang} projects={projects} />
      </section>
      <Closing lang={lang} />
    </>
  );
}

export { JoinPage, AboutPage } from "./institutional-pages";

export { DonatePage } from "./donate-page";

export function LegalPage({ lang, kind }: { lang: Lang; kind: PageKey }) {
  const es = lang === "es";
  const privacy = kind === "privacy";
  const cookies = kind === "cookies";
  if (kind === "dataPolicy")
    return (
      <>
        <section className="section page-intro">
          <span className="eyebrow">
            Fundación Alma Arcoíris Colombia · NIT 901784588-0
          </span>
          <h1>
            {es
              ? "Política de Tratamiento de Datos Personales"
              : "Personal Data Processing Policy"}
          </h1>
        </section>
        <section className="section legal-copy">
          <p>
            {es
              ? "Responsable: Fundación Alma Arcoíris, carrera 9A No 21-61 Cs1, Chía, Cundinamarca, Colombia."
              : "Data controller: Fundación Alma Arcoíris, carrera 9A No 21-61 Cs1, Chía, Cundinamarca, Colombia."}
          </p>
          <h2>{es ? "Finalidades y derechos" : "Purposes and rights"}</h2>
          <p>
            {es
              ? "Gestión de proyectos y donaciones, comunicación institucional y seguridad en misiones. Puedes conocer, actualizar y rectificar tus datos, solicitar prueba de autorización y ejercer tus derechos ante la Fundación."
              : "Project and donation management, institutional communication and mission safety. You can access, update and correct your data, request proof of authorization and exercise your rights with the Foundation."}
          </p>
          <a
            className="text-link"
            href="mailto:contacto@fundacionalmaarcoiris.org"
          >
            contacto@fundacionalmaarcoiris.org
          </a>
          <p>
            <a
              className="text-link"
              href="/documentos/politica-de-privacidad-institucional.html"
              target="_blank"
              rel="noreferrer"
            >
              {es
                ? "Consultar la política institucional completa"
                : "Read the full institutional policy"}
            </a>
          </p>
        </section>
      </>
    );
  return (
    <>
      <section className="section page-intro">
        <span className="eyebrow">Fundación Alma Arcoíris</span>
        <h1>
          {cookies
            ? es
              ? "Cookies y Aviso Legal"
              : "Cookies and Legal Notice"
            : privacy
              ? es
                ? "Privacidad y datos personales"
                : "Privacy and personal data"
              : es
                ? "Condiciones de esta vista previa"
                : "Preview terms"}
        </h1>
        <p>
          {es
            ? "Información de la versión de revisión del sitio."
            : "Information for the website review version."}
        </p>
      </section>
      <section className="section legal-copy">
        {(privacy || cookies) && (
          <p>
            <a
              className="text-link"
              href={
                privacy
                  ? "/documentos/politica-de-privacidad-institucional.html"
                  : "/documentos/aviso-legal-y-cookies-institucional.html"
              }
              target="_blank"
              rel="noreferrer"
            >
              {es
                ? "Consultar el documento institucional completo"
                : "Read the full institutional document"}
            </a>
          </p>
        )}
        <h2>{es ? "Alcance actual" : "Current scope"}</h2>
        <CurrentDonationScope lang={lang} />
        {kind === "terms" && (
          <>
            <h2>
              {es
                ? "Cancelación de aportes mensuales"
                : "Monthly gift cancellation"}
            </h2>
            <MonthlyCancellationNotice lang={lang} />
          </>
        )}
        <h2>
          {cookies
            ? es
              ? "Tus preferencias"
              : "Your preferences"
            : privacy
              ? es
                ? "Información y contacto"
                : "Information and contact"
              : es
                ? "Contenido en revisión"
                : "Content under review"}
        </h2>
        <p>
          {cookies
            ? es
              ? "Guardamos tu elección en el almacenamiento local de este navegador. Puedes cambiar o retirar tu consentimiento desde el icono de cookies en la esquina inferior izquierda o desde «Preferencias de cookies» en el pie de página."
              : "We save your choice in this browser’s local storage. Change or withdraw your consent using the cookie icon in the bottom left corner or “Cookie preferences” in the footer."
            : privacy
              ? es
                ? "Los enlaces de correo y WhatsApp abren un servicio externo. Si decides comunicarte por esos canales, la información se enviará a través del proveedor elegido. Puedes consultar el tratamiento de tus datos con la fundación."
                : "Email and WhatsApp links open an external service. If you choose to contact us through them, information will be sent through that provider. Contact the foundation about how your data is handled."
              : es
                ? "Los indicadores, documentos institucionales y políticas definitivas requieren validación de la fundación antes de la publicación. Las experiencias se coordinan directamente con el equipo; esta página no realiza reservas."
                : "The foundation must validate indicators, institutional records and final policies before publication. Experiences are coordinated directly with the team; this website does not take bookings."}
        </p>
        {(cookies || privacy) && (
          <>
            <h2>
              {es
                ? "Medición de visitas y acciones"
                : "Measuring visits and actions"}
            </h2>
            <p>
              {es
                ? "Usamos Google Tag Manager en las páginas públicas. Las cookies de analítica y publicidad están desactivadas por defecto. Mientras no las autorices, Google puede recibir señales de medición sin esas cookies. Puedes elegir cada categoría por separado y donar aunque rechaces ambas."
                : "We use Google Tag Manager on public pages. Analytics and advertising cookies are off by default. Until you allow them, Google may receive measurement signals without those cookies. You can choose each category separately and donate even if you reject both."}
            </p>
            <p>
              {es
                ? "Con tu permiso medimos visitas, clics y donaciones confirmadas. Para una donación registramos el importe, la moneda, la frecuencia, el proyecto, la pasarela y una referencia de transacción. Excluimos los datos de tarjetas y los enlaces privados de gestión."
                : "With your permission we measure visits, clicks and confirmed donations. We record the amount, currency, frequency, project, payment provider and transaction reference for each gift. We exclude card details and private management links."}
            </p>
            <p>
              {es
                ? "Al aceptar publicidad, autorizas la personalización de anuncios y las conversiones mejoradas de Google Ads. Para medir qué anuncios contribuyen a una donación, podemos enviar a Google un identificador generado con SHA-256 a partir del correo asociado al pago en Wompi o PayPal. Google puede compararlo con los de sus usuarios. El evento de donación no incluye el correo en texto abierto."
                : "Allowing advertising enables personalised ads and Google Ads enhanced conversions. To measure which ads lead to donations, we may send Google a SHA-256 hash of the email associated with your Wompi or PayPal payment. Google can match it to its users. The donation event does not include your plain-text email."}
            </p>
            <p>
              {es
                ? "Puedes consultar las condiciones de privacidad de Google y administrar tus preferencias en cualquier momento."
                : "You can read Google’s privacy policy and manage your preferences at any time."}{" "}
              <a
                href="https://policies.google.com/privacy"
                target="_blank"
                rel="noreferrer"
              >
                {es
                  ? "Política de privacidad de Google"
                  : "Google privacy policy"}
              </a>
            </p>
          </>
        )}
        <h2>{es ? "Contenido externo" : "External content"}</h2>
        <p>
          {es
            ? "Los videos de YouTube se cargan únicamente cuando eliges reproducirlos. La navegación a redes sociales y documentos externos está sujeta a las condiciones de sus respectivos servicios."
            : "YouTube videos load only when you choose to play them. Visits to social networks and external documents are subject to those services’ terms."}
        </p>
        <h2>{es ? "Responsable y consultas" : "Organisation and enquiries"}</h2>
        <p>
          Fundación Alma Arcoíris · NIT 901784588-0 · Chía, Colombia.
          <br />
          <a href={contact}>contacto@fundacionalmaarcoiris.org</a>
        </p>
        <p>
          {es
            ? "Consulta los documentos institucionales disponibles en los enlaces de esta página. Para consultas sobre tus datos o tu aporte, comunícate con la fundación."
            : "Read the institutional documents available through this page’s links. Contact the foundation with questions about your data or your gift."}
        </p>
      </section>
    </>
  );
}
