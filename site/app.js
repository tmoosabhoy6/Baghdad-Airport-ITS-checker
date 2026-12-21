import { buildIndex, check, parseIts } from "./lookup.js";

const $ = (id) => document.getElementById(id);
const input = $("its");
const slots = [...$("slots").querySelectorAll("span")];
const STALE = 25 * 60_000; // the Worker syncs every 10 minutes, so past this something is stuck
const saved = caches.open("its-data"); // the downloaded list lives here, so lookups work offline

let index = null; // Map of ITS -> tours; null until a list is loaded
let facts = null;
let entries = []; // ITS numbers on the desk, newest first
let fresh = new Set(); // entries added by the last action: only these animate in
let lastTry = 0;
let problem = ""; // why the last sync failed, when it did

// ---------- small DOM helpers (text only, so NKERP names can never inject markup) ----------

function el(tag, className, ...children) {
	const node = document.createElement(tag);
	if (className) {
		node.className = className;
	}
	node.append(...children.filter(Boolean));
	return node;
}

function svg(className, symbol) {
	const node = document.createElementNS("http://www.w3.org/2000/svg", "svg");
	node.setAttribute("class", className);
	node.setAttribute("aria-hidden", "true");
	const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
	use.setAttribute("href", `#${symbol}`);
	node.append(use);
	return node;
}

const shortDate = new Intl.DateTimeFormat("en-GB", {
	day: "numeric",
	month: "short",
	timeZone: "UTC",
});
const longDate = new Intl.DateTimeFormat("en-GB", {
	weekday: "short",
	day: "numeric",
	month: "short",
	timeZone: "UTC",
});
const day = (d, format = shortDate) =>
	d ? format.format(new Date(d)).replace(",", "").replaceAll(" ", "\u00a0") : "";

/** "NKERP/TOUR/2026/4647" as its fixed prefix and the part people actually read out. */
function tourId(ref) {
	const cut = ref.lastIndexOf("/", ref.lastIndexOf("/") - 1) + 1;
	return [el("span", "pre", ref.slice(0, cut)), el("b", "", ref.slice(cut))];
}

// ---------- the list: saved copy first, then the network ----------

function load(snapshot) {
	index = buildIndex(snapshot.rows);
	facts = `${index.size.toLocaleString("en")} people on ${new Set(snapshot.rows.map((r) => r[2])).size.toLocaleString("en")} tours arriving ${day(snapshot.from)} to ${day(snapshot.to)}`;
	say("");
	render();
}

async function sync() {
	const code = localStorage.getItem("code");
	if (!code) {
		return lock();
	}
	lastTry = Date.now();
	paintStatus("syncing");
	try {
		const etag = index && localStorage.getItem("etag");
		const response = await fetch("/api/data", {
			headers: { Authorization: `Bearer ${code}`, ...(etag ? { "If-None-Match": etag } : null) },
			cache: "no-store",
		});
		if (response.status === 401) {
			// The code is wrong or was changed: this device may no longer keep the list.
			localStorage.clear();
			await (await saved).delete("/api/data");
			index = null;
			return lock("That code is not right. Check it and try again.");
		}
		if (response.status === 200) {
			const text = await response.text();
			load(JSON.parse(text));
			await (await saved).put("/api/data", new Response(text));
			localStorage.setItem("etag", response.headers.get("ETag"));
		} else if (response.status !== 304) {
			throw new Error(
				response.status === 503
					? "The first sync from NKERP is still running. This will retry by itself."
					: `The server answered ${response.status}.`,
			);
		}
		localStorage.setItem("syncedAt", response.headers.get("X-Synced-At"));
		problem = "";
	} catch (error) {
		problem = navigator.onLine ? error.message : "offline";
	}
	paintStatus();
	if (!index) {
		render();
	}
}

function paintStatus(force) {
	const syncedAt = Number(localStorage.getItem("syncedAt"));
	const minutes = Math.floor((Date.now() - syncedAt) / 60_000);
	// Short forms ("4m ago") so the status fits beside the title on the narrowest phones.
	const ago = !syncedAt
		? ""
		: minutes < 1
			? "just now"
			: minutes < 60
				? `${minutes}m ago`
				: minutes < 1440
					? `${Math.floor(minutes / 60)}h ago`
					: `${Math.floor(minutes / 1440)}d ago`;
	const state =
		force ??
		(problem === "offline"
			? "offline"
			: problem
				? "error"
				: syncedAt && Date.now() - syncedAt > STALE
					? "stale"
					: "ok");
	$("sync").dataset.state = state;
	$("sync").hidden = false;
	// A failed or offline sync says so in words, not only by the colour of the dot.
	const trouble = { offline: "Offline", error: "No sync" }[state];
	$("sync-text").textContent =
		state === "syncing"
			? "Syncing"
			: trouble
				? ago
					? `${trouble} \u00b7 ${ago}`
					: trouble
				: ago
					? `Synced ${ago}`
					: "Not synced yet";
}

