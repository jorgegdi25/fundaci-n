"use client";

import { useState } from "react";
import type { Lang } from "@/lib/i18n";

export function PayPalReviewEntry({
  lang,
  provider = "paypal",
}: {
  lang: Lang;
  provider?: "paypal" | "wompi";
}) {
  const es = lang === "es";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function open() {
    const access = new URLSearchParams(window.location.hash.slice(1)).get(
      "access",
    );
    if (!access || !/^[a-f0-9]{64}$/.test(access)) {
      setError(
        es
          ? "Abre el enlace completo de acceso temporal que te compartimos."
          : "Open the complete temporary access link we shared with you.",
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        provider === "wompi"
          ? "/api/wompi/live/review"
          : "/api/paypal/live/review",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ access }),
        },
      );
      if (!response.ok) throw new Error("review_unavailable");
      window.location.replace(window.location.pathname);
    } catch {
      setError(
        es
          ? "No pudimos abrir la prueba. El enlace puede haber vencido o la conexión no está disponible. Solicita que lo revisemos antes de pagar."
          : "We could not open the review. The link may have expired or the connection may be unavailable. Ask us to check it before paying.",
      );
      setBusy(false);
    }
  }
  return (
    <main id="contenido" className="payment-result-page section-pad">
      <section className="payment-result-card">
        <p className="eyebrow">{es ? "ACCESO TEMPORAL" : "TEMPORARY ACCESS"}</p>
        <h1>{es ? "Prueba real de donación" : "Real donation review"}</h1>
        <p>
          {es
            ? provider === "wompi"
              ? "Esta página utiliza Wompi real. Si autorizas un aporte, se cobrará dinero real. Una mensualidad seguirá activa hasta que la canceles."
              : "Esta página utiliza PayPal real. Si autorizas un aporte, se cobrará dinero real. Una suscripción mensual seguirá activa hasta que la canceles."
            : provider === "wompi"
              ? "This page uses live Wompi payments. An authorized gift charges real money. A monthly gift remains active until you cancel it."
              : "This page uses live PayPal payments. An approved gift charges real money. A monthly subscription remains active until you cancel it."}
        </p>
        <p>
          {es
            ? provider === "wompi"
              ? "El comprobante se envía al correo que registres y el aviso interno a la fundación. El correo mensual incluye tu enlace personal para gestionar y cancelar el aporte."
              : "El comprobante se envía automáticamente al correo que confirme PayPal y el aviso interno a la fundación. Después del pago podrás completar el registro y guardar tu enlace de gestión."
            : provider === "wompi"
              ? "The receipt goes to the email you enter, and the foundation receives an internal notice. Monthly receipts include your personal management and cancellation link."
              : "The receipt is sent automatically to the email confirmed by PayPal, and the foundation receives an internal notice. After payment, you can complete registration and save your management link."}
        </p>
        <button
          type="button"
          className="button gold"
          onClick={open}
          disabled={busy}
        >
          {busy
            ? es
              ? "Verificando conexión…"
              : "Checking the connection…"
            : es
              ? "Abrir prueba real"
              : "Open real payment review"}
        </button>
        {error && <p role="alert">{error}</p>}
      </section>
    </main>
  );
}
