import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import type { ExerciseTemplate } from "./generated/client/types/ExerciseTemplate.js";
import type { RoutineFolder } from "./generated/client/types/RoutineFolder.js";
import {
	anyExerciseUsesNonDisplayRepRange,
	mapExerciseInputToPostRoutinesRequestExercise,
	repRangeDisplayWarningText,
	type RoutinePostExerciseInput,
} from "./routinePostPayload.js";
import { HEVY_API_KEY_REQUIRED_MESSAGE, parseConfig } from "./utils/config.js";
import { createClient, type HevyApiClient } from "./utils/hevyClientKubb.js";

const API_BASE = "https://api.hevyapp.com";

const routineFileSchema = z.object({
	title: z.string().min(1),
	notes: z.string().optional(),
	folderId: z.number().int().nullable().optional(),
	/** When set, resolved against the Hevy API; ignored if `folderId` is set. */
	folderName: z.string().min(1).optional(),
	exercises: z
		.array(
			z.object({
				exerciseTemplateId: z.string().min(1).optional(),
				/** When `exerciseTemplateId` is omitted, resolved to a template by exact title. */
				exerciseTitle: z.string().min(1).optional(),
				supersetId: z.coerce.number().int().nullable().optional(),
				restSeconds: z.coerce.number().int().min(0).optional(),
				notes: z.string().optional(),
				sets: z.array(
					z.object({
						type: z
							.enum(["warmup", "normal", "failure", "dropset"])
							.default("normal"),
						weight: z.coerce.number().optional(),
						weightKg: z.coerce.number().optional(),
						reps: z.number().int().nullable().optional(),
						distance: z.coerce.number().int().optional(),
						distanceMeters: z.coerce.number().int().optional(),
						duration: z.coerce.number().int().optional(),
						durationSeconds: z.coerce.number().int().optional(),
						customMetric: z.coerce.number().optional(),
						repRange: z
							.object({
								start: z.number().int().nullable().optional(),
								end: z.number().int().nullable().optional(),
							})
							.optional(),
					}),
				),
			}),
		)
		.min(1),
});

type RoutineFile = z.infer<typeof routineFileSchema>;

function cliArgs(argv: string[]): string[] {
	if (argv[0] === "node" || argv[0]?.endsWith("node")) {
		return argv.slice(2);
	}
	return argv;
}

function parseCli(argv: string[]):
	| {
			file: string;
			dryRun: boolean;
			help: boolean;
	  }
	| { error: string } {
	const a = argv;
	let file = "";
	let dryRun = false;
	let help = false;
	for (let i = 0; i < a.length; i++) {
		const x = a[i]!;
		if (x === "-h" || x === "--help") {
			help = true;
			continue;
		}
		if (x === "--dry-run" || x === "-n") {
			dryRun = true;
			continue;
		}
		if (x === "--file" || x === "-f") {
			const next = a[i + 1];
			if (next == null || next.startsWith("-")) {
				return { error: "Missing value for --file" };
			}
			file = next;
			i++;
			continue;
		}
		if (!x.startsWith("-") && file === "") {
			file = x;
		}
	}
	if (help) {
		return { file: "", dryRun: false, help: true };
	}
	if (file === "") {
		return {
			error:
				"Usage: hevy-routine-post [--dry-run] <path-to.json>  or  --file <path-to.json>",
		};
	}
	return { file, dryRun, help: false };
}

function printHelp(name: string): void {
	const base = name.includes("/") ? name : "hevy-routine-post";
	console.log(`Read a routine JSON file and create it in Hevy (POST /v1/routines).

Usage:
  ${base} [options] <routine.json>
  ${base} --file <routine.json>

Options:
  -n, --dry-run   Validate and print resolved request; do not call the API
  -h, --help      Show this help

API key: HEVY_API_KEY or --hevy-api-key=KEY (same as hevy-export)

JSON format:
  - title, notes (optional), folderId (optional number or null)
  - folderName (optional string): e.g. "Q2 2026 Periodization" — used when folderId is omitted
  - exercises[]: each needs sets[], and either exerciseTemplateId OR exerciseTitle
  - Set fields align with the MCP "create-routine" tool: weight/weightKg in kg, type, repRange, etc.
`);
}