function lock(message = "") {
	$("desk").hidden = true;
	$("sync").hidden = true;
	$("facts").textContent = "";
	$("lock").hidden = false;
	$("lock-problem").textContent = message;
	$("code").focus();
}

$("lock").addEventListener("submit", (event) => {
	event.preventDefault();
	localStorage.setItem("code", $("code").value.trim());
	$("code").value = "";
	$("lock").hidden = true;
	render();
	void sync();
});

// ---------- typing: eight digits and it is checked ----------

function paintSlots(typedAt = -1) {
	slots.forEach((slot, i) => {
		slot.textContent = input.value[i] ?? "";
		slot.className = i < input.value.length ? "filled" : i === input.value.length ? "next" : "";
		if (i === typedAt) {
			slot.classList.add("typed");
		}
	});
}

function add(numbers) {
	if (!numbers.length) {
		return;
	}
	// The digits drop out of the slots as the number lands on the desk below.
	if (numbers.length === 1) {
		slots.forEach((slot, i) => {
			slot.textContent = numbers[0][i];
			slot.className = "filled sent";
			slot.style.setProperty("--i", i);
		});
		setTimeout(() => input.value || paintSlots(), 240);
	}
	fresh = new Set(numbers);
	entries = [...[...numbers].reverse(), ...entries.filter((its) => !fresh.has(its))];
	render();
}

input.addEventListener("input", () => {
	const digits = input.value.replaceAll(/\D/g, "").slice(0, 8);
	input.value = digits.length === 8 ? "" : digits;
	if (digits.length === 8) {
		add([digits]);
	} else {
		paintSlots(digits.length - 1);
	}
	say("");
});

// Backspace on an empty field takes the last number back off the desk, ready to correct.
input.addEventListener("beforeinput", (event) => {
	if (event.inputType !== "deleteContentBackward" || input.value || !entries.length) {
		return;
	}
	event.preventDefault();
	input.value = entries.shift().slice(0, 7);
	fresh = new Set();
	paintSlots();
	render();
});

document.addEventListener("paste", (event) => {
	if ($("desk").hidden || !index) {
		return;
	}
	event.preventDefault();
	const text = event.clipboardData.getData("text");
	const numbers = parseIts(text);
	const digits = text.replaceAll(/\D/g, "");
	if (numbers.length) {
		input.value = "";
		paintSlots();
		add(numbers);
		say("");
	} else if (digits && digits.length < 8) {
		input.value = digits;
		paintSlots();
	} else {
		say("Nothing pasted looks like an 8-digit ITS number.", true);
	}
});

document.addEventListener("keydown", (event) => {
	if ($("desk").hidden || event.ctrlKey || event.metaKey || event.altKey) {
		return;
	}
	if (event.key === "Escape") {
		clear();
	}
	// Typing anywhere on the page goes to the ITS field.
	else if (/^\d$/.test(event.key) && document.activeElement !== input) {
		input.focus();
	}
});

function clear() {
	entries = [];
	input.value = "";
	paintSlots();
	render();
	input.focus();
}

function say(text, isProblem = false) {
	$("hint").textContent = text;
	$("hint").classList.toggle("problem", isProblem);
}

// ---------- results ----------

function render() {
	if (!$("lock").hidden) {
		return;
	}
	$("desk").hidden = false;
	$("facts").textContent = facts ?? "";
	input.disabled = !index;
	const results = $("results");
	if (!index) {
		say(
			problem && problem !== "offline"
				? problem
				: problem
					? "No saved list on this device yet, and it is offline. Connect once to download it."
					: "Downloading the list for the first time.",
			Boolean(problem),
		);
		results.replaceChildren();
		return;
	}
	const checked = entries.map((its) => check(index, its));
	if (checked.length === 0) {
		results.replaceChildren(empty());
	} else if (checked.length === 1) {
		results.replaceChildren(verdict(checked[0]), el("div", "actions", button("Clear", clear)));
	} else {
		results.replaceChildren(tally(checked), table(checked));
	}
	fresh = new Set();
}

function button(label, onClick) {
	const node = el("button", "quiet", label);
	node.type = "button";
	node.addEventListener("click", onClick);
	return node;
}

function empty() {
	return el(
		"p",
		"empty",
		el("strong", "", "Type an ITS number."),
		" The answer shows on the eighth digit, with no button to press. Keep typing to check more, or paste a whole list.",
	);
}

