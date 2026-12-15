import { readFile, stat, unlink } from "node:fs/promises";
const file = process.argv[2];
if (!/^\/private\/tmp\/alma-wompi-review-[a-f0-9-]+\.json$/.test(file ?? ""))
  throw Error("private_review_file_required");
try {
  if (((await stat(file)).mode & 0o077) !== 0)
    throw Error("private_file_required");
  const { access } = JSON.parse(await readFile(file, "utf8"));
  const base = "https://fundacionalmaarcoiris.org";
  const check = await fetch(base + "/api/wompi/live/review", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: base },
    body: JSON.stringify({ access }),
    signal: AbortSignal.timeout(25000),
  });
  const result = await check.json();
  const cookie = check.headers.get("set-cookie")?.split(";")[0];
  const anon = await fetch(base + "/api/wompi/live", {
    signal: AbortSignal.timeout(15000),
  });
  const event = await fetch(base + "/api/wompi/live/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
    signal: AbortSignal.timeout(20000),
  });
  const legacy = await fetch(base + "/api/donations", {
    signal: AbortSignal.timeout(15000),
  });
  const privateStatus = cookie
    ? await fetch(base + "/api/wompi/live", {
        headers: { cookie },
        signal: AbortSignal.timeout(15000),
      })
    : null;
  console.log(
    JSON.stringify({
      review: { status: check.status, ...result },
      anonymous: await anon.json(),
      unsignedEventStatus: event.status,
      publicDonationMode: await legacy.json(),
      private: privateStatus ? await privateStatus.json() : null,
    }),
  );
} finally {
  await unlink(file).catch(() => {});
}
