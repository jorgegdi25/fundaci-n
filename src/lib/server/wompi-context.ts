import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { neon } from "@neondatabase/serverless";
import { wompiLiveConfig } from "../wompi-live";

const context = new AsyncLocalStorage<"production">();
export const wompiEnvironment = () => context.getStore() ?? "sandbox";
// Only constant identifiers reach sql.unsafe; request data never selects tables.
export function wompiTable(
  name: "donation_intents" | "donation_attempts" | "donation_rate_limits",
) {
  return wompiEnvironment() === "production" ? `wompi_live.${name}` : name;
}
export async function withLiveWompi<T>(work: () => Promise<T>): Promise<T> {
  if (!wompiLiveConfig(process.env)) throw new Error("wompi_live_unavailable");
  const sql = neon(
    (process.env.WOMPI_LIVE_DATABASE_URL ??
      process.env.PAYPAL_LIVE_DATABASE_URL)!,
  );
  const rows =
    await sql`SELECT environment FROM wompi_live.environment WHERE singleton=true`;
  if (rows.length !== 1 || rows[0].environment !== "production")
    throw new Error("wompi_database_environment_mismatch");
  return context.run("production", work);
}
