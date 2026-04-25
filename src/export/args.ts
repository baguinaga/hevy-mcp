import { join } from "node:path";
import {
	addCalendarMonthsYmd,
	addCalendarYearsYmd,
	addDaysYmd,
	formatYYYYMMDDInTimeZone,
} from "./dates.js";

export { formatYYYYMMDDInTimeZone, addDaysYmd } from "./dates.js";

export type FilenameTemplate =
	| { kind: "from_to"; from: string; to: string }
	| { kind: "last"; from: string; to: string }
	| { kind: "last_n"; n: number; runDay: string };

/** Default output directory when `--output` is omitted. */
export const DEFAULT_EXPORT_DIR = "exports";

/**
 * Resolves the output path: explicit `.json` file, a directory + default filename, or
 * `<defaultDir>/<defaultFilename>` (default: `exports/`) when `--output` is omitted.
 */
export function resolveOutputFilePath(
	outputArg: string | undefined,
	filename: FilenameTemplate,
	_runDate: Date,
	options?: { defaultDir?: string },
): string {
	void _runDate;
	const base = defaultBaseFilename(filename);
	const dir = options?.defaultDir ?? DEFAULT_EXPORT_DIR;
	if (!outputArg) {
		return join(dir, base);
	}
	if (outputArg.endsWith(".json")) {
		return outputArg;
	}
	return join(outputArg, base);
}

