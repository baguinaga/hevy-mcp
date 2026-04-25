import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseExportArgs, resolveDefaultOutputPath } from "./args.js";

const run = (argv: string[], runDate: Date) =>
	parseExportArgs(argv, runDate, "UTC");

describe("parseExportArgs flag validation", () => {
	const ref = new Date("2026-04-25T12:00:00Z");

	it("fails with no scope", () => {
		const r = run([], ref);
		expect(r.ok).toBe(false);
		if (!r.ok) {
			expect(r.error).toBe(
				"Provide exactly one scope selector: --last-n, --last, or --from.",
			);
		}
	});

	it("fails on multiple scope selectors", () => {
		const r = run(["--from", "2026-01-01", "--last", "1w"], ref);
		expect(r.ok).toBe(false);
		if (!r.ok) {
			expect(r.error).toBe(
				"Scope selectors are mutually exclusive. Use only one of --last-n, --last, or --from.",
			);
		}
	});

	it("fails on --to without --from", () => {
		const r = run(["--to", "2026-01-15", "--last-n", "3"], ref);
		expect(r.ok).toBe(false);
		if (!r.ok) {
			expect(r.error).toBe("--to is only valid when --from is provided.");
		}
	});

	it("fails on invalid --last", () => {
		const r = run(["--last", "2x"], ref);
		expect(r.ok).toBe(false);
		if (!r.ok) {
			expect(r.error).toBe(
				"--last requires integer+unit: d, w, m, or y (example: 2w).",
			);
		}
	});

	it("fails when --from is after --to", () => {
		const r = run(["--from", "2026-04-10", "--to", "2026-04-01"], ref);
		expect(r.ok).toBe(false);
		if (!r.ok) {
			expect(r.error).toBe("--from must be earlier than or equal to --to.");
		}
	});

	it("fails on --with-bodyweight 0", () => {
		const r = run(["--last-n", "1", "--with-bodyweight", "0"], ref);
		expect(r.ok).toBe(false);
		if (!r.ok) {
			expect(r.error).toBe(
				"--with-bodyweight requires a positive integer (example: --with-bodyweight 3).",
			);
		}
	});

	it("fails on non-integer --with-bodyweight", () => {
		const r = run(["--last-n", "1", "--with-bodyweight", "1.2"], ref);
		expect(r.ok).toBe(false);
		if (!r.ok) {
			expect(r.error).toBe(
				"--with-bodyweight requires a positive integer (example: --with-bodyweight 3).",
			);
		}
	});

	it("succeeds on valid minimal invocation", () => {
		const r = run(["--last", "1w"], ref);
		expect(r.ok).toBe(true);
	});
});

describe("parseExportArgs scope resolution", () => {
	const ref = new Date("2026-04-25T12:00:00Z");

	it("--last 4w is 28 days back", () => {
		const r = run(["--last", "4w"], ref);
		expect(r.ok).toBe(true);
		if (r.ok) {
			expect(r.value.dateFrom).toBe("2026-03-28");
			expect(r.value.dateTo).toBe("2026-04-25");
			expect(r.value.scope).toBe("last_4w");
		}
	});

	it("--last 3m is 3 calendar months back", () => {
		const r = run(["--last", "3m"], ref);
		expect(r.ok).toBe(true);
		if (r.ok) {
			expect(r.value.dateFrom).toBe("2026-01-25");
			expect(r.value.dateTo).toBe("2026-04-25");
			expect(r.value.scope).toBe("last_3m");
		}
	});

	it("--last 1y is 1 calendar year back", () => {
		const r = run(["--last", "1y"], ref);
		expect(r.ok).toBe(true);
		if (r.ok) {
			expect(r.value.dateFrom).toBe("2025-04-25");
			expect(r.value.dateTo).toBe("2026-04-25");
			expect(r.value.scope).toBe("last_1y");
		}
	});

	it("--from without --to uses today as end", () => {
		const r = run(["--from", "2026-01-01"], ref);
		expect(r.ok).toBe(true);
		if (r.ok) {
			expect(r.value.dateFrom).toBe("2026-01-01");
			expect(r.value.dateTo).toBe("2026-04-25");
		}
	});
});

describe("output naming", () => {
	const ref = new Date("2026-04-25T12:00:00Z");

	it("--last 2w filename", () => {
		const r = run(["--last", "2w"], ref);
		expect(r.ok).toBe(true);
		if (r.ok) {
			expect(
				resolveDefaultOutputPath(
					undefined,
					r.value.dateFrom,
					r.value.dateTo,
					r.value.filename,
					ref,
				),
			).toBe(join("exports", "hevy-2026-04-11-to-2026-04-25.json"));
		}
	});

	it("--last-n 8 filename", () => {
		const r = run(["--last-n", "8"], ref);
		expect(r.ok).toBe(true);
		if (r.ok) {
			expect(
				resolveDefaultOutputPath(
					undefined,
					r.value.dateFrom,
					r.value.dateTo,
					r.value.filename,
					ref,
				),
			).toBe(join("exports", "hevy-recent-8-2026-04-25.json"));
		}
	});

	it("--from only filename", () => {
		const r = run(["--from", "2026-01-01"], ref);
		expect(r.ok).toBe(true);
		if (r.ok) {
			expect(
				resolveDefaultOutputPath(
					undefined,
					r.value.dateFrom,
					r.value.dateTo,
					r.value.filename,
					ref,
				),
			).toBe(join("exports", "hevy-2026-01-01-to-2026-04-25.json"));
		}
	});

	it("--from --to filename", () => {
		const r = run(["--from", "2026-01-01", "--to", "2026-03-31"], ref);
		expect(r.ok).toBe(true);
		if (r.ok) {
			expect(
				resolveDefaultOutputPath(
					undefined,
					r.value.dateFrom,
					r.value.dateTo,
					r.value.filename,
					ref,
				),
			).toBe(join("exports", "hevy-2026-01-01-to-2026-03-31.json"));
		}
	});
});
