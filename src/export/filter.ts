type SetLike = { type?: string | null };

/**
 * When `onlyNormal` is true, keep only sets with `type === "normal"` (excludes warm-up,
 * failure, and dropset set types, matching Hevy’s set `type` field).
 * When false, return all sets (default export behavior).
 */
export function filterSets<T extends SetLike>(
	sets: T[],
	onlyNormal: boolean,
): T[] {
	if (!onlyNormal) {
		return sets;
	}
	return sets.filter((s) => s.type === "normal");
}
