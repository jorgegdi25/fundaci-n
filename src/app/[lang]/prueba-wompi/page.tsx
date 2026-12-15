import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { WompiReviewForm } from "@/components/wompi-review-form";
import { PayPalReviewEntry } from "@/components/paypal-review-entry";
import { Header, Footer } from "@/components/site-shell";
import {
  wompiLiveHost,
  wompiReviewAccess,
  wompiLiveConfig,
} from "@/lib/wompi-live";
export const metadata: Metadata = {
  title: "Prueba real · Wompi",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export default async function Page({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (lang !== "es" && lang !== "en") notFound();
  const h = await headers();
  const active =
    wompiLiveHost(h.get("host"), process.env) &&
    wompiReviewAccess(h.get("cookie"), process.env) &&
    Boolean(wompiLiveConfig(process.env));
  return (
    <>
      <Header
        lang={lang}
        alternate={`/${lang === "es" ? "en" : "es"}/prueba-wompi`}
        preserveFragment
      />
      {active ? (
        <main id="contenido" className="payment-result-page section-pad">
          <WompiReviewForm lang={lang} />
        </main>
      ) : (
        <PayPalReviewEntry lang={lang} provider="wompi" />
      )}
      <Footer lang={lang} />
    </>
  );
}
