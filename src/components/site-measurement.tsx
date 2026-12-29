"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  consentCommand,
  consentStorageKey,
  linkMeasurement,
  measurementBootstrap,
  measurementPath,
  publicMeasurementPage,
  readMeasurementConsent,
  storedMeasurementConsent,
  tagManagerId,
  trackEvent,
} from "@/lib/measurement";

export function SiteMeasurement() {
  const pathname = usePathname();
  // Do not bootstrap Google on private management, review or CMS pages.
  const enabled = publicMeasurementPage(pathname);
  const [initialPath] = useState(pathname);
  const [allowed, setAllowed] = useState(false);
  const lastPage = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    // React doesn't execute inline scripts mounted by a client navigation.
    if (!publicMeasurementPage(initialPath)) {
      window.location.reload();
      return;
    }
    function syncConsent(event?: Event) {
      const consent = readMeasurementConsent();
      const command = consentCommand(consent);
      if (event) window.gtag?.("consent", "update", command);
      setAllowed(consent.analytics || consent.marketing);
      if (!consent.analytics && !consent.marketing) lastPage.current = null;
      (window.dataLayer ??= []).push({
        event: "alma_consent_update",
        analytics_consent: command.analytics_storage,
        marketing_consent: command.ad_storage,
      });
    }
    function storage(event: StorageEvent) {
      if (event.key !== null && event.key !== consentStorageKey) return;
      delete window.almaSessionConsent;
      window.dispatchEvent(
        new CustomEvent("alma-consent-updated", {
          detail: storedMeasurementConsent(),
        }),
      );
    }
    function click(event: MouseEvent) {
      const target =
        event.target instanceof Element
          ? event.target.closest("a[href]")
          : null;
      if (!(target instanceof HTMLAnchorElement)) return;
      const measured = linkMeasurement(
        target.href,
        target.getAttribute("data-measure-event"),
      );
      if (!measured) return;
      trackEvent(measured.event, {
        ...("fields" in measured ? measured.fields : {}),
        placement: target.closest("footer")
          ? "footer"
          : target.closest("header")
            ? "header"
            : "content",
      });
    }
    syncConsent();
    window.addEventListener("alma-consent-updated", syncConsent);
    window.addEventListener("storage", storage);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("alma-consent-updated", syncConsent);
      window.removeEventListener("storage", storage);
      document.removeEventListener("click", click, true);
    };
  }, [enabled, initialPath]);

  useEffect(() => {
    if (!enabled) return;
    const page = measurementPath(pathname);
    window.gtag?.("set", { page_location: window.location.origin + page });
    if (!allowed || lastPage.current === pathname) return;
    const consent = readMeasurementConsent();
    if (!consent.analytics && !consent.marketing) return;
    (window.dataLayer ??= []).push({
      event: "alma_page_view",
      page_path: page,
      page_location: window.location.origin + page,
      language: page.startsWith("/en") ? "en" : "es",
    });
    lastPage.current = pathname;
  }, [enabled, allowed, pathname]);

  if (!enabled || !publicMeasurementPage(initialPath)) return null;
  return (
    <>
      <script
        id="alma-google-consent"
        dangerouslySetInnerHTML={{ __html: measurementBootstrap(initialPath) }}
      />
      {/* An error handler keeps React from hoisting the async loader ahead
          of Consent Mode. A blocked tag must never interrupt checkout. */}
      <script
        id="alma-google-tag-manager"
        async
        src={`https://www.googletagmanager.com/gtm.js?id=${tagManagerId}`}
        referrerPolicy="no-referrer"
        onError={(event) => {
          event.currentTarget.dataset.blocked = "true";
        }}
      />
    </>
  );
}
