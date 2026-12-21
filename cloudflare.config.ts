import { bindings, defineConfig, triggers } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "its-checker",
		compatibilityDate: "2026-12-16",
		entrypoint,
		observability: {
			enabled: true,
			logs: { enabled: true },
			traces: { enabled: true, headSamplingRate: 0.05 },
			issues: { enabled: true },
		},
		// Every 10 minutes: pull NKERP and store the snapshot the app downloads.
		triggers: [triggers.scheduled({ schedule: "*/10 * * * *" })],
		env: {
			KV: bindings.kv(),
			NKERP_LOGIN_ID: bindings.secret(),
			NKERP_PASSWORD: bindings.secret(),
			APP_PASSCODE: bindings.secret(),
		},
	},
});
