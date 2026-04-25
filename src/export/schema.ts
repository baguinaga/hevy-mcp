/**
 * MVP export document shape. Null is never serialized; this describes logical fields.
 */
export type ExportSet = {
	type: string;
	weight_lbs?: number;
	weight_kg?: number;
	reps?: number | null;
	rpe?: number | null;
	distance_meters?: number | null;
	duration_seconds?: number | null;
	custom_metric?: number | null;
};

export type ExportExercise = {
	name: string;
	notes?: string | null;
	sets: ExportSet[];
};

export type ExportWorkout = {
	title: string;
	description?: string | null;
	start_time: string;
	end_time: string;
	exercises: ExportExercise[];
};

export type ExportContext = {
	generated_at: string;
	scope: string;
	date_from: string;
	date_to: string;
	units: "kg" | "lbs";
	user_note?: string;
};

export type BiometricEntry = {
	date: string;
	weight_lbs?: number;
	weight_kg?: number;
};

export type HevyExportDocument = {
	export_context: ExportContext;
	workouts: ExportWorkout[];
	biometrics?: BiometricEntry[];
};
