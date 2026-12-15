# Public live donations — December 15, 2026

The public Donate button previously opened the old hosted Wompi page. The user explicitly requested opening the integrated Wompi and PayPal live flows on the official domain, without temporary invitations, so the client can authorize the real end-to-end test there.

The combined live form requires both providers to be explicitly released and correctly configured on a Production deployment serving the official domains. COP uses `/api/wompi/live`; USD and EUR use `/api/paypal/live`. Preview and localhost retain Sandbox routing. The public form never falls back to a Sandbox endpoint. The original Sandbox POST handler continues rejecting public requests.

Frequency is an explicit choice. Frequency and currency persist for the public form across reloads/languages. A reviewed snapshot supplies the frequency, amount, currency and project to the checkout. Both payment providers lock background edits during authorization. Wompi and PayPal retain their original live databases, payment validation, signed events, verified receipt workflows and private management links. No management-link key or payment credential changes in this release.

Release configuration: `PAYPAL_LIVE_CHECKOUT_STAGE`, `WOMPI_LIVE_CHECKOUT_STAGE`, `WOMPI_LIVE_EMAILS_ENABLED` and `WOMPI_LIVE_RECURRING_ENABLED` become `public`. The existing live email transport already uses actual donor/foundation recipients. Wompi's mail and scheduler recognize both `review` and `public`, preserving existing authorized monthly gifts and queued notices during the transition.

Old review-page addresses redirect to the public donation form, with an explicit safe fragment replacing any invitation fragment. Personal monthly management addresses retain gift-scoped authorization and remain independent of invitation expiry. Opening a management link does not itself cancel a gift.

Validation before release: 59 targeted payment/routing/mail tests, TypeScript and both live readiness endpoints (HTTP 200, enabled true). The readiness checks authenticate and verify configuration; they create no real payment. `scripts/verify-public-donations.mjs` checks anonymous availability, invalid-input rejection, unsigned-event rejection and authenticated scheduling after deployment, without creating payment resources.

The client still personally authorizes the real payment. Its approval, actual receipt arrival and actual monthly cancellation confirmation are the remaining human end-to-end checks. Cancelling future monthly gifts does not automatically refund the payment already made.
