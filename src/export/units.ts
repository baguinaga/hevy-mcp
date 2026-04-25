const LBS_PER_KG = 2.20462;

/**
 * Rounds a lbs value to 1 decimal place.
 */
export function roundLbs(lbs: number): number {
	return Math.round(lbs * 10) / 10;
}

/**
 * API weights are in kg. Converts to lbs and rounds to 1 decimal.
 */
export function weightKgToLbs(kg: number | null | undefined): number {
	if (kg === null || kg === undefined) {
		return roundLbs(0);
	}
	return roundLbs(kg * LBS_PER_KG);
}

/**
 * Produces the numeric value stored under `weight_lbs` or `weight_kg` in output.
 * Returns `null` when the API sent no weight; callers omit the key in output.
 */
export function formatWeightForUnit(
	kg: number | null | undefined,
	unit: "kg" | "lbs",
): number | null {
	if (kg === null || kg === undefined) {
		return null;
	}
	if (unit === "kg") {
		return kg;
	}
	return weightKgToLbs(kg);
}
