import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vite-plus";

export default defineConfig({
	plugins: [
		cloudflareTest({
			config: true,
			// Tests never use the real secrets (those live in .dev.vars and on the deployed Worker).
			miniflare: {
				bindings: { APP_PASSCODE: "test-code", NKERP_LOGIN_ID: "test", NKERP_PASSWORD: "test" },
			},
		}),
	],
});
