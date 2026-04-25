import { describe, expect, it } from "vitest";
import { formatWeightForUnit, roundLbs, weightKgToLbs } from "./units.js";

describe("weightKgToLbs", () => {
	it("converts with factor 2.20462 and rounds to 1 decimal", () => {
		expect(weightKgToLbs(100)).toBe(220.5);
		expect(weightKgToLbs(1)).toBe(2.2);
	});
});

describe("roundLbs", () => {
	it("rounds to 1 decimal", () => {
		expect(roundLbs(194.201)).toBe(194.2);
	});
});

describe("formatWeightForUnit", () => {
	it("returns lbs with 1 decimal for lbs", () => {
		expect(formatWeightForUnit(100, "lbs")).toBe(220.5);
	});
	it("returns kg as-is for kg", () => {
		expect(formatWeightForUnit(100, "kg")).toBe(100);
	});
	it("returns null for missing kg", () => {
		expect(formatWeightForUnit(null, "kg")).toBeNull();
	});
});
