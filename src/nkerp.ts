// Read-only NKERP client. It only ever calls Login and General Search > Passengers.

const BASE = "https://to.najafkarbala.com/NKERPApi/";
const ORIGIN = "https://to.najafkarbala.com";
const WINDOW_DAYS = 30;
// shortcut: every sync re-pulls the whole window (~10k people, ~100 MB of NKERP JSON, 1-2 min);
// switch to pulling only changed tours if that load on NKERP ever matters.
const PAGE_SIZE = 1000;

/** [its, name, tourId, arrival, departure, status, live, firstCity]: the only fields that leave the Worker. */
export type Row = [string, string, string, string, string, string, 0 | 1, string];

export interface Snapshot {
	from: string;
	to: string;
	rows: Array<Row>;
}

export interface Passenger {
	ITSID?: string | null;
	ApplicantName?: string | null;
	ReferenceNo?: string | null;
	StartDate?: string | null;
	EndDate?: string | null;
	Status?: string | null;
	IsApplicantActive?: boolean;
	IsActive?: boolean;
	IsCancellation?: boolean;
	lstSubVenuePlan?: Array<{
		SubvenueName?: string | null;
		StartDate?: string | null;
		IsActive?: boolean;
		IsRemoved?: boolean;
	}> | null;
}

interface SearchResult {
	IsError?: boolean;
	TotalRows?: number;
	lstGeneralSearchPassengersDTO?: Array<Passenger> | null;
}

/** The Baghdad (UTC+3) calendar date `offset` days from `now`, as yyyy-mm-dd. */
export function day(offset: number, now = Date.now()): string {
	return new Date(now + 3 * 3_600_000 + offset * 86_400_000).toISOString().slice(0, 10);
}

const clean = (value: unknown): string =>
	typeof value === "string" ? value.trim().replaceAll(/\s+/g, " ") : "";

/** One NKERP passenger as a snapshot row, or null when they have no 8-digit ITS to look up. */
export function compact(p: Passenger): Row | null {
	const its = clean(p.ITSID);
	if (!/^\d{8}$/.test(its)) {
		return null;
	}
	// NKERP draws a passenger in red when any of these three flags is off.
	const live = p.IsApplicantActive && p.IsActive && !p.IsCancellation && p.Status !== "Deleted";
	// The tour's city stays (NAJAF, KARBALA). A pending tour has none until NKERP approves its plan.
	const [first] = (p.lstSubVenuePlan ?? [])
		.filter((stay) => stay.IsActive && !stay.IsRemoved)
		.sort((a, b) => clean(a.StartDate).localeCompare(clean(b.StartDate)));
	return [
		its,
		clean(p.ApplicantName),
		clean(p.ReferenceNo),
		clean(p.StartDate).slice(0, 10),
		clean(p.EndDate).slice(0, 10),
		clean(p.Status),
		live ? 1 : 0,
		clean(first?.SubvenueName),
	];
}

async function post(path: string, body: unknown, cookie?: string): Promise<Response> {
	const response = await fetch(BASE + path, {
		method: "POST",
		headers: {
			Accept: "application/json",
			"Content-Type": "application/json",
			Origin: ORIGIN,
			Referer: `${ORIGIN}/`,
			...(cookie ? { Cookie: cookie } : null),
		},
		body: JSON.stringify(body),
		signal: AbortSignal.timeout(120_000),
	});
	if (!response.ok) {
		throw new Error(`NKERP ${path} answered HTTP ${response.status}`);
	}
	return response;
}

async function login(loginId: string, password: string): Promise<string> {
	const response = await post("api/accounts/Login", {
		LocalUTCTime: new Date().toISOString(),
		LoginId: loginId.trim(),
		Password: password,
	});
	const data = await response.json<{ ReturnStatus?: boolean; IsAuthenicated?: boolean }>();
	if (!data.ReturnStatus || !data.IsAuthenicated) {
		throw new Error("NKERP rejected the saved login; update NKERP_LOGIN_ID / NKERP_PASSWORD");
	}
	return response.headers
		.getSetCookie()
		.map((c) => c.split(";")[0])
		.join("; ");
}

/** Everyone on a tour arriving within 30 days either side of today. Throws rather than return a partial list. */
export async function pull(loginId: string, password: string, now = Date.now()): Promise<Snapshot> {
	const cookie = await login(loginId, password);
	const from = day(-WINDOW_DAYS, now);
	const to = day(WINDOW_DAYS, now);
	const rows = new Map<string, Row>();
	let seen = 0;
	let total = Infinity;
	for (let page = 1; seen < total; page++) {
		const response = await post(
			"api/tours/GeneralSearchPassengers",
			{
				IsPaging: true,
				clientTimeZoneOffset: -180,
				sortBy: "User.ITSId",
				reverse: false,
				currentPage: page,
				itemsPerPage: PAGE_SIZE,
				maxSize: 10,
				totalItems: 0,
				ArrivalFrom: from,
				ArrivalTo: to,
				OfficeName: "",
			},
			cookie,
		);
		const data = await response.json<SearchResult>();
		const chunk = data.lstGeneralSearchPassengersDTO;
		if (data.IsError || !Array.isArray(chunk) || chunk.length === 0) {
			throw new Error(`NKERP returned an incomplete passenger list (${seen} of ${total})`);
		}
		total = data.TotalRows ?? 0;
		seen += chunk.length;
		for (const passenger of chunk) {
			const row = compact(passenger);
			const key = row && row[0] + row[2];
			// The same person can be on a tour twice (cancelled, then re-added): keep the live entry.
			if (row && key && (row[6] || !rows.has(key))) {
				rows.set(key, row);
			}
		}
	}
	// Sorted so that an unchanged NKERP gives a byte-identical snapshot, and so the same ETag.
	const key = (row: Row): string => row[0] + row[2];
	return { from, to, rows: [...rows.values()].sort((a, b) => (key(a) < key(b) ? -1 : 1)) };
}
