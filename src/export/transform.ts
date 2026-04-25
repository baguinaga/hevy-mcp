import type {
	BodyMeasurement,
	Workout,
} from "../generated/client/types/index.js";
import { filterSets } from "./filter.js";
import type { ExportExercise, ExportSet, ExportWorkout } from "./schema.js";
import { formatWeightForUnit } from "./units.js";

/**
 * Recursively remove keys whose value is `null` or `undefined`. Arrays and nested objects are processed.
 * Must be applied before `JSON.stringify` (and before adding nulls elsewhere).
 */
export function omitNullEntries<T>(value: T): T {
	if (value === null || value === undefined) {
		return value;
	}
	if (Array.isArray(value)) {
		return value.map((v) => omitNullEntries(v)) as T;
	}
	if (typeof value === "object") {
		const o: Record<string, unknown> = {};
		for (const [k, v] of Object.entries(value as object)) {
			if (v === null || v === undefined) {
				continue;
			}
			o[k] = omitNullEntries(v);
		}
		return o as T;
	}
	return value;
}

type ApiSet = NonNullable<
	NonNullable<Workout["exercises"]>[number]["sets"]
>[number];

type ApiEx = NonNullable<Workout["exercises"]>[number];

function buildSetRow(s: ApiSet, units: "kg" | "lbs"): ExportSet {
	const weightKey = units === "kg" ? "weight_kg" : "weight_lbs";
	const wv = formatWeightForUnit(s.weight_kg, units);
	const row: Record<string, unknown> = {
		type: s.type ?? "normal",
	};
	if (wv !== null) {
		row[weightKey] = wv;
	}
	if (s.reps !== null && s.reps !== undefined) {
		row.reps = s.reps;
	}
	if (s.rpe !== null && s.rpe !== undefined) {
		row.rpe = s.rpe;
	}
	if (s.distance_meters !== null && s.distance_meters !== undefined) {
		row.distance_meters = s.distance_meters;
	}
	if (s.duration_seconds !== null && s.duration_seconds !== undefined) {
		row.duration_seconds = s.duration_seconds;
	}
	if (s.custom_metric !== null && s.custom_metric !== undefined) {
		row.custom_metric = s.custom_metric;
	}
	return omitNullEntries(row) as ExportSet;
}

function buildSets(
	sets: ApiSet[] | undefined,
	units: "kg" | "lbs",
	onlyNormal: boolean,
): ExportSet[] {
	const list = filterSets(sets ?? [], onlyNormal);
	return list.map((s) => buildSetRow(s, units));
}

function buildExercise(
	ex: ApiEx,
	units: "kg" | "lbs",
	onlyNormal: boolean,
): ExportExercise {
	const name = ex.title ?? "";
	const sets = buildSets(ex.sets, units, onlyNormal);
	const exRow: Record<string, unknown> = { name, sets };
	if (ex.notes != null && ex.notes.length > 0) {
		exRow.notes = ex.notes;
	}
	return omitNullEntries(exRow) as ExportExercise;
}

/**
 * Transforms a single API workout to the export schema (without top-level null omission wrapper).
 * @param onlyNormal - When true, keep only `normal` sets (same as passing `--exclude-warmups` on the CLI).
 */
export function buildWorkoutFromApi(
	w: Workout,
	units: "kg" | "lbs",
	onlyNormal: boolean,
): ExportWorkout {
	const exercises = (w.exercises ?? []).map((e) =>
		buildExercise(e, units, onlyNormal),
	);
	const o: Record<string, unknown> = {
		title: w.title ?? "",
		start_time: w.start_time ?? "",
		end_time: w.end_time ?? "",
		exercises,
	};
	if (w.description != null && w.description.length > 0) {
		o.description = w.description;
	}
	return omitNullEntries(o) as ExportWorkout;
}

export function buildBiometricEntry(
	b: BodyMeasurement,
	units: "kg" | "lbs",
): Record<string, unknown> {
	const wv = formatWeightForUnit(b.weight_kg, units);
	const row: Record<string, unknown> = { date: b.date };
	if (wv !== null) {
		if (units === "kg") {
			row.weight_kg = wv;
		} else {
			row.weight_lbs = wv;
		}
	}
	return omitNullEntries(row);
}
