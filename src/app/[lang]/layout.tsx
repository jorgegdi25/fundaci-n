import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSiteUrl } from "@/lib/site-url";
import { headers } from "next/headers";
import { routedDonationChannel } from "@/lib/server/donation-channel";
import { DonationChannelProvider } from "@/components/donation-channel";
import { FoundationSchema } from "@/components/foundation-schema";
import { RoutePosition } from "@/components/route-position";
import { SiteMeasurement } from "@/components/site-measurement";
import { measurementHost } from "@/lib/measurement";
import "@fontsource/manrope/400.css";
import "@fontsource/manrope/500.css";
import "@fontsource/manrope/600.css";
import "@fontsource/manrope/700.css";
import "./globals.css";
import "./motion.css";
import "./revision.css";
export const metadata: Metadata = {
  metadataBase: getSiteUrl(),
  title: {
    default: "Fundación Alma Arcoíris",
    template: "%s | Fundación Alma Arcoíris",
  },
  icons: { icon: "/images/icon.webp" },
  robots:
    process.env.SITE_INDEXABLE === "true"
      ? { index: true, follow: true }
      : { index: false, follow: false },
};
export default async function Layout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (lang !== "es" && lang !== "en") notFound();
  const requestHeaders = await headers();
  const host = requestHeaders.get("host") ?? "";
  const mode = routedDonationChannel(host, requestHeaders.get("cookie"));
  const liveReview =
    mode === "paypal-live" &&
    process.env.PAYPAL_LIVE_CHECKOUT_STAGE === "review";
  const measure = measurementHost(host) && !liveReview;
  return (
    <html lang={lang}>
      <head>
        {measure && <SiteMeasurement />}
        <FoundationSchema lang={lang} />
      </head>
      <body>
        <DonationChannelProvider
          mode={mode}
          lang={lang}
          liveReview={process.env.PAYPAL_LIVE_CHECKOUT_STAGE === "review"}
        >
          <RoutePosition />
          {children}
        </DonationChannelProvider>
      </body>
    </html>
  );
}
