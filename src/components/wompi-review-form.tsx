"use client";
import { useEffect, useRef, useState } from "react";
import type { Lang } from "@/lib/i18n";
import type { Frequency } from "@/lib/donations";
import { DonationCheckout } from "./donation-checkout";

export function WompiReviewForm({ lang }: { lang: Lang }) {
  const es = lang === "es";
  const [frequency, setFrequency] = useState<Frequency | null>(null);
  const [amount, setAmount] = useState("3000");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState<{
    amount: number;
    frequency: Frequency;
  } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    try {
      const v = sessionStorage.getItem("alma-wompi-live-frequency");
      if (v === "once" || v === "monthly") setFrequency(v);
    } catch {}
  }, []);
  function review(e: React.FormEvent) {
    e.preventDefault();
    const value = Number(amount);
    if (
      !frequency ||
      !Number.isSafeInteger(value) ||
      value < 1500 ||
      value > 100000000
    ) {
      setError(
        es
          ? "Selecciona la frecuencia e introduce un valor entero entre 1.500 y 100.000.000 COP."
          : "Select the frequency and enter a whole amount between COP 1,500 and 100,000,000.",
      );
      return;
    }
    setError("");
    setSummary({ amount: value, frequency });
    dialog.current?.showModal();
  }
  return (
    <section className="payment-result-card">
      <p className="eyebrow">WOMPI · {es ? "PAGOS REALES" : "LIVE PAYMENTS"}</p>
      <h1>
        {es
          ? "Prueba real de donación con Wompi"
          : "Live Wompi donation review"}
      </h1>
      <p>
        {es
          ? "Cada aporte autorizado cobra dinero real en pesos colombianos. Si eliges mensual, autorizas un cobro ahora y otro cada mes hasta que lo canceles."
          : "Each authorized gift charges real money in Colombian pesos. A monthly gift charges now and every month until you cancel."}
      </p>
      <form onSubmit={review} inert={busy} aria-busy={busy}>
        <fieldset className="frequency">
          <legend>{es ? "Frecuencia del aporte" : "Gift frequency"}</legend>
          {(["once", "monthly"] as const).map((f) => (
            <button
              key={f}
              type="button"
              className={frequency === f ? "selected" : ""}
              aria-pressed={frequency === f}
              onClick={() => {
                setFrequency(f);
                try {
                  sessionStorage.setItem("alma-wompi-live-frequency", f);
                } catch {}
              }}
            >
              {f === "monthly"
                ? es
                  ? "Dona mensualmente"
                  : "Donate monthly"
                : es
                  ? "Donación única"
                  : "One-time gift"}
            </button>
          ))}
        </fieldset>
        <div className="field">
          <label htmlFor="wompi-live-amount">
            {es ? "Valor del aporte (COP)" : "Gift amount (COP)"}
          </label>
          <input
            id="wompi-live-amount"
            type="number"
            min="1500"
            max="100000000"
            step="1"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
        <p>
          {es
            ? "Destino: Fondo General. El comprobante llegará al correo que registres y la fundación recibirá un aviso interno. Para un aporte mensual, el correo incluirá tu enlace personal de gestión y cancelación."
            : "Destination: General Fund. Your receipt goes to the email you enter, and the foundation receives an internal notice. Monthly receipts include your personal management and cancellation link."}
        </p>
        {error && <p role="alert">{error}</p>}
        <button type="submit" className="button gold full">
          {es ? "Revisar mi aporte" : "Review my gift"}
        </button>
      </form>
      {busy && (
        <p role="status">
          {es
            ? "Continúa en la ventana de Wompi. Si la cierras sin autorizar, vuelve a abrir el resumen para consultar este intento antes de empezar otro."
            : "Continue in the Wompi window. If you close it without authorizing, reopen the summary to check this attempt before starting another."}
        </p>
      )}
      <dialog ref={dialog} className="dialog">
        <button
          type="button"
          className="button outline"
          onClick={() => dialog.current?.close()}
        >
          {es ? "Cerrar" : "Close"}
        </button>
        {summary && (
          <>
            <h2>
              {summary.frequency === "monthly"
                ? es
                  ? "Confirma tu aporte mensual"
                  : "Confirm your monthly gift"
                : es
                  ? "Confirma tu aporte único"
                  : "Confirm your one-time gift"}
            </h2>
            <p>
              <strong>
                {new Intl.NumberFormat(es ? "es-CO" : "en-US").format(
                  summary.amount,
                )}{" "}
                COP
                {summary.frequency === "monthly"
                  ? es
                    ? " / mes"
                    : " / month"
                  : ""}
              </strong>
            </p>
            <DonationCheckout
              key={`${summary.amount}-${summary.frequency}`}
              environment="production"
              lang={lang}
              amount={summary.amount}
              frequency={summary.frequency}
              cause="general"
              close={() => dialog.current?.close()}
              onBusyChange={setBusy}
            />
          </>
        )}
      </dialog>
      {busy && (
        <button
          type="button"
          className="button outline"
          onClick={() => dialog.current?.showModal()}
        >
          {es ? "Consultar el intento actual" : "Review the current attempt"}
        </button>
      )}
    </section>
  );
}
