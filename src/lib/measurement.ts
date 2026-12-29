import { routeNames } from "./i18n.ts";

export const tagManagerId = "GTM-KBQZZQ26";
// The previous notice did not cover enhanced conversions. Never upgrade a
// previous advertising choice to consent to share donor data.
export const consentStorageKey = "alma-consent-v2";
export type MeasurementConsent = { analytics: boolean; marketing: boolean };
export type MeasurementEvent =
  | "donation_started"
  | "donation_completed"
  | "whatsapp_click"
  | "volunteer_application"
  | "volunteer_information"
  | "phone_click"
  | "email_click"
  | "newsletter_signup";

type EventFields = {
  payment_provider?: "wompi" | "paypal";
  donation_frequency?: "once" | "monthly";
  project?: string;
  value?: number;
  currency?: "COP" | "USD" | "EUR";
  transaction_id?: string;
  emailHash?: string;
  link_context?: "direct" | "community";
  placement?: "header" | "footer" | "content";
  signup_source?: "footer" | "donate";
};

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    almaSessionConsent?: MeasurementConsent;
  }
}

export function measurementHost(host: string) {
  return [
    "fundacionalmaarcoiris.org",
    "www.fundacionalmaarcoiris.org",
  ].includes(host);
}

export function parseMeasurementConsent(
  value: unknown,
): MeasurementConsent | null {
  if (!value || typeof value !== "object") return null;
  const consent = value as Record<string, unknown>;
  return typeof consent.analytics === "boolean" &&
    typeof consent.marketing === "boolean"
    ? { analytics: consent.analytics, marketing: consent.marketing }
    : null;
}

// The banner distinguishes a saved rejection from an unanswered request.
export function storedMeasurementConsent(): MeasurementConsent | null {
  if (typeof window !== "undefined" && window.almaSessionConsent)
    return window.almaSessionConsent;
  try {
    const current = localStorage.getItem(consentStorageKey);
    if (current !== null) return parseMeasurementConsent(JSON.parse(current));
    const previous = parseMeasurementConsent(
      JSON.parse(localStorage.getItem("alma-consent-v1") ?? "null"),
    );
    return previous?.marketing === false ? previous : null;
  } catch {
    return null;
  }
}

export function saveMeasurementConsent(choice: MeasurementConsent) {
  try {
    localStorage.setItem(consentStorageKey, JSON.stringify(choice));
    delete window.almaSessionConsent;
  } catch {
    window.almaSessionConsent = choice;
  }
  window.dispatchEvent(
    new CustomEvent("alma-consent-updated", { detail: choice }),
  );
}

export function readMeasurementConsent(): MeasurementConsent {
  return storedMeasurementConsent() ?? { analytics: false, marketing: false };
}

export function measurementPath(pathname: string) {
  const segments = pathname.split("/").filter(Boolean);
  const lang = segments[0] === "en" ? "en" : "es";
  if (segments[0] !== lang) return "/" + lang;
  const page = segments.slice(1).join("/");
  const namedPage = Object.values(routeNames).some(
    (route) => route[lang] === page,
  );
  const projectPage =
    segments[1] === routeNames.projects[lang] &&
    ["el-cairo", "sierra-nevada", "amazonas", "mhuysqa"].includes(
      segments[2],
    ) &&
    segments.length === 3;
  return namedPage ||
    projectPage ||
    page === "gracias-donacion" ||
    page === "registro-aporte"
    ? "/" + segments.join("/")
    : "/" + lang;
}

export function publicMeasurementPage(pathname: string) {
  const path = pathname.replace(/\/$/, "");
  return (
    measurementPath(path) === path ||
    /^\/(es|en)\/(paypal|donation)\/result$/.test(path)
  );
}

export function consentCommand(consent: MeasurementConsent) {
  return {
    analytics_storage: consent.analytics ? "granted" : "denied",
    ad_storage: consent.marketing ? "granted" : "denied",
    ad_user_data: consent.marketing ? "granted" : "denied",
    ad_personalization: consent.marketing ? "granted" : "denied",
  };
}

// Runs synchronously in the server-rendered head before the async GTM loader.
// Only allowlisted paths and constants can appear in this inline script.
export function measurementBootstrap(pathname: string) {
  const page = JSON.stringify(measurementPath(pathname));
  const denied = consentCommand({ analytics: false, marketing: false });
  return `window.dataLayer=window.dataLayer||[];
function gtag(){window.dataLayer.push(arguments);}
gtag('consent','default',${JSON.stringify(denied)});
gtag('set','ads_data_redaction',true);
gtag('set','user_data',{});
gtag('set',{page_location:location.origin+${page},page_referrer:'',send_page_view:false});
(function(){
  try {
    var saved=JSON.parse(localStorage.getItem('${consentStorageKey}'));
    if(saved===null){
      saved=JSON.parse(localStorage.getItem('alma-consent-v1'));
      if(!saved||saved.marketing!==false)return;
    }
    if(!saved||typeof saved.analytics!=='boolean'||typeof saved.marketing!=='boolean')return;
    var ads=saved.marketing?'granted':'denied';
    gtag('consent','update',{analytics_storage:saved.analytics?'granted':'denied',ad_storage:ads,ad_user_data:ads,ad_personalization:ads});
  } catch {}
})();
gtag('js',new Date());
window.dataLayer.push({'gtm.start':Date.now(),event:'gtm.js'});`;
}

