import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runExport } from "../../src/hevy-export.js";

const HEVY_API_KEY = process.env.HEVY_API_KEY ?? "";

describe("hevy-export integration", () => {
	let dir: string;

	beforeAll(() => {
		if (!HEVY_API_KEY) {
			throw new Error(
				"HEVY_API_KEY is not set. Integration tests require a valid key in the environment or .env.",
			);
		}
	});

	afterAll(() => {
		if (dir) {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it("exports JSON with workouts and export_context", async () => {
		dir = mkdtempSync(join(tmpdir(), "hevy-export-int-"));
		const out = join(dir, "export.json");
		const code = await runExport({
			argv: ["node", "hevy-export", "--last-n", "1", "--output", out],
			env: { HEVY_API_KEY },
		});
		expect(code).toBe(0);
		const raw = readFileSync(out, "utf-8");
		const doc = JSON.parse(raw) as {
			export_context: { scope: string; units: string };
			workouts: unknown[];
		};
		expect(doc.export_context.units).toBe("lbs");
		expect(doc.export_context.scope).toMatch(/^last_n_1$/);
		expect(Array.isArray(doc.workouts)).toBe(true);
		expect(doc.workouts.length).toBeLessThanOrEqual(1);
	});
});
