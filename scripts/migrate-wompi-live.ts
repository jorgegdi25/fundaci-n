// Explicit, additive migration of Wompi's namespace. Never runs during a build.
import { readFile, stat, unlink } from "node:fs/promises";
import { neon } from "@neondatabase/serverless";
const file = process.argv[2];
if (!/^\/private\/tmp\/alma-wompi-db-[a-f0-9-]+\.json$/.test(file ?? ""))
  throw new Error("private_file_required");
let phase = "credentials";
try {
  if (((await stat(file)).mode & 0o077) !== 0)
    throw new Error("private_file_required");
  const c = JSON.parse(await readFile(file, "utf8"));
  const url = new URL(c.url);
  if (
    c.project !== "sweet-mud-91428611" ||
    !url.hostname.endsWith(".neon.tech") ||
    url.hostname.includes("-pooler.") ||
    !["/neondb", "/alma_paypal_live"].includes(url.pathname)
  )
    throw new Error("live_database_required");
  const sql = neon(url.href);
  const marker =
    await sql`SELECT environment FROM public.paypal_environment WHERE singleton=true`;
  if (marker.length !== 1 || marker[0].environment !== "production")
    throw new Error("wrong_environment");
  phase = "migration_dry_run";
  const source = await readFile(
    new URL("./wompi-live-schema.sql", import.meta.url),
    "utf8",
  );
  const statements = source
    .split(";")
    .map((v) => v.trim())
    .filter(Boolean);
  const before =
    await sql`SELECT (SELECT count(*) FROM paypal_gifts)::int AS gifts,(SELECT count(*) FROM paypal_payments)::int AS payments,(SELECT count(*) FROM donation_communications)::int AS mail`;
  await sql.transaction([
    ...statements.map((s) => sql.query(s)),
    sql`SELECT environment FROM wompi_live.environment WHERE singleton=true`,
    sql`ROLLBACK`,
  ]);
  phase = "migration";
  await sql.transaction(statements.map((s) => sql.query(s)));
  const own =
    await sql`SELECT environment FROM wompi_live.environment WHERE singleton=true`;
  if (own.length !== 1 || own[0].environment !== "production")
    throw new Error("wrong_wompi_environment");
  const after =
    await sql`SELECT (SELECT count(*) FROM paypal_gifts)::int AS gifts,(SELECT count(*) FROM paypal_payments)::int AS payments,(SELECT count(*) FROM donation_communications)::int AS mail`;
  if (JSON.stringify(before) !== JSON.stringify(after))
    throw new Error("public_rows_changed_during_migration_review");
  console.log(
    JSON.stringify({
      migrated: true,
      environment: "production",
      schema: "wompi_live",
      dryRunRolledBack: true,
      paypalRowsUnchanged: true,
    }),
  );
} catch {
  console.error(JSON.stringify({ migrated: false, phase }));
  process.exitCode = 1;
} finally {
  await unlink(file).catch(() => {});
}
