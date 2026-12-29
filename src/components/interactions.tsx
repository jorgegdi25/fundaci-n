"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Play, X, ArrowUpRight, Cookie, ShieldCheck } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import {
  saveMeasurementConsent,
  storedMeasurementConsent,
  type MeasurementConsent,
} from "@/lib/measurement";
export function VideoCard({
  id,
  image,
  title,
  lang,
}: {
  id: string;
  image?: string;
  title: string;
  lang: Lang;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [play, setPlay] = useState(false);
  const es = lang === "es";
  return (
    <>
      <button
        className="video-card"
        onClick={() => {
          setPlay(true);
          modal.current?.showModal();
        }}
        style={{
          backgroundImage: image
            ? `linear-gradient(0deg,rgba(20,28,18,.75),transparent 80%),url("${image}")`
            : "linear-gradient(135deg,#304b3b,#534a8f)",
        }}
      >
        <span className="play-button">
          <Play fill="currentColor" size={20} />
        </span>
        <span>
          <small>
            {es ? "MEMORIAS DEL TERRITORIO" : "STORIES FROM THE TERRITORY"}
          </small>
          <strong>{title}</strong>
        </span>
        <ArrowUpRight size={23} />
      </button>
      <dialog
        className="dialog video-dialog"
        ref={modal}
        onClose={() => setPlay(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) modal.current?.close();
        }}
        aria-label={title}
      >
        <button
          className="icon-button dialog-close"
          onClick={() => modal.current?.close()}
          aria-label={es ? "Cerrar video" : "Close video"}
        >
          <X />
        </button>
        {play && (
          <iframe
            title={title}
            src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1`}
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
          />
        )}
        <p>
          {es
            ? "El video se reproduce mediante YouTube."
            : "Video playback is provided by YouTube."}
        </p>
      </dialog>
    </>
  );
}
export function FinancialChart({ lang }: { lang: Lang }) {
  const es = lang === "es";
  const [active, setActive] = useState(0);
  const items = [
    [
      "#534a8f",
      79948000,
      es ? "Inversión social directa" : "Direct mission expenditure",
    ],
    [
      "#c7a31b",
      4290300,
      es ? "Honorarios profesionales" : "Professional services",
    ],
    ["#9a8fbc", 1274600, es ? "Seguros y pólizas" : "Insurance"],
    ["#aebf9b", 1108300, es ? "Tecnología" : "Technology"],
    [
      "#7e9479",
      1864963,
      es ? "Logística y administración" : "Logistics and administration",
    ],
    ["#d7c4a0", 478000, es ? "Gastos financieros" : "Financial costs"],
  ] as const;
  const total = items.reduce((s, i) => s + i[1], 0);
  return (
    <div className="finance-module">
      <div className="donut-wrap">
        <div
          className="donut"
          role="img"
          aria-label={
            es
              ? "Desglose de ejecución financiera del borrador 2025"
              : "2025 draft expenditure breakdown"
          }
          style={{
            background:
              "conic-gradient(#534a8f 0% 89.87%,#c7a31b 89.87% 94.69%,#9a8fbc 94.69% 96.12%,#aebf9b 96.12% 97.37%,#7e9479 97.37% 99.47%,#d7c4a0 99.47% 100%)",
          }}
        >
          <div>
            <strong>
              {((items[active][1] / total) * 100).toLocaleString(
                es ? "es-CO" : "en-US",
                { maximumFractionDigits: 2 },
              )}
              %
            </strong>
            <span>{items[active][2]}</span>
          </div>
        </div>
        <p>
          {es
            ? "Datos del documento 2025 · pendientes de conciliación"
            : "2025 document figures · pending reconciliation"}
        </p>
      </div>
      <div className="finance-legend">
        {items.map((item, i) => (
          <button
            key={item[2]}
            onClick={() => setActive(i)}
            aria-pressed={active === i}
          >
            <span className="legend-dot" style={{ background: item[0] }} />
            <span>{item[2]}</span>
            <strong>
              ${new Intl.NumberFormat(es ? "es-CO" : "en-US").format(item[1])}
            </strong>
          </button>
        ))}
        <p className="small-note">
          {es
            ? "Los porcentajes se calculan sobre la suma de los gastos detallados en el documento de la clienta, no sobre los ingresos. El desglose está pendiente de conciliación con los estados financieros."
            : "Percentages are calculated from the sum of the expenses listed in the client document, rather than income. The breakdown is pending reconciliation with the financial statements."}
        </p>
      </div>
    </div>
  );
}
export function Consent({ lang }: { lang: Lang }) {
  const es = lang === "es";
  const label = es ? "Preferencias de cookies" : "Cookie preferences";
  const [saved, setSaved] = useState<MeasurementConsent | null>();
  const [draft, setDraft] = useState<MeasurementConsent | null>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const sync = () => {
      setSaved(storedMeasurementConsent());
      setDraft(null);
    };
    sync();
    window.addEventListener("alma-consent-updated", sync);
    return () => window.removeEventListener("alma-consent-updated", sync);
  }, []);
  const show = useCallback(() => {
    if (document.activeElement instanceof HTMLElement)
      opener.current = document.activeElement;
    setDraft(saved ?? { analytics: false, marketing: false });
  }, [saved]);
  useEffect(() => {
    window.addEventListener("open-cookie-settings", show);
    return () => window.removeEventListener("open-cookie-settings", show);
  }, [show]);
  useEffect(() => {
    if (draft || !opener.current) return;
    const target = opener.current.isConnected
      ? opener.current
      : launcher.current;
    target?.focus({ preventScroll: true });
    opener.current = null;
  }, [draft]);
  if (saved === undefined) return null;
  if (saved && !draft)
    return (
      <button
        type="button"
        className="consent-toggle"
        ref={launcher}
        aria-label={es ? "Gestionar cookies" : "Manage cookies"}
        onClick={show}
      >
        <Cookie size={24} aria-hidden="true" />
        <span>Cookies</span>
      </button>
    );
  return (
    <aside
      className="consent"
      role="region"
      aria-label={label}
      onKeyDown={(event) => {
        if (event.key === "Escape") setDraft(null);
      }}
    >
      <div>
        <ShieldCheck size={20} aria-hidden="true" />
        <strong>
          {draft
            ? label
            : es
              ? "Tu privacidad importa"
              : "Your privacy matters"}
        </strong>
        {draft && (
          <button
            className="icon-button consent-close"
            type="button"
            onClick={() => setDraft(null)}
            aria-label={es ? "Cerrar sin guardar" : "Close without saving"}
          >
            <X size={20} aria-hidden="true" />
          </button>
        )}
      </div>
      <p>
        {es
          ? "Usamos cookies opcionales para analizar visitas y personalizar anuncios. Si aceptas publicidad, podemos compartir con Google un código derivado del correo de tu donación para medir qué anuncios funcionan. Puedes cambiar tu elección desde el icono de cookies."
          : "We use optional cookies to analyse visits and personalise ads. If you allow advertising, we may share a code derived from your donation email with Google to measure which ads work. Use the cookie icon to change your choice."}{" "}
        <a href={es ? "/es/cookies" : "/en/cookies"}>
          {es ? "Más información" : "Learn more"}
        </a>
      </p>
      {draft && (
        <div className="consent-options">
          <label>
            <input type="checkbox" checked disabled />
            {es ? "Esenciales" : "Essential"}
          </label>
          <label>
            <input
              autoFocus
              type="checkbox"
              checked={draft.analytics}
              onChange={(e) =>
                setDraft({ ...draft, analytics: e.target.checked })
              }
            />
            {es ? "Analítica" : "Analytics"}
          </label>
          <label>
            <input
              type="checkbox"
              checked={draft.marketing}
              onChange={(e) =>
                setDraft({ ...draft, marketing: e.target.checked })
              }
            />
            {es ? "Publicidad" : "Advertising"}
          </label>
        </div>
      )}
      <div className="consent-actions">
        <button
          type="button"
          onClick={() =>
            saveMeasurementConsent({ analytics: false, marketing: false })
          }
        >
          {es ? "Rechazar" : "Reject"}
        </button>
        {draft ? (
          <button type="button" onClick={() => saveMeasurementConsent(draft)}>
            {es ? "Guardar" : "Save"}
          </button>
        ) : (
          <button type="button" onClick={show}>
            {es ? "Configurar" : "Settings"}
          </button>
        )}
        <button
          type="button"
          className="accept"
          onClick={() =>
            saveMeasurementConsent({ analytics: true, marketing: true })
          }
        >
          {es ? "Aceptar" : "Accept"}
        </button>
      </div>
    </aside>
  );
}
