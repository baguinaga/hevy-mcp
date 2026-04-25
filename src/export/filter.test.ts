import { describe, expect, it } from "vitest";
import { filterSets } from "./filter.js";

const sets = [
	{ type: "warmup", weight_kg: 20 },
	{ type: "normal", weight_kg: 40 },
	{ type: "failure", weight_kg: 40 },
	{ type: "dropset", weight_kg: 30 },
];

describe("filterSets", () => {
	it("keeps all set types when onlyNormal is false", () => {
		expect(filterSets(sets, false)).toEqual(sets);
	});
	it("keeps only normal when onlyNormal is true", () => {
		expect(filterSets(sets, true)).toEqual([{ type: "normal", weight_kg: 40 }]);
	});
});