function verdict({ its, tours, cancelled }) {
	const [tour, ...others] = tours;
	const card = el(
		"section",
		`verdict ${tour ? "yes" : "no"}${fresh.has(its) ? " enter" : ""}`,
		svg("seal", tour ? "seal-yes" : "seal-no"),
	);
	if (tour) {
		card.append(
			el("h2", "tour", el("span", "sr", `ITS ${its} has tour ID `), ...tourId(tour.tour)),
			el("p", "who", tour.name),
			el(
				"dl",
				"",
				el("div", "", el("dt", "", "First city"), el("dd", "", tour.city || "Not set")),
				el("div", "", el("dt", "", "Arrival"), el("dd", "", day(tour.arrival, longDate))),
				el("div", "", el("dt", "", "Departure"), el("dd", "", day(tour.departure, longDate))),
				el("div", "", el("dt", "", "ITS"), el("dd", "its", its)),
				el(
					"div",
					"",
					el("dt", "", "Tour status"),
					el("dd", "", tour.status === "NA" ? "Not set" : tour.status),
				),
			),
		);
		for (const other of others) {
			card.append(
				el(
					"p",
					"also",
					"Also on ",
					el("b", "", other.tour),
					`, ${day(other.arrival)} to ${day(other.departure)}`,
				),
			);
		}
	} else {
		const was = cancelled[0];
		card.append(
			el("h2", "", "No tour ID"),
			el(
				"p",
				"why",
				el("b", "", its),
				...(was
					? [
							" was on ",
							el("b", "", was.tour),
							`, ${day(was.arrival)} to ${day(was.departure)}, but that booking is cancelled.`,
						]
					: [` is not on any tour arriving ${facts.slice(facts.indexOf("arriving") + 9)}.`]),
			),
		);
	}
	return card;
}

function tally(checked) {
	const withTour = checked.filter((c) => c.tours.length).length;
	const without = checked.length - withTour;
	const undo = button("Undo", () => {
		entries.shift();
		render();
		input.focus();
	});
	undo.title = "Remove the last number";
	return el(
		"div",
		"tally",
		el(
			"p",
			"",
			without
				? `${without} of ${checked.length} ${without === 1 ? "has" : "have"} no tour ID`
				: `All ${checked.length} have a tour ID`,
		),
		el("div", "", undo, button("Clear", clear)),
	);
}

function table(checked) {
	const body = el("tbody");
	let order = 0;
	for (const { its, tours, cancelled } of checked) {
		const lines = tours.length ? tours : [null];
		for (const tour of lines) {
			const row = el(
				"tr",
				tour ? "yes" : "no",
				el("td", "its", el("span", "", svg("icon", tour ? "i-check" : "i-cross"), its)),
			);
			if (tour) {
				row.append(
					el("td", "ref", ...tourId(tour.tour)),
					el(
						"td",
						"",
						day(tour.arrival),
						el("small", "", tour.city ? `${tour.city} first` : "City not set"),
					),
					el("td", "", day(tour.departure)),
				);
			} else {
				const none = el(
					"td",
					"none",
					"No tour ID",
					cancelled[0] ? el("small", "", "Cancelled on ", el("b", "", cancelled[0].tour)) : "",
				);
				none.colSpan = 3;
				row.append(none);
			}
			if (fresh.has(its)) {
				row.classList.add("enter");
				row.style.setProperty("--i", Math.min(order++, 8));
			}
			body.append(row);
		}
	}
	const head = el(
		"thead",
		"",
		el(
			"tr",
			"",
			...["ITS", "Tour ID", "Arrival", "Departure"].map((label) =>
				Object.assign(el("th", "", label), { scope: "col" }),
			),
		),
	);
	return el("div", "scroll", el("table", "", head, body));
}

// ---------- start ----------

$("sync").addEventListener("click", () => void sync());

// A link ending in #code unlocks a new device in one tap; the code never reaches a server log.
function adoptCode() {
	if (location.hash.length < 2) {
		return false;
	}
	localStorage.setItem("code", decodeURIComponent(location.hash.slice(1)));
	history.replaceState(null, "", location.pathname);
	return true;
}
adoptCode();
addEventListener("hashchange", () => adoptCode() && location.reload());

if (localStorage.getItem("code")) {
	const copy = await (await saved).match("/api/data");
	if (copy) {
		load(await copy.json());
	} else {
		render();
	}
	paintStatus();
	input.focus();
}
void sync();

const wake = () => {
	if (document.visibilityState === "visible" && Date.now() - lastTry > 60_000) {
		void sync();
	}
};
setInterval(wake, 3 * 60_000);
document.addEventListener("visibilitychange", wake);
addEventListener("online", () => void sync());
setInterval(
	() => $("sync").hidden || $("sync").dataset.state === "syncing" || paintStatus(),
	30_000,
);

void navigator.serviceWorker?.register("/sw.js");