export async function fetchAllRoutineFolders(
	client: HevyApiClient,
): Promise<RoutineFolder[]> {
	const out: RoutineFolder[] = [];
	let page = 1;
	const pageSize = 10;
	for (;;) {
		const data = await client.getRoutineFolders({ page, pageSize });
		const batch = data.routine_folders ?? [];
		if (batch.length === 0) {
			break;
		}
		out.push(...batch);
		if (batch.length < pageSize) {
			break;
		}
		page++;
	}
	return out;
}

export async function fetchAllExerciseTemplates(
	client: HevyApiClient,
): Promise<ExerciseTemplate[]> {
	const out: ExerciseTemplate[] = [];
	let page = 1;
	const pageSize = 100;
	for (;;) {
		const data = await client.getExerciseTemplates({ page, pageSize });
		const batch = data.exercise_templates ?? [];
		if (batch.length === 0) {
			break;
		}
		out.push(...batch);
		if (batch.length < pageSize) {
			break;
		}
		page++;
	}
	return out;
}

function parseIsoToMs(s: string | undefined): number {
	if (s == null || s.length === 0) {
		return 0;
	}
	const t = Date.parse(s);
	return Number.isNaN(t) ? 0 : t;
}

/**
 * Picks a folder by exact title. If several share the same title, the most recently
 * created one wins (by `created_at`, then `id`).
 */
export function pickRoutineFolderByTitle(
	folders: RoutineFolder[],
	title: string,
): number | null {
	const norm = title.trim();
	const matches = folders.filter(
		(f) => f.title != null && f.title.trim() === norm,
	);
	if (matches.length === 0) {
		return null;
	}
	if (matches.length === 1) {
		return matches[0]!.id ?? null;
	}
	matches.sort((a, b) => {
		const ca = parseIsoToMs(a.created_at);
		const cb = parseIsoToMs(b.created_at);
		if (cb !== ca) {
			return cb - ca;
		}
		return (b.id ?? 0) - (a.id ?? 0);
	});
	return matches[0]!.id ?? null;
}

export function resolveExerciseTemplateId(
	templates: ExerciseTemplate[],
	title: string,
): string {
	const norm = title.trim();
	const matches = templates.filter(
		(t) => t.title != null && t.title.trim() === norm,
	);
	if (matches.length === 0) {
		throw new Error(
			`No exercise template with exact title: ${JSON.stringify(norm)}`,
		);
	}
	if (matches.length > 1) {
		const ids = matches
			.map((m) => m.id)
			.filter((x): x is string => x != null && x.length > 0);
		throw new Error(
			`Ambiguous exercise title ${JSON.stringify(norm)}: multiple templates: ${ids.join(
				", ",
			)}. Set exerciseTemplateId in the file.`,
		);
	}
	const id = matches[0]!.id;
	if (id == null || id.length === 0) {
		throw new Error(
			`Template matched but id missing for: ${JSON.stringify(norm)}`,
		);
	}
	return id;
}

function validateRoutineFileExercises(r: RoutineFile): void {
	for (const ex of r.exercises) {
		const hasId =
			ex.exerciseTemplateId != null && ex.exerciseTemplateId.length > 0;
		const hasTitle =
			ex.exerciseTitle != null && ex.exerciseTitle.trim().length > 0;
		if (hasId === hasTitle) {
			throw new Error(
				"Each exercise must have exactly one of: exerciseTemplateId, exerciseTitle",
			);
		}
	}
}

function buildResolvedExercises(
	file: RoutineFile,
	templates: ExerciseTemplate[],
): {
	templateIds: string[];
	blocks: ReturnType<
		typeof mapExerciseInputToPostRoutinesRequestExercise
	>["body"][];
} {
	validateRoutineFileExercises(file);
	const templateIds: string[] = [];
	const blocks: ReturnType<
		typeof mapExerciseInputToPostRoutinesRequestExercise
	>["body"][] = [];
	for (const ex of file.exercises) {
		let templateId: string;
		if (ex.exerciseTemplateId != null && ex.exerciseTemplateId.length > 0) {
			templateId = ex.exerciseTemplateId;
		} else {
			templateId = resolveExerciseTemplateId(templates, ex.exerciseTitle!);
		}
		templateIds.push(templateId);
		const postEx: RoutinePostExerciseInput & { exerciseTemplateId: string } = {
			exerciseTemplateId: templateId,
			supersetId: ex.supersetId,
			restSeconds: ex.restSeconds,
			notes: ex.notes,
			sets: ex.sets,
		};
		blocks.push(mapExerciseInputToPostRoutinesRequestExercise(postEx).body);
	}
	return { templateIds, blocks };
}

