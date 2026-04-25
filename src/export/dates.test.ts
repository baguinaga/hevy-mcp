import { describe, expect, it } from "vitest";
import { addDaysYmd, ymdFromIsoInTimeZone } from "./dates.js";

describe("ymdFromIsoInTimeZone", () => {
	it("uses the zone calendar, not only UTC, for a US evening", () => {
		expect(
			ymdFromIsoInTimeZone("2026-04-25T20:00:00-04:00", "America/New_York"),
		).toBe("2026-04-25");
		expect(ymdFromIsoInTimeZone("2026-04-25T20:00:00-04:00", "UTC")).toBe(
			"2026-04-26",
		);
	});
});

describe("addDaysYmd", () => {
	it("adds days on the civil calendar", () => {
		expect(addDaysYmd("2026-04-25", -14)).toBe("2026-04-11");
		expect(addDaysYmd("2026-04-25", -28)).toBe("2026-03-28");
	});
});
