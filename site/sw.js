// Serves the app's own files from the cache first, so it opens instantly and offline,
// and refreshes each one in the background for the next launch. Never touches /api/.
const SHELL = "shell";

self.addEventListener("install", (event) => {
	event.waitUntil(
		caches
			.open(SHELL)
			.then((cache) =>
				cache.addAll([
					"/",
					"/app.css",
					"/app.js",
					"/lookup.js",
					"/guilloche.svg",
					"/fonts/b612-latin-400-normal.woff2",
					"/fonts/b612-latin-700-normal.woff2",
					"/fonts/b612-mono-latin-400-normal.woff2",
					"/fonts/b612-mono-latin-700-normal.woff2",
				]),
			)
			.then(() => self.skipWaiting()),
	);
});

self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
	const url = new URL(event.request.url);
	if (
		event.request.method !== "GET" ||
		url.origin !== location.origin ||
		url.pathname.startsWith("/api/")
	) {
		return;
	}
	event.respondWith(
		caches.open(SHELL).then(async (cache) => {
			// Matched by path alone: a Vary header or a ?query must never make the saved copy miss.
			const cached = await cache.match(url.pathname, { ignoreVary: true });
			const fresh = fetch(event.request).then((response) => {
				if (response.ok) {
					event.waitUntil(cache.put(url.pathname, response.clone()));
				}
				return response;
			});
			if (!cached) {
				return fresh;
			}
			event.waitUntil(fresh.catch(() => {}));
			return cached;
		}),
	);
});
