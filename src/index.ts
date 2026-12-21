import { env } from "cloudflare:workers";
import { pull } from "./nkerp.ts";
import { site } from "./site.ts";

const KEY = "snapshot";

interface Meta {
	etag: string;
	syncedAt: number;
}

/** Pulls NKERP and replaces the stored snapshot. A failed pull throws and leaves the last good one. */
async function sync(): Promise<void> {
	const snapshot = await pull(env.NKERP_LOGIN_ID, env.NKERP_PASSWORD);
	const body = JSON.stringify(snapshot);
	const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body));
	const etag = Array.from(new Uint8Array(digest, 0, 8), (b) =>
		b.toString(16).padStart(2, "0"),
	).join("");
	const metadata: Meta = { etag, syncedAt: Date.now() };
	await env.KV.put(KEY, body, { metadata });
	console.log(JSON.stringify({ message: "synced", rows: snapshot.rows.length, etag }));
}

// Hashed first so the comparison takes the same time whatever the length of the guess.
async function authorized(request: Request): Promise<boolean> {
	const given = request.headers.get("Authorization")?.replace(/^Bearer /, "");
	if (!given || !env.APP_PASSCODE) {
		return false;
	}
	const encoder = new TextEncoder();
	const [a, b] = await Promise.all([
		crypto.subtle.digest("SHA-256", encoder.encode(given)),
		crypto.subtle.digest("SHA-256", encoder.encode(env.APP_PASSCODE)),
	]);
	return crypto.subtle.timingSafeEqual(a, b);
}

async function data(request: Request): Promise<Response> {
	if (!(await authorized(request))) {
		return new Response("Access code required", { status: 401 });
	}
	const { value, metadata } = await env.KV.getWithMetadata<Meta>(KEY, "stream");
	if (!value || !metadata) {
		return new Response("The first sync has not finished yet", {
			status: 503,
			headers: { "Retry-After": "60" },
		});
	}
	const headers = {
		"Content-Type": "application/json",
		// Names and travel dates: only the app's own storage may keep a copy.
		"Cache-Control": "private, no-store",
		ETag: `"${metadata.etag}"`,
		"X-Synced-At": String(metadata.syncedAt),
	};
	// The edge marks an ETag weak (W/) when it compresses the body.
	if (request.headers.get("If-None-Match")?.replace(/^W\//, "") === headers.ETag) {
		await value.cancel();
		return new Response(null, { status: 304, headers });
	}
	return new Response(value, { headers });
}

export default {
	async fetch(request): Promise<Response> {
		if (request.method !== "GET" && request.method !== "HEAD") {
			return new Response("Method not allowed", { status: 405 });
		}
		if (new URL(request.url).pathname === "/api/data") {
			return data(request);
		}
		return site(request) ?? new Response("Not found", { status: 404 });
	},
	async scheduled(): Promise<void> {
		await sync();
	},
} satisfies ExportedHandler;
