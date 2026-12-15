import { donationEmail } from "./donations.ts";
import { liveFeatureEnabled } from "./live-stages.ts";

// Transactional copy based on the November client brief. No automatic tax
// certificate, tax benefit or completed SARLAFT registration is promised.
export const wompiTransactionStatuses = [
  "PENDING",
  "APPROVED",
  "DECLINED",
  "ERROR",
  "VOIDED",
] as const;
export type WompiTransactionStatus = (typeof wompiTransactionStatuses)[number];
type NoticeStatus = WompiTransactionStatus | "ABANDONED" | "CANCELLED";
type Audience = "donor" | "foundation";
export type DonationMessageContext = { managementUrl?: string };

export type DonationNotice = {
  provider: "wompi" | "paypal";
  reference: string;
  amountMinor: number;
  currency: "COP" | "USD" | "EUR";
  frequency: "once" | "monthly";
  cause: "general" | "el-cairo" | "sierra-nevada" | "amazonas" | "mhuysqa";
  lang: "es" | "en";
  environment: "sandbox" | "production";
  email: string | null;
  occurredAt: string;
  status?: NoticeStatus;
};

export function donationNoticeKey(gift: DonationNotice) {
  const reference = `${gift.provider}/${gift.environment === "production" ? "production/" : ""}${gift.reference}`;
  return !gift.status || gift.status === "APPROVED"
    ? reference
    : `${reference}/${gift.status.toLowerCase()}`;
}

function intendedAudience(status: NoticeStatus, audience: Audience) {
  if (status === "APPROVED" || status === "CANCELLED") return true;
  return audience === (status === "ABANDONED" ? "foundation" : "donor");
}