function defaultBaseFilename(f: FilenameTemplate): string {
	switch (f.kind) {
		case "from_to":
			return `hevy-${f.from}-to-${f.to}.json`;
		case "last":
			return `hevy-${f.from}-to-${f.to}.json`;
		case "last_n":
			return `hevy-recent-${f.n}-${f.runDay}.json`;
		default: {
			const _x: never = f;
			return _x;
		}
	}
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const LAST_RE = /^(\d+)([dwmy])$/;

export type ExportMode = "from" | "last_period" | "last_n";

export type ExportCliConfig = {
	mode: ExportMode;
	runDate: Date;
	/** IANA time zone for calendar-day windows and "today" (see HEVY_EXPORT_TZ, TZ). */
	timeZone: string;
	dateFrom: string;
	dateTo: string;
	scope: string;
	filename: FilenameTemplate;
	units: "kg" | "lbs";
	/** When true, export only `normal` sets (CLI: `--exclude-warmups`). */
	excludeWarmups: boolean;
	withBodyweight: number | undefined;
	userNote: string | undefined;
	outputPath: string | undefined;
	lastN: number | undefined;
};

export type ParseResult =
	| { ok: true; value: ExportCliConfig }
	| { ok: false; error: string };

/** @deprecated use resolveOutputFilePath; kept for tests */
export function resolveDefaultOutputPath(
	outputArg: string | undefined,
	dateFrom: string,
	dateTo: string,
	filename: FilenameTemplate,
	runDate: Date,
): string {
	void dateFrom;
	void dateTo;
	return resolveOutputFilePath(outputArg, filename, runDate, {
		defaultDir: DEFAULT_EXPORT_DIR,
	});
}

type RawFlags = {
	lastN: number | null;
	last: string | null;
	from: string | null;
	to: string | null;
	output: string | null;
	units: "kg" | "lbs" | null;
	excludeWarmups: boolean;
	withBodyweight: string | null;
	note: string | null;
};

function parseToken(argv: string[], i: number): [string, number] {
	const t = argv[i] ?? "";
	if (t === undefined) {
		return ["", i + 1];
	}
	if (t.includes("=")) {
		const [, ...rest] = t.split("=");
		return [rest.length ? rest.join("=") : "", i + 1];
	}
	return [argv[i + 1] ?? "", i + 2];
}

/**
 * @param timeZone IANA zone used for "today" and relative `--last` / workout-day filtering.
 */
export function parseExportArgs(
	argv: string[],
	runDate: Date,
	timeZone: string,
): ParseResult {
	const runDay = formatYYYYMMDDInTimeZone(runDate, timeZone);
	const flags: RawFlags = {
		lastN: null,
		last: null,
		from: null,
		to: null,
		output: null,
		units: null,
		excludeWarmups: false,
		withBodyweight: null,
		note: null,
	};

	for (let i = 0; i < argv.length; i++) {
		const t = argv[i] ?? "";
		if (t === "--" || !t.startsWith("-")) {
			continue;
		}
		if (t === "--last-n" || t.startsWith("--last-n=")) {
			if (t.includes("=")) {
				const v = t.split("=")[1] ?? "";
				flags.lastN = v ? Number.parseInt(v, 10) : NaN;
			} else {
				const [v, next] = parseToken(argv, i);
				i = next - 1;
				flags.lastN = Number.parseInt(v, 10);
			}
			continue;
		}
		if (t === "--last" || t.startsWith("--last=")) {
			if (t.includes("=")) {
				flags.last = t.split("=")[1] ?? "";
			} else {
				const [v, next] = parseToken(argv, i);
				i = next - 1;
				flags.last = v;
			}
			continue;
		}
		if (t === "--from" || t.startsWith("--from=")) {
			if (t.includes("=")) {
				flags.from = t.split("=")[1] ?? "";
			} else {
				const [v, next] = parseToken(argv, i);
				i = next - 1;
				flags.from = v;
			}
			continue;
		}
		if (t === "--to" || t.startsWith("--to=")) {
			if (t.includes("=")) {
				flags.to = t.split("=")[1] ?? "";
			} else {
				const [v, next] = parseToken(argv, i);
				i = next - 1;
				flags.to = v;
			}
			continue;
		}
		if (t === "--output" || t.startsWith("--output=")) {
			if (t.includes("=")) {
				flags.output = t.split("=")[1] ?? "";
			} else {
				const [v, next] = parseToken(argv, i);
				i = next - 1;
				flags.output = v;
			}
			continue;
		}
		if (t === "--units" || t.startsWith("--units=")) {
			if (t.includes("=")) {
				flags.units = t.split("=")[1] as "kg" | "lbs" | null;
			} else {
				const [v, next] = parseToken(argv, i);
				i = next - 1;
				flags.units = v as "kg" | "lbs" | null;
			}
			continue;
		}
		if (t === "--exclude-warmups") {
			flags.excludeWarmups = true;
			continue;
		}
		if (t === "--with-bodyweight" || t.startsWith("--with-bodyweight=")) {
			if (t.includes("=")) {
				flags.withBodyweight = t.split("=")[1] ?? "";
			} else {
				const [v, next] = parseToken(argv, i);
				i = next - 1;
				flags.withBodyweight = v;
			}
			continue;
		}
		if (t === "--note" || t.startsWith("--note=")) {
			if (t.includes("=")) {
				flags.note = t.split("=")[1] ?? "";
			} else {
				const [v, next] = parseToken(argv, i);
				i = next - 1;
				flags.note = v;
			}
			continue;
		}
	}

	// --to without --from
	if (flags.to && !flags.from) {
		return { ok: false, error: "--to is only valid when --from is provided." };
	}

	const hasLastN = flags.lastN !== null && !Number.isNaN(flags.lastN);
	const hasLast = flags.last != null && flags.last.length > 0;
	const hasFrom = flags.from != null && flags.from.length > 0;
	const lastNAttempted = argv.some(
		(a) => a === "--last-n" || a.startsWith("--last-n="),
	);
	if (
		lastNAttempted &&
		(flags.lastN == null ||
			Number.isNaN(flags.lastN) ||
			!Number.isInteger(flags.lastN) ||
			flags.lastN! < 1)
	) {
		return { ok: false, error: "--last-n must be a positive integer." };
	}

	const nScopes = (hasLastN ? 1 : 0) + (hasLast ? 1 : 0) + (hasFrom ? 1 : 0);
	if (nScopes === 0) {
		return {
			ok: false,
			error: "Provide exactly one scope selector: --last-n, --last, or --from.",
		};
	}
	if (nScopes > 1) {
		return {
			ok: false,
			error:
				"Scope selectors are mutually exclusive. Use only one of --last-n, --last, or --from.",
		};
	}

	if (flags.units && flags.units !== "kg" && flags.units !== "lbs") {
		return { ok: false, error: "--units must be kg or lbs." };
	}
	const units: "kg" | "lbs" = flags.units ?? "lbs";

	// with-bodyweight
	let withBodyweight: number | undefined;
	if (flags.withBodyweight != null) {
		if (!/^\d+$/.test(flags.withBodyweight)) {
			return {
				ok: false,
				error:
					"--with-bodyweight requires a positive integer (example: --with-bodyweight 3).",
			};
		}
		const w = Number.parseInt(flags.withBodyweight, 10);
		if (w < 1) {
			return {
				ok: false,
				error:
					"--with-bodyweight requires a positive integer (example: --with-bodyweight 3).",
			};
		}
		withBodyweight = w;
	}

	// Modes
	if (hasFrom) {
		if (!flags.from || !DATE_RE.test(flags.from)) {
			return { ok: false, error: "--from must be a date YYYY-MM-DD." };
		}
		const from = flags.from;
		const to = flags.to?.length
			? flags.to
			: formatYYYYMMDDInTimeZone(runDate, timeZone);
		if (flags.to && !DATE_RE.test(to)) {
			return { ok: false, error: "--to must be a date YYYY-MM-DD." };
		}
		if (from > to) {
			return {
				ok: false,
				error: "--from must be earlier than or equal to --to.",
			};
		}
		const filename: FilenameTemplate = { kind: "from_to", from, to: to! };
		const runDayForScope = formatYYYYMMDDInTimeZone(runDate, timeZone);
		const scope = flags.to
			? `from_${from}_to_${to}`
			: `from_${from}_to_${runDayForScope}`;
		return {
			ok: true,
			value: {
				mode: "from",
				runDate,
				timeZone,
				dateFrom: from!,
				dateTo: to!,
				scope,
				filename,
				units,
				excludeWarmups: flags.excludeWarmups,
				withBodyweight,
				userNote: flags.note?.length ? flags.note : undefined,
				outputPath: flags.output ?? undefined,
				lastN: undefined,
			},
		};
	}

	if (hasLast) {
		const m = flags.last && LAST_RE.exec(flags.last);
		if (!m) {
			return {
				ok: false,
				error: "--last requires integer+unit: d, w, m, or y (example: 2w).",
			};
		}
		const n = Number.parseInt(m[1]!, 10);
		const u = m[2] as string;
		let dateFrom: string;
		if (u === "d") {
			dateFrom = addDaysYmd(runDay, -n);
		} else if (u === "w") {
			dateFrom = addDaysYmd(runDay, -7 * n);
		} else if (u === "m") {
			dateFrom = addCalendarMonthsYmd(runDay, -n);
		} else if (u === "y") {
			dateFrom = addCalendarYearsYmd(runDay, -n);
		} else {
			return {
				ok: false,
				error: "--last requires integer+unit: d, w, m, or y (example: 2w).",
			};
		}
		const dateTo = runDay;
		return {
			ok: true,
			value: {
				mode: "last_period",
				runDate,
				timeZone,
				dateFrom,
				dateTo,
				scope: `last_${n}${u}`,
				filename: { kind: "last", from: dateFrom, to: dateTo },
				units,
				excludeWarmups: flags.excludeWarmups,
				withBodyweight,
				userNote: flags.note?.length ? flags.note : undefined,
				outputPath: flags.output ?? undefined,
				lastN: undefined,
			},
		};
	}

	// --last-n
	if (hasLastN) {
		if (flags.lastN! < 1 || !Number.isInteger(flags.lastN!)) {
			return { ok: false, error: "--last-n must be a positive integer." };
		}
		return {
			ok: true,
			value: {
				mode: "last_n",
				runDate,
				timeZone,
				dateFrom: runDay,
				dateTo: runDay,
				scope: `last_n_${flags.lastN!}`,
				filename: { kind: "last_n", n: flags.lastN!, runDay },
				units,
				excludeWarmups: flags.excludeWarmups,
				withBodyweight,
				userNote: flags.note?.length ? flags.note : undefined,
				outputPath: flags.output ?? undefined,
				lastN: flags.lastN!,
			},
		};
	}

	return {
		ok: false,
		error: "Provide exactly one scope selector: --last-n, --last, or --from.",
	};
}
