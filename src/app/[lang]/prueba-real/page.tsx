import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { href } from "@/lib/i18n";
import { DonatePage } from "@/components/donate-page";
import { PayPalReviewEntry } from "@/components/paypal-review-entry";
import { Header, Footer } from "@/components/site-shell";
import { routedDonationChannel } from "@/lib/server/donation-channel";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const { lang } = await params;
  return {
    title:
      lang === "es" ? "Prueba real · PayPal" : "Real donation review · PayPal",
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

export default async function Page({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (lang !== "es" && lang !== "en") notFound();
  const requestHeaders = await headers();
  if (
    routedDonationChannel(
      requestHeaders.get("host"),
      requestHeaders.get("cookie"),
    ) === "live"
  )
    redirect(`${href(lang, "donate")}#donar-formulario`);
  const active =
    process.env.PAYPAL_LIVE_CHECKOUT_STAGE === "review" &&
    routedDonationChannel(
      requestHeaders.get("host"),
      requestHeaders.get("cookie"),
    ) === "paypal-live";
  return (
    <>
      <Header
        lang={lang}
        alternate={`/${lang === "es" ? "en" : "es"}/prueba-real`}
        preserveFragment
      />
      {active ? (
        <DonatePage lang={lang} initialFrequency="once" />
      ) : (
        <PayPalReviewEntry lang={lang} />
      )}
      <Footer lang={lang} />
    </>
  );
}