function resolveFolderId(
	file: RoutineFile,
	folders: RoutineFolder[],
): number | null {
	// Explicit `folderId: null` = default "My Routines" folder; do not resolve by name.
	if (file.folderId !== undefined) {
		return file.folderId;
	}
	if (file.folderName != null && file.folderName.trim().length > 0) {
		const id = pickRoutineFolderByTitle(folders, file.folderName);
		if (id == null) {
			throw new Error(
				`No routine folder with exact title: ${JSON.stringify(file.folderName.trim())}`,
			);
		}
		return id;
	}
	return null;
}

export type RunRoutinePostOptions = {
	argv: string[];
	env: NodeJS.ProcessEnv;
	client?: HevyApiClient;
};

export async function runRoutinePost(
	opts: RunRoutinePostOptions,
): Promise<number> {
	const parsed = parseCli(cliArgs(opts.argv));
	if ("error" in parsed) {
		console.error(parsed.error);
		return 1;
	}
	if (parsed.help) {
		const name = opts.argv[1] != null ? opts.argv[1]! : "hevy-routine-post";
		printHelp(name);
		return 0;
	}
	const { apiKey: rawFromConfig } = parseConfig(cliArgs(opts.argv), opts.env);
	const apiKey = rawFromConfig?.trim() ?? "";
	if (apiKey.length === 0) {
		console.error(HEVY_API_KEY_REQUIRED_MESSAGE);
		return 1;
	}

	const filePath = resolve(parsed.file);
	let raw: string;
	try {
		raw = readFileSync(filePath, "utf-8");
	} catch (e) {
		console.error(e instanceof Error ? e.message : String(e));
		return 1;
	}
	let data: unknown;
	try {
		data = JSON.parse(raw) as unknown;
	} catch (e) {
		console.error("Invalid JSON:", e instanceof Error ? e.message : e);
		return 1;
	}
	const fileBody = routineFileSchema.safeParse(data);
	if (!fileBody.success) {
		console.error("Invalid routine file:", fileBody.error.issues);
		return 1;
	}
	const file = fileBody.data;

	const client = opts.client ?? createClient(apiKey, API_BASE);

	try {
		const folders = await fetchAllRoutineFolders(client);
		const folderId = resolveFolderId(file, folders);
		const templates = await fetchAllExerciseTemplates(client);
		const { templateIds, blocks } = buildResolvedExercises(file, templates);

		const usesNonDisplay = anyExerciseUsesNonDisplayRepRange(
			file.exercises,
			templateIds,
		);
		const requestBody = {
			routine: {
				title: file.title,
				folder_id: folderId,
				notes: file.notes ?? "",
				exercises: blocks,
			},
		};

		if (parsed.dryRun) {
			console.log(JSON.stringify(requestBody, null, 2));
			if (usesNonDisplay) {
				console.error(repRangeDisplayWarningText);
			}
			return 0;
		}

		const out = await client.createRoutine(requestBody);
		if (out == null) {
			console.error("API returned no routine body.");
			return 1;
		}
		console.log(JSON.stringify(out, null, 2));
		if (usesNonDisplay) {
			console.error(repRangeDisplayWarningText);
		}
		return 0;
	} catch (e) {
		console.error(e instanceof Error ? e.message : String(e));
		return 1;
	}
}

async function main() {
	const code = await runRoutinePost({ argv: process.argv, env: process.env });
	process.exit(code);
}

if (
	process.argv[1] != null &&
	pathToFileURL(resolve(process.argv[1]!)).href === import.meta.url
) {
	void main();
}