export function requestEnhancedConversion() {
  return (
    typeof window !== "undefined" &&
    measurementHost(window.location.hostname) &&
    publicMeasurementPage(window.location.pathname) &&
    readMeasurementConsent().marketing
  );
}

export function trackEvent(event: MeasurementEvent, fields: EventFields = {}) {
  if (
    typeof window === "undefined" ||
    !measurementHost(window.location.hostname) ||
    !publicMeasurementPage(window.location.pathname)
  )
    return false;
  const consent = readMeasurementConsent();
  if (!consent.analytics && !consent.marketing) return false;
  const page = measurementPath(window.location.pathname);
  // Scope the pre-hashed email to the conversion only, never to all Google tags.
  const enhanced =
    event === "donation_completed" &&
    consent.marketing &&
    typeof fields.emailHash === "string" &&
    /^[0-9a-f]{64}$/.test(fields.emailHash);
  try {
    (window.dataLayer ??= []).push({
      event,
      analytics_consent: consent.analytics ? "granted" : "denied",
      marketing_consent: consent.marketing ? "granted" : "denied",
      ...(enhanced
        ? { donation_user_data: { sha256_email_address: fields.emailHash } }
        : {}),
      page_path: page,
      page_location: window.location.origin + page,
      language: page.startsWith("/en") ? "en" : "es",
      payment_provider: fields.payment_provider,
      donation_frequency: fields.donation_frequency,
      project: fields.project,
      value: fields.value,
      currency: fields.currency,
      transaction_id: fields.transaction_id,
      link_context: fields.link_context,
      placement: fields.placement,
      signup_source: fields.signup_source,
    });
    if (enhanced) window.dataLayer.push({ donation_user_data: null });
    return true;
  } catch {
    // Measurement must not interrupt registration or payment result rendering.
    return false;
  }
}

export function linkMeasurement(href: string, action: string | null) {
  if (action === "volunteer_application" || action === "volunteer_information")
    return { event: action } as const;
  let url: URL;
  try {
    url = new URL(href, "https://fundacionalmaarcoiris.org");
  } catch {
    return null;
  }
  if (url.protocol === "tel:") return { event: "phone_click" } as const;
  if (url.protocol === "mailto:") return { event: "email_click" } as const;
  if (
    url.origin === "https://checkout.wompi.co" &&
    url.pathname === "/l/bfXo9h"
  )
    return {
      event: "donation_started",
      fields: { payment_provider: "wompi", donation_frequency: "once" },
    } as const;
  if (["wa.me", "api.whatsapp.com", "chat.whatsapp.com"].includes(url.hostname))
    return {
      event: "whatsapp_click",
      fields: {
        link_context:
          url.hostname === "chat.whatsapp.com" ? "community" : "direct",
      },
    } as const;
  return null;
}

const measuredGifts = new Set<string>();

export function trackCompletedDonation(gift: {
  id: string;
  amount: number;
  currency: string;
  frequency: string;
  cause: string;
  environment: string;
  provider: "wompi" | "paypal";
  status: string;
  cancelled?: boolean;
  emailHash?: string;
}) {
  if (
    gift.environment !== "production" ||
    gift.cancelled ||
    gift.status !== (gift.provider === "wompi" ? "APPROVED" : "COMPLETED") ||
    typeof window === "undefined" ||
    !["COP", "USD", "EUR"].includes(gift.currency) ||
    !Number.isFinite(gift.amount) ||
    gift.amount <= 0 ||
    !["general", "el-cairo", "sierra-nevada", "amazonas", "mhuysqa"].includes(
      gift.cause,
    ) ||
    !/^[a-zA-Z0-9_-]{1,120}$/.test(gift.id)
  )
    return;
  const key = `alma-measured-gift-${gift.provider}-${gift.id}`;
  if (measuredGifts.has(key)) return;
  try {
    if (sessionStorage.getItem(key)) return;
  } catch {}
  if (
    trackEvent("donation_completed", {
      transaction_id: `${gift.provider}-${gift.id}`,
      emailHash: gift.emailHash,
      payment_provider: gift.provider,
      donation_frequency: gift.frequency === "monthly" ? "monthly" : "once",
      project: gift.cause,
      value: gift.amount,
      currency: gift.currency as "COP" | "USD" | "EUR",
    })
  ) {
    measuredGifts.add(key);
    try {
      sessionStorage.setItem(key, "1");
    } catch {}
  }
}
