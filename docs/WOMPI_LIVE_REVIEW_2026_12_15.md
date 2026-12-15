# Wompi live review — December 15, 2026

Scope: private review on the existing domain, in COP. Public donation links and PayPal remain as configured. This change does not authorize the agent to make a real donation.

The integrated Sandbox flow stays separate. Live requests require the Production deployment, the official host, production key prefixes, a valid invitation cookie for creation/authorization, and the `wompi_live.environment` production marker. Wompi tables live in their own `wompi_live` schema on the existing live database. No card number or CVV is stored by this website.

Private review: `/{es|en}/prueba-wompi#access=<invitation>`; invitations last at most 30 days. The invitation is not a management credential. The personal, gift-scoped HMAC management URL remains usable after the invitation expires. Only the donor's approved monthly receipt contains that URL; the foundation's internal email does not.

Notifications: `https://fundacionalmaarcoiris.org/api/wompi/live/events`. Verify the production event signature and obtain the canonical transaction from Wompi before matching reference, amount, currency and the authorized monthly payment source. Test events are rejected by the live endpoint.

The monthly job runs daily at 15:10 UTC. It claims a unique gift/cycle and checks cancellation before sending a charge. Uncertain charges are held for review and are not automatically repeated. Cancellation stops future website-scheduled charges and sends donor/foundation notices; an already-processing payment may still complete and cancellation is not a refund.

Email uses the existing live Resend transport, with a separate Wompi opt-in. Receipt and cancellation messages have the foundation logo and Spanish/English copy. Completed payment, SARLAFT registration and a tax certificate remain separate facts.

Verified locally: 54 targeted tests, TypeScript, and an integration run against the isolated database namespace with mocked Wompi and mail, including frequency preservation, exact-amount validation, signed ownership, idempotent cancellation and no charge after cancellation. All fixture gifts/attempts and temporary connection files are removed. No real provider payment was submitted.

The public merchant-info endpoint returned HTTP 200 with acceptance contracts and CARD, PSE and BANCOLOMBIA_TRANSFER listed. This does not prove a real charge or a recurring authorization will be approved.

Configured and checked: all four production credentials are stored as Production-only Vercel Secrets; no Sandbox values were replaced. Wompi displayed “Tus cambios fueron guardados” for the production notification URL. The configured production deployment returned HTTP 200 / enabled true for the private readiness check, closed anonymous checkout, and HTTP 401 for an unsigned event. Spanish and English monthly summaries show the correct COP amount and real-money notice, with consent unchecked and no email or card entered. Monthly selection persists between languages. The source public donation URL remains unchanged.

The client still needs to personally authorize a small monthly payment and check the charge, both emails, registration follow-up, personal management and cancellation confirmation. The connection checks and simulated engine run do not certify delivery of an actual Wompi receipt or a real monthly cancellation.
