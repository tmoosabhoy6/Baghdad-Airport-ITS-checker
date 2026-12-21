import { expect, it } from "vite-plus/test";
import { baghdadToday, buildIndex, check, parseIts } from "../site/lookup.js";

it("finds every 8-digit ITS in pasted text and ignores everything else", () => {
	expect(parseIts("ITS: 20345678, 30456789\n20345678 and 1234567 / 123456789 x40567890")).toEqual([
		"20345678",
		"30456789",
		"40567890",
	]);
	expect(parseIts("no numbers here")).toEqual([]);
});

it("uses the Baghdad date, which is already tomorrow late in the UTC evening", () => {
	expect(baghdadToday(Date.parse("2026-12-21T21:30:00Z"))).toBe("2026-12-22");
});

const rows = [
	["20345678", "Past Trip", "NKERP/TOUR/2026/1000", "2026-11-25", "2026-12-01", "Completed", 1],
	[
		"20345678",
		"Current Trip",
		"NKERP/TOUR/2026/2000",
		"2026-12-18",
		"2026-12-26",
		"Current",
		1,
		"NAJAF",
	],
	["20345678", "Cancelled Trip", "NKERP/TOUR/2026/3000", "2026-12-20", "2026-12-24", "Deleted", 0],
	["30456789", "Only Cancelled", "NKERP/TOUR/2026/4000", "2026-12-20", "2026-12-24", "Approved", 0],
];
const index = buildIndex(rows, "2026-12-21");

it("puts the tour under way today first and keeps cancelled tours apart", () => {
	const result = check(index, "20345678");
	expect(result.tours.map((t) => t.tour)).toEqual(["NKERP/TOUR/2026/2000", "NKERP/TOUR/2026/1000"]);
	expect(result.cancelled.map((t) => t.tour)).toEqual(["NKERP/TOUR/2026/3000"]);
	expect(result.tours[0].city).toBe("NAJAF");
});

it("gives no tour ID to someone who was only on a cancelled tour, or is unknown", () => {
	expect(check(index, "30456789").tours).toEqual([]);
	expect(check(index, "30456789").cancelled).toHaveLength(1);
	expect(check(index, "99999999")).toEqual({ its: "99999999", tours: [], cancelled: [] });
});