export function validNotice(input: unknown): DonationNotice | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const v = input as Record<string, unknown>;
  if (
    !["wompi", "paypal"].includes(String(v.provider)) ||
    typeof v.reference !== "string" ||
    !/^[A-Za-z0-9_-]{1,120}$/.test(v.reference) ||
    !Number.isSafeInteger(v.amountMinor) ||
    Number(v.amountMinor) <= 0 ||
    Number(v.amountMinor) > 10000000000 ||
    !["COP", "USD", "EUR"].includes(String(v.currency)) ||
    (v.provider === "wompi") !== (v.currency === "COP") ||
    !["once", "monthly"].includes(String(v.frequency)) ||
    !["general", "el-cairo", "sierra-nevada", "amazonas", "mhuysqa"].includes(
      String(v.cause),
    ) ||
    !["es", "en"].includes(String(v.lang)) ||
    !["sandbox", "production"].includes(String(v.environment)) ||
    (v.provider === "wompi" &&
      v.environment === "production" &&
      !/^WL-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}(?:-[0-9]+)?$/.test(
        v.reference,
      )) ||
    typeof v.occurredAt !== "string" ||
    !Number.isFinite(Date.parse(v.occurredAt)) ||
    (v.email !== null && donationEmail(v.email) !== v.email) ||
    (v.status !== undefined &&
      (v.provider === "paypal"
        ? v.status !== "CANCELLED" ||
          v.frequency !== "monthly" ||
          !/^I-[A-Z0-9]{8,24}$/.test(v.reference)
        : v.status === "CANCELLED"
          ? v.frequency !== "monthly" ||
            !/^WL-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(
              v.reference,
            )
          : ![...wompiTransactionStatuses, "ABANDONED"].includes(
              v.status as WompiTransactionStatus | "ABANDONED",
            ))) ||
    (v.status === "ABANDONED" && (v.frequency !== "monthly" || !v.email))
  )
    return null;
  // Whitelist fields; never retain raw provider responses, tokens or card data.
  return {
    provider: v.provider,
    reference: v.reference,
    amountMinor: v.amountMinor,
    currency: v.currency,
    frequency: v.frequency,
    cause: v.cause,
    lang: v.lang,
    environment: v.environment,
    email: v.email,
    occurredAt: new Date(v.occurredAt).toISOString(),
    ...(v.status !== undefined ? { status: v.status } : {}),
  } as DonationNotice;
}
const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
export function donationMessage(
  input: DonationNotice,
  audience: Audience,
  context: DonationMessageContext = {},
) {
  const gift = validNotice(input);
  if (!gift) throw new Error("invalid_donation_notice");
  const es = gift.lang === "es";
  const test = gift.environment === "sandbox";
  const status = gift.status ?? "APPROVED";
  const cancelled = status === "CANCELLED";
  const providerName = gift.provider === "wompi" ? "Wompi" : "PayPal";
  const names = {
    general: es ? "Fondo General" : "General Fund",
    "el-cairo": "El Cairo",
    "sierra-nevada": "Sierra Nevada",
    amazonas: es ? "Amazonas" : "Amazon",
    mhuysqa: "Pueblo Mhuysqa",
  };
  const amount = new Intl.NumberFormat(es ? "es-CO" : "en-US", {
    style: "currency",
    currency: gift.currency,
  }).format(gift.amountMinor / 100);
  const sandboxApprovedTitle =
    audience === "foundation"
      ? es
        ? "Aporte de prueba confirmado"
        : "Test gift confirmed"
      : es
        ? "¡Gracias de corazón! Tu aporte de prueba fue aprobado."
        : "Thank you from the heart! Your test gift was approved.";
  const statusCopy = {
    PENDING: es
      ? [
          "Tu aporte de prueba está en validación.",
          "Wompi sigue procesando tu aporte. Consulta el estado antes de intentar otro pago.",
        ]
      : [
          "Your test gift is being verified.",
          "Wompi is still processing your gift. Check its status before making another payment.",
        ],
    DECLINED: es
      ? [
          "Tu aporte de prueba fue rechazado.",
          "Wompi rechazó el aporte. Si necesitas ayuda para volver a intentarlo, escríbenos.",
        ]
      : [
          "Your test gift was declined.",
          "Wompi declined the gift. Contact us if you need help trying again.",
        ],
    ERROR: es
      ? [
          "Tu aporte de prueba no se completó.",
          "Wompi informó un error al procesar el aporte. Si necesitas ayuda, escríbenos.",
        ]
      : [
          "Your test gift could not be completed.",
          "Wompi reported a processing error. Contact us if you need help.",
        ],
    VOIDED: es
      ? [
          "Tu aporte de prueba fue anulado.",
          "Wompi confirmó la anulación del aporte. Si tienes preguntas, escríbenos.",
        ]
      : [
          "Your test gift was voided.",
          "Wompi confirmed that the gift was voided. Contact us if you have questions.",
        ],
    ABANDONED: es
      ? [
          "Un aporte mensual de prueba quedó sin completar.",
          "Venció el plazo para autorizar este aporte. El intento quedó registrado sin iniciar un cobro.",
        ]
      : [
          "A test monthly gift was left incomplete.",
          "The time to authorize this gift expired. The attempt was recorded without starting a charge.",
        ],
    CANCELLED: es
      ? [
          audience === "foundation"
            ? `Aporte mensual de ${providerName} cancelado.`
            : `Tu aporte mensual de ${providerName} está cancelado.`,
          gift.provider === "wompi"
            ? "La fundación registró la cancelación. No se programarán nuevos aportes mensuales. Un pago que ya esté en proceso puede completarse."
            : "PayPal confirmó la cancelación de futuros aportes. Un pago que ya esté en proceso puede completarse.",
        ]
      : [
          audience === "foundation"
            ? `Monthly ${providerName} gift cancelled.`
            : `Your monthly ${providerName} gift is cancelled.`,
          gift.provider === "wompi"
            ? "The foundation recorded the cancellation. No new monthly gifts will be scheduled. A payment already processing may still complete."
            : "PayPal confirmed cancellation of future gifts. A payment already processing may still complete.",
        ],
  };
  const approvedTitle = test
    ? sandboxApprovedTitle
    : audience === "foundation"
      ? es
        ? "Aporte confirmado"
        : "Gift confirmed"
      : es
        ? "¡Gracias de corazón! Tu aporte fue aprobado."
        : "Thank you from the heart! Your gift was approved.";
  if (!test && gift.provider === "wompi")
    for (const key of [
      "PENDING",
      "DECLINED",
      "ERROR",
      "VOIDED",
      "ABANDONED",
    ] as const)
      statusCopy[key] = statusCopy[key].map((v) =>
        v.replaceAll(" de prueba", "").replaceAll("test ", ""),
      );
  const title = status === "APPROVED" ? approvedTitle : statusCopy[status][0];
  const warning = !test
    ? cancelled
      ? es
        ? "Confirmación de cancelación de la suscripción mensual."
        : "Monthly subscription cancellation confirmation."
      : status !== "APPROVED"
        ? es
          ? "Este mensaje informa el estado de tu intento de aporte; no confirma un pago aprobado."
          : "This message reports your gift attempt status; it does not confirm an approved payment."
        : es
          ? "Este mensaje confirma un pago. No es un certificado tributario ni acredita que el registro SARLAFT esté completado."
          : "This message confirms a payment. It is not a tax certificate and does not confirm completion of SARLAFT registration."
    : es
      ? "PRUEBA SANDBOX: no se ha movido dinero real. Este mensaje no es un certificado tributario."
      : "SANDBOX TEST: no real money has moved. This message is not a tax certificate.";
  const fields = [
    [es ? "Proyecto" : "Project", names[gift.cause]],
    [es ? "Aporte" : "Gift", `${amount} ${gift.currency}`],
    [
      es ? "Frecuencia" : "Frequency",
      gift.frequency === "monthly"
        ? es
          ? "Mensual"
          : "Monthly"
        : es
          ? "Único"
          : "One-time",
    ],
    [
      es ? "Medio de pago" : "Payment provider",
      gift.provider === "wompi" ? "Wompi" : "PayPal",
    ],
    [
      cancelled
        ? es
          ? "Suscripción"
          : "Subscription"
        : es
          ? "Referencia"
          : "Reference",
      gift.reference,
    ],
    ...(cancelled
      ? [
          [
            es ? "Cancelación confirmada" : "Cancellation confirmed",
            new Intl.DateTimeFormat(es ? "es-CO" : "en-US", {
              dateStyle: "long",
              timeStyle: "short",
              timeZone: "America/Bogota",
            }).format(new Date(gift.occurredAt)),
          ],
        ]
      : []),
  ];
  const explanation = cancelled
    ? statusCopy.CANCELLED[1]
    : status !== "APPROVED"
      ? statusCopy[status][1]
      : !test
        ? audience === "foundation"
          ? es
            ? `${providerName} confirmó este aporte. El pago y el registro SARLAFT se verifican por separado.`
            : `${providerName} confirmed this gift. Payment and SARLAFT registration are verified separately.`
          : es
            ? "Para registrar tu aporte, completa el formulario de participantes y declaración de origen de fondos (SARLAFT) de la fundación. Si solicitaste certificado, este registro permite tramitarlo."
            : "To register your gift, complete the foundation’s participant registration and declaration of source of funds form (SARLAFT). If you requested a certificate, this registration is needed to process it. The current form is in Spanish."
        : audience === "foundation"
          ? es
            ? "La pasarela confirmó este aporte de prueba. El pago y el registro SARLAFT se verifican por separado; este mensaje no acredita que el formulario esté completado."
            : "The payment provider confirmed this test gift. Payment and SARLAFT registration are verified separately; this message does not confirm that the form has been completed."
          : es
            ? "Para registrar una donación real y tramitar un certificado, si lo solicitaste, la fundación requiere completar el formulario de participantes y declaración de origen de fondos (SARLAFT). En esta prueba puedes revisar el formulario, sin enviar datos ficticios ni información personal al registro real."
            : "To register a real gift and process a certificate, if requested, the foundation requires the participant registration and declaration of source of funds form (SARLAFT). For this test, review the form without submitting fictitious or personal information to the real register. The current form is in Spanish.";
  const approvedLinks = [
    [
      test
        ? es
          ? "Revisar formulario SARLAFT"
          : "Review the SARLAFT form"
        : es
          ? "Completar registro SARLAFT"
          : "Complete SARLAFT registration",
      "https://forms.gle/7DTsXPsm93ZMJby17",
    ],
    [
      es ? "Unirme a la comunidad" : "Join the community",
      "https://chat.whatsapp.com/Kd38mXQ7kYgB1jdDkr6QBt",
    ],
  ];
  let managementUrl: string | undefined;
  if (
    audience === "donor" &&
    gift.frequency === "monthly" &&
    status === "APPROVED" &&
    context.managementUrl
  ) {
    const url = new URL(context.managementUrl);
    const host =
      gift.environment === "production"
        ? "https://fundacionalmaarcoiris.org"
        : "https://fundacion-alma-arcoiris.vercel.app";
    if (
      url.origin !== host ||
      url.username ||
      url.password ||
      url.pathname !==
        `/${gift.lang}/${gift.provider === "paypal" ? "paypal" : "donation"}/manage` ||
      url.search ||
      !new RegExp(
        `^#[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\\.${gift.provider === "paypal" ? "m1" : "w1"}-[a-f0-9]{64}$`,
      ).test(url.hash)
    )
      throw new Error("invalid_donation_management_link");
    managementUrl = url.href;
  }
  const links = [
    ...(managementUrl
      ? [
          [
            es
              ? "Gestionar o cancelar mi aporte mensual"
              : "Manage or cancel my monthly gift",
            managementUrl,
          ],
        ]
      : []),
    ...(status === "APPROVED" ? approvedLinks : []),
    [
      es ? "Contactar por WhatsApp" : "Contact us on WhatsApp",
      "https://wa.me/573044989707",
    ],
  ];
  const contact = es
    ? "Soporte: contacto@fundacionalmaarcoiris.org · Certificados: certificados@fundacionalmaarcoiris.org"
    : "Support: contacto@fundacionalmaarcoiris.org · Certificates: certificados@fundacionalmaarcoiris.org";
  const subject = `${test ? `[Sandbox · ${audience}] ` : ""}${title}`;
  const text = [
    title,
    warning,
    ...fields.map(([label, value]) => `${label}: ${value}`),
    explanation,
    ...(managementUrl
      ? [
          es
            ? "Guarda este enlace personal. Permite consultar y cancelar los próximos aportes desde otro dispositivo. Abrirlo no cancela la mensualidad: debes pulsar «Cancelar mi aporte mensual» y confirmar. No compartas este enlace."
            : "Save this personal link. It lets you view and cancel future gifts from another device. Opening it does not cancel the subscription: select ‘Cancel my monthly gift’ and confirm. Do not share this link.",
        ]
      : []),
    ...links.map(([label, url]) => `${label}: ${url}`),
    contact,
  ].join("\n\n");
  const brandHeader = `<a href="https://fundacionalmaarcoiris.org/${gift.lang}" style="display:inline-block;text-decoration:none"><img src="https://fundacionalmaarcoiris.org/images/logo-email.png" alt="Fundación Alma Arcoíris" width="128" height="143" style="display:block;width:128px;max-width:100%;height:auto;border:0;margin:0 0 16px"></a>`;
  const managementHelp = managementUrl
    ? es
      ? "Guarda este enlace personal para consultar y cancelar futuros aportes. Abrirlo no cancela la mensualidad: pulsa «Cancelar mi aporte mensual» y confirma. No compartas este enlace."
      : "Save this personal link to view and cancel future gifts. Opening it does not cancel the subscription: select ‘Cancel my monthly gift’ and confirm. Do not share this link."
    : "";
  const html = `<!doctype html><html lang="${gift.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#f5f5f0;color:#272d29;font-family:Arial,sans-serif;font-size:18px;line-height:1.6"><table role="presentation" style="width:100%;max-width:640px;margin:24px auto;background:#fff;border-radius:18px"><tr><td style="padding:32px">${brandHeader}<p style="color:#534a8f;font-weight:bold">Fundación Alma Arcoíris</p><h1 style="font-size:28px;line-height:1.3">${escape(title)}</h1><p style="padding:16px;background:#fff3cf;border-radius:8px">${escape(warning)}</p><table style="width:100%;font-size:18px">${fields.map(([label, value]) => `<tr><th scope="row" style="text-align:left;padding:8px 12px 8px 0">${escape(label)}</th><td style="padding:8px 0;overflow-wrap:anywhere">${escape(value)}</td></tr>`).join("")}</table><p>${escape(explanation)}</p>${managementHelp ? `<p>${escape(managementHelp)}</p>` : ""}${links.map(([label, url]) => `<p><a href="${escape(url)}" style="color:#534a8f;font-weight:bold">${escape(label)} ↗</a></p>`).join("")}<p style="font-size:16px">${escape(contact)}</p></td></tr></table></body></html>`;
  return { subject, text, html };
}

