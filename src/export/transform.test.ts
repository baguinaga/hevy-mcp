import { describe, expect, it } from "vitest";
import type { Workout } from "../generated/client/types/index.js";
import { buildWorkoutFromApi, omitNullEntries } from "./transform.js";

describe("omitNullEntries", () => {
	it("removes null at every level", () => {
		const o = { a: 1, b: null, c: { d: 2, e: null } };
		expect(omitNullEntries(o)).toEqual({ a: 1, c: { d: 2 } });
	});
});

describe("buildWorkoutFromApi", () => {
	it("omits null description and notes, converts weight to lbs", () => {
		const w = buildWorkoutFromApi(
			{
				title: "T",
				description: null,
				start_time: "2026-04-24T20:00:00Z",
				end_time: "2026-04-24T21:00:00Z",
				exercises: [
					{
						title: "Squat",
						notes: null,
						sets: [{ type: "normal", weight_kg: 100, reps: 5, rpe: null }],
					},
				],
			} as unknown as Workout,
			"lbs",
			false,
		);
		expect(w).toEqual({
			title: "T",
			start_time: "2026-04-24T20:00:00Z",
			end_time: "2026-04-24T21:00:00Z",
			exercises: [
				{
					name: "Squat",
					sets: [
						{
							type: "normal",
							weight_lbs: 220.5,
							reps: 5,
						},
					],
				},
			],
		});
		expect(JSON.stringify(w)).not.toMatch("null");
	});

	it("emits weight_kg when units kg", () => {
		const w = buildWorkoutFromApi(
			{
				title: "T",
				start_time: "2026-04-24T20:00:00Z",
				end_time: "2026-04-24T21:00:00Z",
				exercises: [
					{
						title: "S",
						sets: [{ type: "normal", weight_kg: 80, reps: 3, rpe: 8 }],
					},
				],
			} as unknown as Workout,
			"kg",
			false,
		);
		expect(
			(w.exercises as { sets: { weight_kg?: number }[] }[])[0].sets[0]
				.weight_kg,
		).toBe(80);
	});

	it("includes warmup and normal when onlyNormal is false", () => {
		const w = buildWorkoutFromApi(
			{
				title: "T",
				start_time: "2026-04-24T20:00:00Z",
				end_time: "2026-04-24T21:00:00Z",
				exercises: [
					{
						title: "Bench",
						sets: [
							{ type: "warmup", weight_kg: 40, reps: 10, rpe: null },
							{ type: "normal", weight_kg: 80, reps: 5, rpe: 8 },
						],
					},
				],
			} as unknown as Workout,
			"lbs",
			false,
		);
		expect((w.exercises as { sets: unknown[] }[])[0].sets).toHaveLength(2);
	});

	it("with onlyNormal true, keeps only normal sets", () => {
		const w = buildWorkoutFromApi(
			{
				title: "T",
				start_time: "2026-04-24T20:00:00Z",
				end_time: "2026-04-24T21:00:00Z",
				exercises: [
					{
						title: "Bench",
						sets: [
							{ type: "warmup", weight_kg: 40, reps: 10, rpe: null },
							{ type: "normal", weight_kg: 80, reps: 5, rpe: 8 },
						],
					},
				],
			} as unknown as Workout,
			"lbs",
			true,
		);
		expect((w.exercises as { sets: { type: string }[] }[])[0].sets).toEqual([
			{ type: "normal", weight_lbs: 176.4, reps: 5, rpe: 8 },
		]);
	});
});
