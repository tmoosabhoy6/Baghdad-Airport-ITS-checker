// The app's own files (everything in site/), bundled into the Worker and served from memory.
// shortcut: no static-assets upload, because this project's deploy cannot send the upload token;
// switch to Workers static assets if it is ever deployed with a real Cloudflare login.

const text = import.meta.glob<string>("../site/*.{html,css,js,svg,webmanifest}", {
	query: "?raw",
	import: "default",
	eager: true,
});
const binary = import.meta.glob<string>("../site/**/*.{woff2,png}", {
	query: "?inline",
	import: "default",
	eager: true,
});

const TYPES: Record<string, string> = {
	html: "text/html; charset=utf-8",
	css: "text/css; charset=utf-8",
	js: "text/javascript; charset=utf-8",
	svg: "image/svg+xml",
	webmanifest: "application/manifest+json",
	woff2: "font/woff2",
	png: "image/png",
};

const files = new Map<string, { body: string | Uint8Array<ArrayBuffer>; type: string }>();
// One version for the whole site: any change to any file makes every cached copy revalidate.
let hash = 0x81_1c_9d_c5; // FNV-1a
for (const [path, content] of [...Object.entries(text), ...Object.entries(binary)]) {
	for (let i = 0; i < content.length; i += 1) {
		hash = Math.imul(hash ^ content.charCodeAt(i), 0x01_00_01_93);
	}
	const body =
		path in binary
			? Uint8Array.from(atob(content.slice(content.indexOf(",") + 1)), (c) => c.charCodeAt(0))
			: content;
	files.set(path.slice("../site".length), {
		body,
		type: TYPES[path.slice(path.lastIndexOf(".") + 1)] ?? "application/octet-stream",
	});
}
const version = `"${(hash >>> 0).toString(16)}"`;

/** The site file for this request, or undefined when the path is not one of the app's files. */
export function site(request: Request): Response | undefined {
	const { pathname } = new URL(request.url);
	const file = files.get(pathname === "/" ? "/index.html" : pathname);
	if (!file) {
		return undefined;
	}
	const headers = {
		"Content-Type": file.type,
		// Always revalidate, so a new deploy reaches devices on their next launch.
		"Cache-Control": "no-cache",
		ETag: version,
		"Content-Security-Policy":
			"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
		"X-Content-Type-Options": "nosniff",
		"Referrer-Policy": "no-referrer",
		"X-Robots-Tag": "noindex",
	};
	if (request.headers.get("If-None-Match")?.replace(/^W\//, "") === version) {
		return new Response(null, { status: 304, headers });
	}
	return new Response(file.body, { headers });
}