export function donationEmailSettings(
  env: Record<string, string | undefined>,
  environment: "sandbox" | "production" = "sandbox",
) {
  // Separate opt-in from payment credentials. A configured API key alone never
  // enables mail. This implementation only permits a sandbox test recipient.
  const email = (v: string | undefined): v is string =>
    typeof v === "string" && donationEmail(v) === v;
  if (environment === "production") {
    const stage = env.PAYPAL_LIVE_EMAILS_ENABLED;
    const testRecipient =
      stage === "review" ? env.PAYPAL_LIVE_TEST_RECIPIENT : null;
    const start = Date.parse(env.PAYPAL_LIVE_EMAIL_START_AT ?? "");
    if (
      env.VERCEL_ENV !== "production" ||
      !["review", "public"].includes(stage ?? "") ||
      !env.PAYPAL_LIVE_RESEND_API_KEY ||
      !email(env.PAYPAL_LIVE_EMAIL_FROM) ||
      !Number.isFinite(start) ||
      (stage === "review" &&
        testRecipient !== "webmaster@fundacionalmaarcoiris.org")
    )
      return null;
    return {
      key: env.PAYPAL_LIVE_RESEND_API_KEY,
      from: env.PAYPAL_LIVE_EMAIL_FROM,
      testRecipient: testRecipient ?? null,
      start,
    };
  }
  if (
    env.DONATION_EMAILS_ENABLED !== "sandbox" ||
    !env.RESEND_API_KEY ||
    !email(env.DONATION_EMAIL_FROM) ||
    !email(env.DONATION_TEST_RECIPIENT)
  )
    return null;
  const start = Date.parse(env.DONATION_EMAIL_START_AT ?? "");
  if (!Number.isFinite(start)) return null;
  return {
    key: env.RESEND_API_KEY,
    from: env.DONATION_EMAIL_FROM,
    testRecipient: env.DONATION_TEST_RECIPIENT,
    start,
  };
}

