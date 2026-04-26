import type {
	PostRoutinesRequestExercise,
	PostRoutinesRequestSet,
	PostRoutinesRequestSetTypeEnumKey,
} from "./generated/client/types/index.js";

/** Matches create-routine / file payload per-set fields (before API mapping). */
export type RoutinePostSetInput = {
	type?: "warmup" | "normal" | "failure" | "dropset";
	weight?: number;
	weightKg?: number;
	reps?: number | null;
	distance?: number;
	distanceMeters?: number;
	duration?: number;
	durationSeconds?: number;
	customMetric?: number;
	repRange?: {
		start?: number | null;
		end?: number | null;
	};
};

export type RoutinePostExerciseInput = {
	exerciseTemplateId?: string;
	exerciseTitle?: string;
	supersetId?: number | null;
	restSeconds?: number;
	notes?: string;
	sets: RoutinePostSetInput[];
};

export const repRangeDisplayWarningText =
	"Note: Hevy's public API stores rep ranges (rep_range), but the Hevy apps may " +
	"not display them because they rely on an internal-only exercise field " +
	"(input_modifier). See https://github.com/chrisdoc/hevy-mcp/issues/261 for " +
	"details/workarounds.";

export function buildRepRange(repRange?: {
	start?: number | null;
	end?: number | null;
}): { start?: number; end?: number } | null {
	if (!repRange) {
		return null;
	}
	const start = repRange.start ?? undefined;
	const end = repRange.end ?? undefined;
	if (start === undefined && end === undefined) {
		return null;
	}
	return { start, end };
}

export function getFixedRepsFromRepRange(
	repRange:
		| {
				start?: number | null;
				end?: number | null;
		  }
		| null
		| undefined,
): number | null {
	if (!repRange) {
		return null;
	}
	const start = repRange.start ?? null;
	const end = repRange.end ?? null;
	if (start === null || end === null) {
		return null;
	}
	if (start !== end) {
		return null;
	}
	return start;
}

export function mapSetInputToPostRoutinesRequestSet(
	set: RoutinePostSetInput,
): PostRoutinesRequestSet {
	const repRange = buildRepRange(set.repRange);
	const fixedReps = getFixedRepsFromRepRange(repRange);
	const reps = typeof set.reps === "number" ? set.reps : fixedReps;
	return {
		type: (set.type ?? "normal") as PostRoutinesRequestSetTypeEnumKey,
		weight_kg: set.weight ?? set.weightKg ?? null,
		reps: reps ?? null,
		distance_meters: set.distance ?? set.distanceMeters ?? null,
		duration_seconds: set.duration ?? set.durationSeconds ?? null,
		custom_metric: set.customMetric ?? null,
		rep_range: repRange,
	};
}

export function mapExerciseInputToPostRoutinesRequestExercise(
	exercise: RoutinePostExerciseInput & { exerciseTemplateId: string },
): {
	body: PostRoutinesRequestExercise;
	usesNonDisplayRepRange: boolean;
} {
	const sets = exercise.sets.map(mapSetInputToPostRoutinesRequestSet);
	let usesNonDisplayRepRange = false;
	if (
		sets.some(
			(s) =>
				s.rep_range != null && getFixedRepsFromRepRange(s.rep_range) === null,
		)
	) {
		usesNonDisplayRepRange = true;
	}
	return {
		body: {
			exercise_template_id: exercise.exerciseTemplateId,
			superset_id: exercise.supersetId ?? null,
			rest_seconds: exercise.restSeconds ?? null,
			notes: exercise.notes ?? null,
			sets,
		},
		usesNonDisplayRepRange,
	};
}

export function anyExerciseUsesNonDisplayRepRange(
	exercises: RoutinePostExerciseInput[],
	resolvedTemplateIds: string[],
): boolean {
	if (resolvedTemplateIds.length !== exercises.length) {
		return false;
	}
	let flag = false;
	for (let i = 0; i < exercises.length; i++) {
		const e = exercises[i]!;
		const r = mapExerciseInputToPostRoutinesRequestExercise({
			...e,
			exerciseTemplateId: resolvedTemplateIds[i]!,
		});
		if (r.usesNonDisplayRepRange) {
			flag = true;
		}
	}
	return flag;
}
