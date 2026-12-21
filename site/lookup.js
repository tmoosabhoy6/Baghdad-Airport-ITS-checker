// Lookup logic with no DOM in it, shared by the page and the tests.

/** Every 8-digit ITS number in typed or pasted text, in order, without repeats. */
export function parseIts(text) {
	return [...new Set((text.match(/\d+/g) ?? []).filter((run) => run.length === 8))];
}

/** Today's date in Baghdad (UTC+3), as yyyy-mm-dd. */
export function baghdadToday(now = Date.now()) {
	return new Date(now + 3 * 3_600_000).toISOString().slice(0, 10);
}

const DAY = 86_400_000;

// Lower is more relevant: tours that still stand come before cancelled ones, then the one
// under way today, then whichever starts or ended closest to today.
function rank(hit, today) {
	const t = Date.parse(today);
	const away =
		today >= hit.arrival && today <= hit.departure
			? 0
			: Math.min(Math.abs(Date.parse(hit.arrival) - t), Math.abs(Date.parse(hit.departure) - t)) /
				DAY;
	return (hit.live ? 0 : 1e6) + away;
}

/** Map of ITS -> that person's tours, most relevant first. `rows` is the snapshot's row list. */
export function buildIndex(rows, today = baghdadToday()) {
	const index = new Map();
	for (const [its, name, tour, arrival, departure, status, live, city] of rows) {
		const hit = { its, name, tour, arrival, departure, status, live: live === 1, city };
		if (index.has(its)) {
			index.get(its).push(hit);
		} else {
			index.set(its, [hit]);
		}
	}
	for (const hits of index.values()) {
		hits.sort((a, b) => rank(a, today) - rank(b, today));
	}
	return index;
}

/** What to show for one ITS: `tours` it holds a tour ID on, and `cancelled` ones it was removed from. */
export function check(index, its) {
	const hits = index.get(its) ?? [];
	return { its, tours: hits.filter((h) => h.live), cancelled: hits.filter((h) => !h.live) };
}