export async function deliverDonationEmail(
  gift: DonationNotice,
  audience: Audience,
  env: Record<string, string | undefined>,
  fetcher: typeof fetch = fetch,
  context: DonationMessageContext = {},
) {
  const valid = validNotice(gift),
    c = valid ? donationEmailSettings(env, valid.environment) : null;
  if (
    !c ||
    !valid ||
    Date.parse(valid.occurredAt) < c.start ||
    (valid.environment === "production" &&
      valid.provider === "wompi" &&
      !liveFeatureEnabled(env.WOMPI_LIVE_EMAILS_ENABLED))
  )
    return { status: "disabled" as const };
  if (
    !intendedAudience(valid.status ?? "APPROVED", audience) ||
    (audience === "donor" && !valid.email)
  )
    return { status: "skipped" as const };
  if (
    audience === "donor" &&
    (valid.provider === "paypal" || valid.environment === "production") &&
    valid.frequency === "monthly" &&
    (valid.status ?? "APPROVED") === "APPROVED" &&
    !context.managementUrl
  )
    throw new Error("donation_management_link_required");
  const response = await fetcher("https://api.resend.com/emails", {
    method: "POST",
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
    headers: {
      Authorization: `Bearer ${c.key}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `alma/${donationNoticeKey(valid)}/${audience}/v1`,
    },
    body: JSON.stringify({
      from: `Fundación Alma Arcoíris <${c.from}>`,
      to: [
        c.testRecipient ??
          (audience === "foundation"
            ? "misiones@fundacionalmaarcoiris.org"
            : valid.email!),
      ],
      reply_to: "contacto@fundacionalmaarcoiris.org",
      ...donationMessage(valid, audience, context),
    }),
  });
  const data = await response.json().catch(() => null);
  if (
    !response.ok ||
    typeof data?.id !== "string" ||
    !/^[A-Za-z0-9_-]{1,100}$/.test(data.id)
  )
    throw new Error("donation_email_delivery_failed");
  return { status: "sent" as const, id: data.id };
}
