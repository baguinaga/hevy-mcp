import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { chdir, cwd } from "node:process";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runExport } from "./hevy-export.js";
import type { HevyClient } from "./utils/hevyClient.js";

describe("hevy-export runExport", () => {
	let dir: string;

	beforeEach(() => {
		vi.clearAllMocks();
	});

	afterEach(() => {
		if (dir) {
			rmSync(dir, { recursive: true, force: true });
		}
		vi.unstubAllGlobals();
	});

	it("writes file and prints filename and count", async () => {
		dir = mkdtempSync(join(tmpdir(), "hevy-export-"));
		const log = vi.spyOn(console, "log").mockImplementation(() => {});
		const err = vi.spyOn(console, "error").mockImplementation(() => {});

		const mockClient = {
			getWorkouts: vi.fn().mockResolvedValue({
				page: 1,
				page_count: 1,
				workouts: [
					{
						title: "A",
						description: "x",
						start_time: "2026-04-20T10:00:00Z",
						end_time: "2026-04-20T11:00:00Z",
						exercises: [],
					},
				],
			}),
			getBodyMeasurements: vi.fn(),
		};

		const code = await runExport({
			argv: [
				"node",
				"hevy-export",
				"--from",
				"2026-04-01",
				"--to",
				"2026-04-25",
				"--output",
				join(dir, "out.json"),
			],
			env: { HEVY_API_KEY: "k" },
			now: new Date("2026-04-25T12:00:00Z"),
			timeZone: "UTC",
			createHevyClient: (): HevyClient => mockClient as unknown as HevyClient,
		});

		expect(code).toBe(0);
		expect(err).not.toHaveBeenCalled();
		expect(String(log.mock.calls[0]?.[0])).toMatch(/out\.json/);
		expect(log.mock.calls[0]?.[1]).toBe(1);

		const j = JSON.parse(readFileSync(join(dir, "out.json"), "utf-8")) as {
			workouts: unknown[];
		};
		expect(j.workouts).toHaveLength(1);
	});

	it("prefers --hevy-api-key= over HEVY_API_KEY", async () => {
		dir = mkdtempSync(join(tmpdir(), "hevy-export-key-"));
		const create = vi
			.fn()
			.mockReturnValue({
				getWorkouts: vi.fn().mockResolvedValue({ workouts: [] }),
			});
		const code = await runExport({
			argv: [
				"node",
				"hevy-export",
				"--hevy-api-key=from-flag",
				"--last-n",
				"1",
				"--output",
				join(dir, "out.json"),
			],
			env: { HEVY_API_KEY: "from-env" },
			now: new Date("2026-04-25T12:00:00Z"),
			timeZone: "UTC",
			createHevyClient: create,
		});
		expect(code).toBe(0);
		expect(create).toHaveBeenCalledWith("from-flag");
	});

	it("accepts HEVY_API_KEY when no CLI key is present", async () => {
		dir = mkdtempSync(join(tmpdir(), "hevy-export-key2-"));
		const create = vi
			.fn()
			.mockReturnValue({
				getWorkouts: vi.fn().mockResolvedValue({ workouts: [] }),
			});
		const code = await runExport({
			argv: [
				"node",
				"hevy-export",
				"--last-n",
				"1",
				"--output",
				join(dir, "out.json"),
			],
			env: { HEVY_API_KEY: "from-env" },
			now: new Date("2026-04-25T12:00:00Z"),
			timeZone: "UTC",
			createHevyClient: create,
		});
		expect(code).toBe(0);
		expect(create).toHaveBeenCalledWith("from-env");
	});

	it("writes to exports/ when --output is omitted and creates the directory", async () => {
		const root = mkdtempSync(join(tmpdir(), "hevy-export-default-"));
		const previous = cwd();
		chdir(root);
		const log = vi.spyOn(console, "log").mockImplementation(() => {});
		const err = vi.spyOn(console, "error").mockImplementation(() => {});
		const mockClient = {
			getWorkouts: vi.fn().mockResolvedValue({ workouts: [] }),
			getBodyMeasurements: vi.fn(),
		};

		let code: number;
		try {
			code = await runExport({
				argv: ["node", "hevy-export", "--last-n", "1"],
				env: { HEVY_API_KEY: "k" },
				now: new Date("2026-04-25T12:00:00Z"),
				timeZone: "UTC",
				createHevyClient: (): HevyClient => mockClient as unknown as HevyClient,
			});
		} finally {
			chdir(previous);
		}

		try {
			expect(code).toBe(0);
			expect(err).not.toHaveBeenCalled();
			const inExports = readdirSync(join(root, "exports"));
			expect(
				inExports.some((f) => /^hevy-recent-1-2026-04-25\.json$/.test(f)),
			).toBe(true);
			const printed = String(log.mock.calls.at(-1)?.[0] ?? "");
			expect(printed).toContain("exports");
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});
});
