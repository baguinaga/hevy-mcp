import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type {
	BodyMeasurement,
	Workout,
} from "./generated/client/types/index.js";
import {
	DEFAULT_EXPORT_DIR,
	type ExportCliConfig,
	parseExportArgs,
	resolveOutputFilePath,
} from "./export/args.js";
import {
	formatYYYYMMDDInTimeZone,
	getExportTimeZone,
	ymdFromIsoInTimeZone,
} from "./export/dates.js";
import type { HevyExportDocument } from "./export/schema.js";
import {
	buildBiometricEntry,
	buildWorkoutFromApi,
	omitNullEntries,
} from "./export/transform.js";
import { HEVY_API_KEY_REQUIRED_MESSAGE, parseConfig } from "./utils/config.js";
import { createClient, type HevyClient } from "./utils/hevyClient.js";

const API_BASE = "https://api.hevyapp.com";

/**
 * Fetches workouts for the given export mode using newest-first pages (page size 10).
 * Workout `start_time` is mapped to a calendar day in `config.timeZone` for range checks.
 */
export async function collectWorkoutsForExport(
	client: HevyClient,
	config: ExportCliConfig,
): Promise<Workout[]> {
	if (config.mode === "last_n") {
		const out: Workout[] = [];
		const cap = config.lastN!;
		let page = 1;
		while (out.length < cap) {
			const data = await client.getWorkouts({ page, pageSize: 10 });
			const chunk = data.workouts ?? [];
			if (chunk.length === 0) {
				break;
			}
			for (const w of chunk) {
				if (out.length >= cap) {
					break;
				}
				out.push(w);
			}
			if (chunk.length < 10) {
				break;
			}
			page++;
		}
		return out;
	}
	const { dateFrom, dateTo, timeZone } = config;
	const out: Workout[] = [];
	let page = 1;
	while (true) {
		const data = await client.getWorkouts({ page, pageSize: 10 });
		const chunk = data.workouts ?? [];
		if (chunk.length === 0) {
			break;
		}
		const first = chunk[0]!;
		if (ymdFromIsoInTimeZone(first.start_time, timeZone) < dateFrom) {
			break;
		}
		for (const w of chunk) {
			const d = ymdFromIsoInTimeZone(w.start_time, timeZone);
			if (d < dateFrom) {
				continue;
			}
			if (d > dateTo) {
				continue;
			}
			out.push(w);
		}
		if (chunk.length < 10) {
			break;
		}
		page++;
	}
	return out;
}

/**
 * Fetches the n most recent body measurement rows, returned ascending by date.
 */
export async function collectBodyMeasurements(
	client: HevyClient,
	n: number,
): Promise<BodyMeasurement[]> {
	const raw: BodyMeasurement[] = [];
	let page = 1;
	while (raw.length < n) {
		const need = n - raw.length;
		const pageSize = need < 10 ? need : 10;
		const data = await client.getBodyMeasurements({ page, pageSize });
		const batch = data.body_measurements ?? [];
		if (batch.length === 0) {
			break;
		}
		for (const b of batch) {
			if (raw.length >= n) {
				break;
			}
			raw.push(b);
		}
		if (batch.length < pageSize) {
			break;
		}
		page++;
	}
	return raw.slice(0, n).reverse();
}

function buildExportContext(
	config: ExportCliConfig,
	workouts: Workout[],
	runDay: string,
): HevyExportDocument["export_context"] {
	const { timeZone } = config;
	if (config.mode === "last_n") {
		const dates = workouts
			.map((w) => ymdFromIsoInTimeZone(w.start_time, timeZone))
			.filter((d) => d.length > 0);
		const minD =
			dates.length > 0 ? dates.reduce((a, b) => (a < b ? a : b)) : runDay;
		return {
			generated_at: runDay,
			scope: config.scope,
			date_from: minD,
			date_to: runDay,
			units: config.units,
			...(config.userNote != null ? { user_note: config.userNote } : {}),
		};
	}
	return {
		generated_at: runDay,
		scope: config.scope,
		date_from: config.dateFrom,
		date_to: config.dateTo,
		units: config.units,
		...(config.userNote != null ? { user_note: config.userNote } : {}),
	};
}

export type RunExportOptions = {
	argv: string[];
	env: NodeJS.ProcessEnv;
	now?: Date;
	/** IANA time zone; defaults from env via {@link getExportTimeZone}. */
	timeZone?: string;
	createHevyClient?: (apiKey: string) => HevyClient;
};

function cliArgs(argv: string[]): string[] {
	if (argv[0] === "node" || argv[0]?.endsWith("node")) {
		return argv.slice(2);
	}
	return argv;
}

/**
 * End-to-end export: parse args, fetch, transform, write JSON, print path and count.
 */
export async function runExport(opts: RunExportOptions): Promise<number> {
	const now = opts.now ?? new Date();
	const timeZone = opts.timeZone ?? getExportTimeZone(opts.env);
	const runDay = formatYYYYMMDDInTimeZone(now, timeZone);
	const args = cliArgs(opts.argv);
	const parsed = parseExportArgs(args, now, timeZone);
	if (!parsed.ok) {
		console.error(parsed.error);
		return 1;
	}
	const config = parsed.value;
	const { apiKey: rawFromConfig } = parseConfig(cliArgs(opts.argv), opts.env);
	const apiKey = rawFromConfig?.trim() ?? "";
	if (apiKey.length === 0) {
		console.error(HEVY_API_KEY_REQUIRED_MESSAGE);
		return 1;
	}
	const client = opts.createHevyClient
		? opts.createHevyClient(apiKey)
		: createClient(apiKey, API_BASE);
	const outPath = resolveOutputFilePath(
		config.outputPath,
		config.filename,
		now,
		{ defaultDir: DEFAULT_EXPORT_DIR },
	);
	const resolved = resolve(outPath);
	try {
		mkdirSync(dirname(resolved), { recursive: true });
		const raw = await collectWorkoutsForExport(client, config);
		const workouts = raw.map((w) =>
			buildWorkoutFromApi(w, config.units, config.excludeWarmups),
		);
		const doc: Record<string, unknown> = {
			export_context: omitNullEntries(
				buildExportContext(config, raw, runDay) as object,
			),
			workouts,
		};
		if (config.withBodyweight != null) {
			const bio = await collectBodyMeasurements(client, config.withBodyweight);
			doc.biometrics = bio.map((b) => buildBiometricEntry(b, config.units));
		}
		const finalDoc = omitNullEntries(doc);
		writeFileSync(resolved, `${JSON.stringify(finalDoc, null, 2)}\n`, "utf-8");
		console.log(resolved, workouts.length);
	} catch (e) {
		console.error(e instanceof Error ? e.message : String(e));
		return 1;
	}
	return 0;
}

async function main() {
	const code = await runExport({ argv: process.argv, env: process.env });
	process.exit(code);
}

if (
	process.argv[1] != null &&
	pathToFileURL(resolve(process.argv[1]!)).href === import.meta.url
) {
	void main();
}
