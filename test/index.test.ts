import { env, exports } from "cloudflare:workers";
import { expect, it } from "vite-plus/test";
import { compact, day } from "../src/nkerp.ts";

const get = (headers: Record<string, string> = {}) =>
	exports.default.fetch("https://example.com/api/data", { headers });
const unlocked = { Authorization: "Bearer test-code" };

it("refuses the data without the right access code", async () => {
	expect((await get()).status).toBe(401);
	expect((await get({ Authorization: "Bearer wrong" })).status).toBe(401);
});

it("says so when no sync has finished yet", async () => {
	expect((await get(unlocked)).status).toBe(503);
});

it("serves the snapshot, then 304 once the app already has it", async () => {
	await env.KV.put("snapshot", '{"rows":[]}', {
		metadata: { etag: "abc", syncedAt: 1_766_000_000_000 },
	});
	const first = await get(unlocked);
	expect(first.status).toBe(200);
	expect(first.headers.get("X-Synced-At")).toBe("1766000000000");
	expect(await first.text()).toBe('{"rows":[]}');
	// The edge hands back a weak ETag when it compresses; both forms must match.
	expect((await get({ ...unlocked, "If-None-Match": '"abc"' })).status).toBe(304);
	expect((await get({ ...unlocked, "If-None-Match": 'W/"abc"' })).status).toBe(304);
	expect((await get({ ...unlocked, "If-None-Match": '"old"' })).status).toBe(200);
});

it("keeps only people with an 8-digit ITS and marks cancelled ones as not live", () => {
	const base = {
		ITSID: " 20345678 ",
		ApplicantName: "Mustafa  bhai \n Test",
		ReferenceNo: "NKERP/TOUR/2026/4647",
		StartDate: "2026-12-25T11:00:00",
		EndDate: "2026-12-31T08:00:00",
		Status: "Approved",
		IsApplicantActive: true,
		IsActive: true,
		IsCancellation: false,
		lstSubVenuePlan: [
			{ SubvenueName: "NAJAF", StartDate: "2026-12-28T21:00:00", IsActive: true },
			{ SubvenueName: "KARBALA", StartDate: "2026-12-24T21:00:00", IsActive: true },
			{ SubvenueName: "NAJAF", StartDate: "2026-12-20T21:00:00", IsActive: false },
		],
	};
	expect(compact(base)).toEqual([
		"20345678",
		"Mustafa bhai Test",
		"NKERP/TOUR/2026/4647",
		"2026-12-25",
		"2026-12-31",
		"Approved",
		1,
		"KARBALA", // the earliest stay still active, whatever order NKERP lists them in
	]);
	expect(compact({ ...base, lstSubVenuePlan: null })?.[7]).toBe("");
	expect(compact({ ...base, IsCancellation: true })?.[6]).toBe(0);
	expect(compact({ ...base, IsApplicantActive: false })?.[6]).toBe(0);
	expect(compact({ ...base, Status: "Deleted" })?.[6]).toBe(0);
	expect(compact({ ...base, ITSID: "N/A" })).toBeNull();
});

it("counts the 30-day window in Baghdad dates", () => {
	const lateEveningUtc = Date.parse("2026-12-21T21:30:00Z"); // already the 22nd in Baghdad
	expect(day(0, lateEveningUtc)).toBe("2026-12-22");
	expect(day(-30, lateEveningUtc)).toBe("2026-11-22");
	expect(day(30, lateEveningUtc)).toBe("2027-01-21");
});

it("serves the app's own files from the Worker, with a 304 for an unchanged copy", async () => {
	const page = await exports.default.fetch("https://example.com/");
	expect(page.status).toBe(200);
	expect(page.headers.get("Content-Type")).toContain("text/html");
	expect(page.headers.get("Content-Security-Policy")).toContain("default-src 'self'");
	expect(await page.text()).toContain("<title>ITS Checker</title>");
	const font = await exports.default.fetch(
		"https://example.com/fonts/b612-mono-latin-700-normal.woff2",
	);
	expect(new TextDecoder().decode((await font.arrayBuffer()).slice(0, 4))).toBe("wOF2");
	const again = await exports.default.fetch("https://example.com/app.js", {
		headers: { "If-None-Match": page.headers.get("ETag") ?? "" },
	});
	expect(again.status).toBe(304);
	expect((await exports.default.fetch("https://example.com/.dev.vars")).status).toBe(404);
});
