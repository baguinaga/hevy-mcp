/**
 * IANA time zone for export date windows (workout `start_time` → calendar day, "today", `--to` default).
 * `HEVY_EXPORT_TZ` overrides; then `TZ` (Node / POSIX); else the host's default IANA zone.
 */
export function getExportTimeZone(env: NodeJS.ProcessEnv): string {
	const k = env.HEVY_EXPORT_TZ ?? env.TZ;
	if (k != null && k.length > 0) {
		return k;
	}
	return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

const formatCache = new Map<string, Intl.DateTimeFormat>();

function formatterForTimeZone(timeZone: string): Intl.DateTimeFormat {
	const hit = formatCache.get(timeZone);
	if (hit) {
		return hit;
	}
	const f = new Intl.DateTimeFormat("en-CA", {
		timeZone,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	});
	formatCache.set(timeZone, f);
	return f;
}

/**
 * YYYY-MM-DD of this instant in the given IANA time zone.
 */
export function formatYYYYMMDDInTimeZone(d: Date, timeZone: string): string {
	return formatterForTimeZone(timeZone).format(d);
}

/**
 * YYYY-MM-DD of this ISO 8601 instant in the given IANA time zone.
 */
export function ymdFromIsoInTimeZone(
	iso: string | undefined,
	timeZone: string,
): string {
	if (!iso) {
		return "";
	}
	return formatYYYYMMDDInTimeZone(new Date(iso), timeZone);
}

function toYmdFromUtcDate(utc: Date): string {
	const y = utc.getUTCFullYear();
	const m = String(utc.getUTCMonth() + 1).padStart(2, "0");
	const day = String(utc.getUTCDate()).padStart(2, "0");
	return `${y}-${m}-${day}`;
}

/**
 * Add calendar days in the Gregorian sense (civil), independent of a zone.
 * Used for `--last Nd` / `Nw` relative to an anchor YMD.
 */
export function addDaysYmd(ymd: string, days: number): string {
	const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
	const dt = new Date(Date.UTC(y, m - 1, d + days));
	return toYmdFromUtcDate(dt);
}

/**
 * Add calendar months to Y-M-D (UTC calendar math, matches prior UTC behavior).
 */
export function addCalendarMonthsYmd(ymd: string, months: number): string {
	const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
	const o = new Date(Date.UTC(y, m - 1, d));
	const day = o.getUTCDate();
	o.setUTCMonth(o.getUTCMonth() + months);
	if (o.getUTCDate() < day) {
		o.setUTCDate(0);
	}
	return toYmdFromUtcDate(o);
}

export function addCalendarYearsYmd(ymd: string, years: number): string {
	return addCalendarMonthsYmd(ymd, years * 12);
}
