import { describe, expect, it } from "vitest";
import {
	pickRoutineFolderByTitle,
	resolveExerciseTemplateId,
} from "./hevy-routine-post.js";

describe("pickRoutineFolderByTitle", () => {
	it("returns the only matching folder id", () => {
		const id = pickRoutineFolderByTitle(
			[
				{ id: 1, title: "Other" },
				{ id: 2, title: "Q2 2026 Periodization" },
			],
			"Q2 2026 Periodization",
		);
		expect(id).toBe(2);
	});

	it("picks the most recently created when titles collide", () => {
		const id = pickRoutineFolderByTitle(
			[
				{
					id: 1,
					title: "Dup",
					created_at: "2025-01-01T00:00:00Z",
				},
				{
					id: 2,
					title: "Dup",
					created_at: "2026-04-26T12:00:00Z",
				},
			],
			"Dup",
		);
		expect(id).toBe(2);
	});

	it("returns null when missing", () => {
		expect(pickRoutineFolderByTitle([], "Nope")).toBeNull();
	});
});

describe("resolveExerciseTemplateId", () => {
	it("resolves a unique title", () => {
		const id = resolveExerciseTemplateId(
			[
				{ id: "A", title: "Squat (Barbell)" },
				{ id: "B", title: "Leg Press (Machine)" },
			],
			"Leg Press (Machine)",
		);
		expect(id).toBe("B");
	});

	it("throws when no match", () => {
		expect(() =>
			resolveExerciseTemplateId([{ id: "A", title: "A" }], "B"),
		).toThrow(/No exercise template/);
	});

	it("throws when ambiguous", () => {
		expect(() =>
			resolveExerciseTemplateId(
				[
					{ id: "x1", title: "Same" },
					{ id: "x2", title: "Same" },
				],
				"Same",
			),
		).toThrow(/Ambiguous/);
	});
});
