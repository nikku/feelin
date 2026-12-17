import { Temporal } from 'temporal-polyfill';

import { notImplemented } from './utils.js';

/**
 * This module is the single place in the code base that talks to the
 * underlying temporal implementation ({@link Temporal}, provided by
 * `temporal-polyfill`).
 *
 * FEEL temporal values are represented by the wrapper classes
 * {@link FeelDate}, {@link FeelTime}, {@link FeelDateTime} and
 * {@link FeelDuration}. Consumers of the library interact with these
 * wrappers (via `toString()`, component getters and `unwrap()`) rather
 * than with raw `Temporal` objects. This keeps the temporal
 * implementation a swappable internal detail.
 */

/**
 * A fixed reference date used to anchor zoned times and to compute
 * duration totals that require a `relativeTo` (years / months).
 */
const REFERENCE_DATE = Temporal.PlainDate.from('1970-01-01');


// wrapper classes ///////////////////////////////////////////////////

/**
 * A FEEL <date> (e.g. `2020-04-06`).
 */
export class FeelDate {

  /**
   * @internal underlying temporal value
   */
  readonly value: Temporal.PlainDate;

  /**
   * @internal canonical ISO-8601 form; drives both display and
   * structural comparison
   */
  readonly iso: string;

  constructor(value: Temporal.PlainDate) {
    this.value = value;
    this.iso = this.value.toString();

    // the raw Temporal value is an implementation detail; keep it
    // non-enumerable so structural equality and serialization rely on
    // the canonical `iso` string rather than the underlying value
    Object.defineProperty(this, 'value', { enumerable: false });
  }

  get year() { return this.value.year; }
  get month() { return this.value.month; }
  get day() { return this.value.day; }
  get weekday() { return this.value.dayOfWeek; }

  /**
   * Return the underlying `Temporal.PlainDate`.
   *
   * Escape hatch for consumers that need the raw temporal value. The
   * returned type is implementation specific and may change.
   */
  unwrap() : Temporal.PlainDate {
    return this.value;
  }

  toString() : string {
    return this.iso;
  }

  toJSON() : string {
    return this.iso;
  }
}

/**
 * A FEEL <time>, either local (e.g. `10:30:00`) or zoned
 * (e.g. `10:30:00Z`, `10:30:00+05:00`, `10:30:00@Europe/Paris`).
 */
export class FeelTime {

  /**
   * @internal wall-clock time
   */
  readonly value: Temporal.PlainTime;

  /**
   * @internal time zone identifier, `null` for a local time
   */
  readonly zone: string | null;

  /**
   * @internal canonical form (wall-clock plus zone); drives both
   * display and structural comparison
   */
  readonly iso: string;

  constructor(value: Temporal.PlainTime, zone: string | null = null) {
    this.value = value;
    this.zone = zone;
    this.iso = this.value.toString() + (this.zone === null ? '' : zoneSuffix(this.zone));

    // the raw Temporal value is an implementation detail; keep it
    // non-enumerable so structural equality and serialization rely on
    // the canonical `iso` string rather than the underlying value
    Object.defineProperty(this, 'value', { enumerable: false });
  }

  get hour() { return this.value.hour; }
  get minute() { return this.value.minute; }
  get second() { return this.value.second; }
  get timezone() { return this.zone; }

  /**
   * The zone offset as a {@link FeelDuration}, or `null` for a local time.
   */
  get 'time offset'() {
    return this.zone === null ? null : zoneOffset(this);
  }

  /**
   * Return the underlying wall-clock `Temporal.PlainTime`.
   *
   * Escape hatch for consumers that need the raw temporal value. Zone
   * information is available via {@link timezone} / {@link 'time offset'}.
   */
  unwrap() : Temporal.PlainTime {
    return this.value;
  }

  toString() : string {
    return this.iso;
  }

  toJSON() : string {
    return this.iso;
  }
}

/**
 * A FEEL <date and time>, either local (e.g. `2020-04-06T10:30:00`) or
 * zoned (e.g. `...Z`, `...+05:00`, `...@Europe/Paris`).
 */
export class FeelDateTime {

  /**
   * @internal wall-clock date and time
   */
  readonly value: Temporal.PlainDateTime;

  /**
   * @internal time zone identifier, `null` for a local date time
   */
  readonly zone: string | null;

  /**
   * @internal canonical form (wall-clock plus zone); drives both
   * display and structural comparison
   */
  readonly iso: string;

  constructor(value: Temporal.PlainDateTime, zone: string | null = null) {
    this.value = value;
    this.zone = zone;
    this.iso = this.value.toString() + (this.zone === null ? '' : zoneSuffix(this.zone));

    // the raw Temporal value is an implementation detail; keep it
    // non-enumerable so structural equality and serialization rely on
    // the canonical `iso` string rather than the underlying value
    Object.defineProperty(this, 'value', { enumerable: false });
  }

  get year() { return this.value.year; }
  get month() { return this.value.month; }
  get day() { return this.value.day; }
  get hour() { return this.value.hour; }
  get minute() { return this.value.minute; }
  get second() { return this.value.second; }
  get weekday() { return this.value.dayOfWeek; }
  get timezone() { return this.zone; }

  get 'time offset'() {
    return this.zone === null ? null : zoneOffset(this);
  }

  /**
   * Return the underlying wall-clock `Temporal.PlainDateTime`.
   *
   * Escape hatch for consumers that need the raw temporal value. Zone
   * information is available via {@link timezone} / {@link 'time offset'}.
   */
  unwrap() : Temporal.PlainDateTime {
    return this.value;
  }

  toString() : string {
    return this.iso;
  }

  toJSON() : string {
    return this.iso;
  }
}

/**
 * A FEEL <duration>, both `years and months` and `days and time`
 * durations (e.g. `P1Y2M`, `P2DT3H`).
 */
export class FeelDuration {

  /**
   * @internal normalized underlying duration
   */
  readonly value: Temporal.Duration;

  /**
   * @internal whether this is a years and months (rather than a
   * days and time) duration; retained so the category survives even a
   * zero-valued duration (e.g. `P0M` vs `PT0S`)
   */
  readonly yearsMonths: boolean;

  /**
   * @internal category-aware canonical ISO-8601 form; drives both
   * display and structural comparison
   */
  readonly iso: string;

  constructor(value: Temporal.Duration, yearsMonths?: boolean) {
    this.value = normalize(value);
    this.yearsMonths = yearsMonths ?? isYearsMonths(this.value);

    // a zero years and months duration would otherwise stringify as
    // `PT0S`, dropping its category
    this.iso = this.yearsMonths && this.value.sign === 0
      ? 'P0M'
      : this.value.toString();

    // the raw Temporal value is an implementation detail; keep it
    // non-enumerable so structural equality and serialization rely on
    // the category-aware `iso` string rather than the underlying
    // duration, whose years / months totals require a `relativeTo`
    // anchor and are not deep-comparable
    Object.defineProperty(this, 'value', { enumerable: false });
  }

  get years() { return this.yearsMonths ? this.value.years : null; }
  get months() { return this.yearsMonths ? this.value.months : null; }
  get days() { return this.yearsMonths ? null : this.value.days; }
  get hours() { return this.yearsMonths ? null : this.value.hours; }
  get minutes() { return this.yearsMonths ? null : this.value.minutes; }
  get seconds() { return this.yearsMonths ? null : this.value.seconds; }

  /**
   * Return the underlying `Temporal.Duration`.
   *
   * Escape hatch for consumers that need the raw temporal value. The
   * returned type is implementation specific and may change.
   */
  unwrap() : Temporal.Duration {
    return this.value;
  }

  toString() : string {
    return this.iso;
  }

  toJSON() : string {
    return this.iso;
  }
}

/**
 * Any FEEL temporal instant (date, time or date time).
 */
export type FeelTemporal = FeelDate | FeelTime | FeelDateTime;


// type guards ///////////////////////////////////////////////////////

export function isDate(obj) : obj is FeelDate {
  return obj instanceof FeelDate;
}

export function isTime(obj) : obj is FeelTime {
  return obj instanceof FeelTime;
}

export function isDateTime(obj) : obj is FeelDateTime {
  return obj instanceof FeelDateTime;
}

export function isDuration(obj) : obj is FeelDuration {
  return obj instanceof FeelDuration;
}

/**
 * Whether the value is any temporal instant (date, time or date time),
 * i.e. anything but a duration.
 */
export function isTemporal(obj) : obj is FeelTemporal {
  return isDate(obj) || isTime(obj) || isDateTime(obj);
}

/**
 * Whether the temporal value carries a time zone.
 */
export function isZoned(obj) : boolean {
  return (isTime(obj) || isDateTime(obj)) && obj.zone !== null;
}


// zone helpers //////////////////////////////////////////////////////

const Z_SUFFIX_PATTERN = /z$/i;

const OFFSET_SUFFIX_PATTERN = /[+-]\d{2}:\d{2}(:\d{2})?$/;

const OFFSET_ZONE_PATTERN = /^[+-]\d{2}:\d{2}(:\d{2})?$/;

const OFFSET_SECONDS_PATTERN = /^([+-])(\d{2}):(\d{2}):(\d{2})$/;

const FIXED_OFFSET_PATTERN = /^([+-])(\d{2}):(\d{2})(?::(\d{2}))?$/;

const LEAP_SECOND_PATTERN = /^\d{2}:\d{2}:60/;

/**
 * Split a trailing time zone indicator off an ISO date / time string.
 *
 * Recognizes `Z`, numeric offsets (`+HH:MM`) and named zones (`@Zone`).
 * Returns the time zone as a Temporal time zone identifier
 * (`Z` becomes `UTC`).
 */
function splitZone(str: string) : { value: string, zone: string | null } {

  const atIndex = str.indexOf('@');

  if (atIndex !== -1) {
    return {
      value: str.substring(0, atIndex),
      zone: str.substring(atIndex + 1)
    };
  }

  if (Z_SUFFIX_PATTERN.test(str)) {
    return {
      value: str.substring(0, str.length - 1),
      zone: 'UTC'
    };
  }

  const offsetMatch = OFFSET_SUFFIX_PATTERN.exec(str);

  if (offsetMatch) {
    return {
      value: str.substring(0, offsetMatch.index),
      zone: offsetMatch[0]
    };
  }

  return {
    value: str,
    zone: null
  };
}

/**
 * Return the FEEL time zone suffix for a time zone identifier, e.g.
 * `Z`, `+05:00` or `@Europe/Paris`.
 */
function zoneSuffix(zone: string) : string {

  if (zone === 'UTC') {
    return 'Z';
  }

  if (OFFSET_ZONE_PATTERN.test(zone)) {
    return zone;
  }

  return `@${zone}`;
}

/**
 * The offset, in seconds, of a fixed numeric offset zone
 * (`+HH:MM` or `+HH:MM:SS`). Returns `null` for named zones (including
 * `UTC`), which are resolved through Temporal instead.
 *
 * Temporal itself only accepts offset zones to minute precision, so
 * sub-minute offsets are handled through this manual path.
 */
function offsetZoneSeconds(zone: string | null) : number | null {

  if (zone === null) {
    return null;
  }

  const match = OFFSET_SECONDS_PATTERN.exec(zone);

  if (!match) {
    return null;
  }

  const sign = match[1] === '-' ? -1 : 1;

  return sign * (Number(match[2]) * 3600 + Number(match[3]) * 60 + Number(match[4]));
}

/**
 * The offset, in seconds, of a fixed offset zone (`Z` / `UTC`,
 * `+HH:MM` or `+HH:MM:SS`). Returns `null` for named (IANA) zones.
 */
function fixedOffsetSeconds(zone: string) : number | null {

  if (zone === 'UTC') {
    return 0;
  }

  const match = FIXED_OFFSET_PATTERN.exec(zone);

  if (!match) {
    return null;
  }

  const sign = match[1] === '-' ? -1 : 1;

  return sign * (Number(match[2]) * 3600 + Number(match[3]) * 60 + Number(match[4] ?? 0));
}

/**
 * Whether a zone identifier is usable: a known (IANA) zone or a fixed
 * offset within ±24h. Sub-minute offset zones are validated by range,
 * as Temporal rejects them.
 */
const zoneValidity = new Set<string>();

function isValidZone(zone: string | null) : boolean {

  if (zone === null) {
    return true;
  }

  const offsetSeconds = offsetZoneSeconds(zone);

  if (offsetSeconds !== null) {
    return Math.abs(offsetSeconds) < 24 * 3600;
  }

  // cache positive results only: the set of valid zones is bounded in
  // practice, while arbitrary invalid strings must not grow the cache
  if (zoneValidity.has(zone)) {
    return true;
  }

  try {

    // throws for an unknown zone
    new Temporal.PlainDateTime(1970, 1, 1).toZonedDateTime(zone);
  } catch {
    return false;
  }

  zoneValidity.add(zone);

  return true;
}

/**
 * Whether two zone identifiers denote the same zone, for the purpose of
 * strict (`is`) equality: fixed offsets compare by offset (`Z` equals
 * `+00:00`), named zones only by identifier.
 */
export function zoneEquals(a: string | null, b: string | null) : boolean {

  if (a === null || b === null) {
    return a === b;
  }

  const aOffset = fixedOffsetSeconds(a);
  const bOffset = fixedOffsetSeconds(b);

  if (aOffset !== null && bOffset !== null) {
    return aOffset === bOffset;
  }

  return a === b;
}

/**
 * Resolve a zoned temporal to a concrete `Temporal.ZonedDateTime`,
 * anchoring zoned times to {@link REFERENCE_DATE}.
 */
function zonedDateTime(temporal: FeelTime | FeelDateTime) : Temporal.ZonedDateTime {

  if (temporal instanceof FeelTime) {
    return REFERENCE_DATE.toZonedDateTime({
      plainTime: temporal.value,
      timeZone: temporal.zone
    });
  }

  return temporal.value.toZonedDateTime(temporal.zone);
}

/**
 * Return the zone offset of a zoned date time as a {@link FeelDuration}.
 */
function offsetDuration(zdt: Temporal.ZonedDateTime) : FeelDuration {
  return new FeelDuration(Temporal.Duration.from({ nanoseconds: zdt.offsetNanoseconds }));
}

/**
 * Return the zone offset of a zoned temporal as a {@link FeelDuration}.
 *
 * Sub-minute numeric offsets are resolved directly (Temporal only
 * supports offset zones to minute precision); everything else is
 * resolved through {@link zonedDateTime}.
 */
function zoneOffset(temporal: FeelTime | FeelDateTime) : FeelDuration {

  const seconds = offsetZoneSeconds(temporal.zone);

  if (seconds !== null) {
    return new FeelDuration(Temporal.Duration.from({ seconds }), false);
  }

  return offsetDuration(zonedDateTime(temporal));
}


// comparison ////////////////////////////////////////////////////////

/**
 * Convert a temporal value to a comparable number of milliseconds.
 *
 * Wall-clock (zone-less) values are anchored to UTC so they compare
 * consistently among themselves.
 */
export function toComparable(value) : number | null {

  if (isDate(value)) {
    return value.value.toZonedDateTime('UTC').epochMilliseconds;
  }

  if (isTime(value) || isDateTime(value)) {

    const offsetSeconds = offsetZoneSeconds(value.zone);

    // sub-minute offset zone: interpret the wall clock at UTC, then
    // shift by the fixed offset (Temporal rejects such offset zones)
    if (offsetSeconds !== null) {
      const utcEpoch = (value instanceof FeelTime
        ? REFERENCE_DATE.toZonedDateTime({ plainTime: value.value, timeZone: 'UTC' })
        : value.value.toZonedDateTime('UTC')
      ).epochMilliseconds;

      return utcEpoch - offsetSeconds * 1000;
    }

    const zone = value.zone ?? 'UTC';

    return (value instanceof FeelTime
      ? REFERENCE_DATE.toZonedDateTime({ plainTime: value.value, timeZone: zone })
      : value.value.toZonedDateTime(zone)
    ).epochMilliseconds;
  }

  if (isDuration(value)) {
    return value.value.total({ unit: 'millisecond', relativeTo: REFERENCE_DATE });
  }

  return null;
}


// duration //////////////////////////////////////////////////////////

/**
 * Normalize a duration: years / months durations balance into years and
 * months, everything else balances into days and time.
 */
function normalize(d: Temporal.Duration) : Temporal.Duration {

  if (d.years !== 0 || d.months !== 0) {
    return d.round({ largestUnit: 'year', relativeTo: REFERENCE_DATE });
  }

  return d.round({ largestUnit: 'day', relativeTo: REFERENCE_DATE });
}

/**
 * Whether a duration is a years and months duration (rather than a
 * days and time duration). Years and months durations only expose
 * `years` / `months` components; days and time durations only expose
 * `days` / `hours` / `minutes` / `seconds`.
 */
function isYearsMonths(d: Temporal.Duration) : boolean {
  return d.years !== 0 || d.months !== 0;
}

/**
 * Whether two durations are equal, comparing years / months durations by
 * month and days / time durations by second (mirroring FEEL semantics).
 */
export function durationEquals(a: FeelDuration, b: FeelDuration) : boolean {

  const total = (d: FeelDuration, unit) => d.value.total({ unit, relativeTo: REFERENCE_DATE });

  // years and months duration -> compare in months
  if (Math.abs(total(a, 'day')) > 180) {
    return Math.trunc(total(a, 'month') - total(b, 'month')) === 0;
  }

  // days and time duration -> compare in seconds
  return Math.trunc(total(a, 'second') - total(b, 'second')) === 0;
}

// the FEEL duration grammars: a years and months duration
// `P[nY][nM]` or a days and time duration `P[nD][T[nH][nM][nS]]`, each
// with at least one component; a literal combining both is neither
// FEEL duration type. Notably the ISO-8601 week designator (`W`) is not
// part of either (see #105)
const YEARS_MONTHS_DURATION_PATTERN = /^-?P(?=\d)(?:\d+Y)?(?:\d+M)?$/;

const DAYS_TIME_DURATION_PATTERN = /^-?P(?=\d|T\d)(?:\d+D)?(?:T(?=\d)(?:\d+H)?(?:\d+M)?(?:\d+(?:\.\d+)?S)?)?$/;

export function duration(opts: string | number) : FeelDuration | null {

  if (typeof opts === 'number') {
    return new FeelDuration(Temporal.Duration.from({ milliseconds: opts }), false);
  }

  const yearsMonths = YEARS_MONTHS_DURATION_PATTERN.test(opts);

  if (!yearsMonths && !DAYS_TIME_DURATION_PATTERN.test(opts)) {
    return null;
  }

  try {
    return new FeelDuration(Temporal.Duration.from(opts), yearsMonths);
  } catch {
    return null;
  }
}

/**
 * Return the absolute (non-negative) value of a duration.
 */
export function absDuration(d: FeelDuration) : FeelDuration {
  return new FeelDuration(d.value.abs(), d.yearsMonths);
}

/**
 * Whether a duration carries a sub-day (time) component.
 */
function hasTimeComponent(d: FeelDuration) : boolean {
  const { hours, minutes, seconds, milliseconds } = d.value;

  return !!(hours || minutes || seconds || milliseconds);
}


// arithmetic ////////////////////////////////////////////////////////

export function negateDuration(d: FeelDuration) : FeelDuration {
  return new FeelDuration(d.value.negated(), d.yearsMonths);
}

const NANOS_PER_DAY = 86400000000000n;

function durationNanoseconds(d: FeelDuration) : bigint {
  const { days, hours, minutes, seconds, milliseconds, microseconds, nanoseconds } = d.value;

  return BigInt(days) * NANOS_PER_DAY +
    BigInt(hours) * 3600000000000n +
    BigInt(minutes) * 60000000000n +
    BigInt(seconds) * 1000000000n +
    BigInt(milliseconds) * 1000000n +
    BigInt(microseconds) * 1000n +
    BigInt(nanoseconds);
}

function fromDurationNanoseconds(nanoseconds: bigint) : FeelDuration | null {
  const days = Number(nanoseconds / NANOS_PER_DAY);

  if (!Number.isSafeInteger(days)) {
    return null;
  }

  return new FeelDuration(Temporal.Duration.from({
    days,
    nanoseconds: Number(nanoseconds % NANOS_PER_DAY)
  }), false);
}

export function multiplyDuration(d: FeelDuration, factor: number) : FeelDuration | null {
  if (!Number.isFinite(factor)) {
    return null;
  }

  try {
    if (d.yearsMonths) {
      const total = d.value.years * 12 + d.value.months;
      let months = total * factor;

      // Recover whole-month products affected only by floating-point error.
      if (!Number.isInteger(months) && Math.round(months) / total === factor) {
        months = Math.round(months);
      }

      if (!Number.isSafeInteger(months)) {
        return null;
      }

      return new FeelDuration(Temporal.Duration.from({ months }), true);
    }

    const total = durationNanoseconds(d);

    // Scale integer nanoseconds by the factor's decimal form without losing precision.
    const [ coefficient, exponent = '0' ] = String(factor).split('e');
    const [ whole, fraction = '' ] = coefficient.split('.');
    const scale = fraction.length - Number(exponent);
    let result = total * BigInt(whole + fraction);

    if (scale > 0) {
      const divisor = 10n ** BigInt(scale);

      if (result % divisor !== 0n) {
        return null;
      }

      result /= divisor;
    } else {
      result *= 10n ** BigInt(-scale);
    }

    return fromDurationNanoseconds(result);
  } catch (error) {
    if (error instanceof RangeError) {
      return null;
    }

    throw error;
  }
}

/**
 * Divide a duration by a scalar, or compute a ratio between durations
 * of the same FEEL kind.
 */
export function divideDuration(a: FeelDuration, b: FeelDuration | number) : FeelDuration | number | null {
  if (typeof b !== 'number') {
    if (a.yearsMonths !== b.yearsMonths || b.value.sign === 0) {
      return null;
    }

    if (a.yearsMonths) {
      return (a.value.years * 12 + a.value.months) / (b.value.years * 12 + b.value.months);
    }

    return Number(durationNanoseconds(a)) / Number(durationNanoseconds(b));
  }

  if (b === 0 || !Number.isFinite(b)) {
    return null;
  }

  try {
    if (a.yearsMonths) {
      const months = Math.round((a.value.years * 12 + a.value.months) / b);

      return Number.isSafeInteger(months)
        ? new FeelDuration(Temporal.Duration.from({ months: months || 0 }), true)
        : null;
    }

    // Divide in integer nanoseconds, avoiding a rounded floating-point
    // reciprocal (for example, three nanoseconds divided by three).
    const [ coefficient, exponent = '0' ] = String(b).split('e');
    const [ whole, fraction = '' ] = coefficient.split('.');
    const scale = fraction.length - Number(exponent);
    const denominator = BigInt(whole + fraction);
    const total = durationNanoseconds(a);
    const result = scale > 0
      ? total * 10n ** BigInt(scale) / denominator
      : total / (denominator * 10n ** BigInt(-scale));

    return fromDurationNanoseconds(result);
  } catch (error) {
    if (error instanceof RangeError) {
      return null;
    }

    throw error;
  }
}


/**
 * Add (`sign > 0`) or subtract (`sign < 0`) a duration from a temporal
 * instant, returning a new temporal instant.
 *
 * A local <date> combined with a time-bearing duration is promoted to a
 * UTC <date and time> (bare dates are anchored in UTC).
 */
export function addDuration(temporal: FeelTemporal, dur: FeelDuration, sign: number) : FeelTemporal {

  const d = sign < 0 ? dur.value.negated() : dur.value;

  if (isDate(temporal)) {

    if (hasTimeComponent(dur)) {
      return new FeelDateTime(temporal.value.toPlainDateTime().add(d), 'UTC');
    }

    return new FeelDate(temporal.value.add(d));
  }

  if (isTime(temporal)) {

    // times wrap around midnight and keep their zone
    return new FeelTime(temporal.value.add(d), temporal.zone);
  }

  // date time
  if (temporal.zone === null) {
    return new FeelDateTime(temporal.value.add(d), null);
  }

  // a fixed sub-minute offset has no DST, so shifting the wall clock is
  // equivalent (and Temporal rejects such offset zones anyway)
  if (offsetZoneSeconds(temporal.zone) !== null) {
    return new FeelDateTime(temporal.value.add(d), temporal.zone);
  }

  // honor the zone (e.g. DST) for zoned date times
  const shifted = temporal.value.toZonedDateTime(temporal.zone).add(d);

  return new FeelDateTime(shifted.toPlainDateTime(), temporal.zone);
}

/**
 * Subtract two temporal instants, yielding a {@link FeelDuration}.
 */
export function subtractTemporals(a: FeelTemporal, b: FeelTemporal) : FeelDuration {

  if (isTime(a) && isTime(b)) {
    return new FeelDuration(a.value.since(b.value));
  }

  const left = toPlainDateTime(a);
  const right = toPlainDateTime(b);

  return new FeelDuration(left.since(right, { largestUnit: 'day' }));
}

/**
 * Add (`sign > 0`) or subtract (`sign < 0`) two durations of the same
 * kind, returning `null` for a mixed-kind combination.
 *
 * Years / months and days / time durations are distinct FEEL types;
 * combining the two kinds is undefined (mirroring camunda/feel-scala,
 * which has no mixed-kind arithmetic case and yields `null`).
 */
export function addDurations(a: FeelDuration, b: FeelDuration, sign: number) : FeelDuration | null {

  if (a.yearsMonths !== b.yearsMonths) {
    return null;
  }

  const other = sign < 0 ? b.value.negated() : b.value;

  if (a.yearsMonths) {

    // years / months balance calendar-independently (12 months = 1 year),
    // but Temporal requires an anchor to add year / month durations
    const anchor = REFERENCE_DATE.toPlainDateTime();

    const result = anchor.add(a.value).add(other).since(anchor, { largestUnit: 'year' });

    return new FeelDuration(result, true);
  }

  // days / time add directly; days stay 24h units (no calendar balancing,
  // so P20D + P20D is P40D rather than P1M9D)
  return new FeelDuration(a.value.add(other), false);
}

/**
 * The <years and months duration> between two dates.
 */
export function yearsAndMonthsDuration(from: FeelDate, to: FeelDate) : FeelDuration {
  return new FeelDuration(from.value.until(to.value, {
    largestUnit: 'month',
    smallestUnit: 'month',
    roundingMode: 'trunc'
  }), true);
}


// conversions ///////////////////////////////////////////////////////

function toPlainDateTime(temporal: FeelTemporal) : Temporal.PlainDateTime {

  if (isDate(temporal)) {
    return temporal.value.toPlainDateTime();
  }

  if (isDateTime(temporal)) {
    return temporal.value;
  }

  // time
  return REFERENCE_DATE.toPlainDateTime(temporal.value);
}

/**
 * Extract the calendar date of a date time.
 */
export function dateOf(dateTime: FeelDateTime) : FeelDate {
  return new FeelDate(dateTime.value.toPlainDate());
}

/**
 * Extract the time-of-day of a date time, preserving its time zone.
 */
export function timeOf(dateTime: FeelDateTime) : FeelTime {
  return new FeelTime(dateTime.value.toPlainTime(), dateTime.zone);
}

/**
 * The midnight (UTC) time of a date.
 */
export function timeOfDate(_date: FeelDate) : FeelTime {
  return new FeelTime(new Temporal.PlainTime(0, 0, 0), 'UTC');
}

/**
 * Combine a date (or the date part of a date time) with a time into a
 * date time, carrying over the time's zone.
 */
export function combine(date: FeelDate | FeelDateTime, time: FeelTime) : FeelDateTime {

  const datePart = isDate(date) ? date.value : date.value.toPlainDate();

  return new FeelDateTime(datePart.toPlainDateTime(time.value), time.zone);
}


// construction //////////////////////////////////////////////////////

/**
 * Construct a {@link FeelDate} from components, returning `null` for
 * invalid input.
 */
export function dateFrom(year: number, month: number, day: number) : FeelDate | null {
  try {
    return new FeelDate(Temporal.PlainDate.from({ year, month, day }, { overflow: 'reject' }));
  } catch {
    return null;
  }
}

/**
 * Construct a {@link FeelTime} from components, returning `null` for
 * invalid input.
 *
 * An optional `offset` (a days and time duration) sets the time's zone,
 * e.g. `duration("PT5H")` yields a `+05:00` time.
 */
export function timeFrom(hour: number, minute: number, second: number, offset: FeelDuration | null = null) : FeelTime | null {
  try {
    const value = Temporal.PlainTime.from({ hour, minute, second }, { overflow: 'reject' });

    const zone = offset ? offsetZone(offset) : null;

    if (zone !== null) {

      const offsetSeconds = offsetZoneSeconds(zone);

      if (offsetSeconds !== null) {

        // sub-minute offset: validate the range manually, as Temporal
        // rejects offset zones with second precision
        if (Math.abs(offsetSeconds) >= 24 * 3600) {
          return null;
        }
      } else {

        // validate the offset (throws for an out-of-range offset)
        REFERENCE_DATE.toZonedDateTime({ plainTime: value, timeZone: zone });
      }
    }

    return new FeelTime(value, zone);
  } catch {
    return null;
  }
}

/**
 * Convert a days and time duration into a fixed-offset time zone
 * identifier, e.g. `+05:00`, `-01:00` or `+05:30:15`.
 */
function offsetZone(offset: FeelDuration) : string {

  const totalSeconds = Math.trunc(
    offset.value.total({ unit: 'second', relativeTo: REFERENCE_DATE })
  );

  const sign = totalSeconds < 0 ? '-' : '+';
  const abs = Math.abs(totalSeconds);

  const hours = Math.floor(abs / 3600);
  const minutes = Math.floor((abs % 3600) / 60);
  const seconds = abs % 60;

  const pad = (n: number) => String(n).padStart(2, '0');

  const base = `${sign}${pad(hours)}:${pad(minutes)}`;

  return seconds ? `${base}:${pad(seconds)}` : base;
}


// parsing ///////////////////////////////////////////////////////////

/**
 * Parse a FEEL <date> string (`2020-01-01`).
 *
 * Returns `null` if the input is not a valid date.
 */
export function parseDate(str: string) : FeelDate | null {

  if (str.startsWith('-')) {
    throw notImplemented('negative date');
  }

  try {
    return new FeelDate(Temporal.PlainDate.from(str));
  } catch {
    return null;
  }
}

/**
 * Parse a FEEL <time> string (`10:30:00`, `10:30:00Z`,
 * `10:30:00+01:00`, `10:30:00@Europe/Paris`).
 */
export function parseTime(str: string) : FeelTime | null {

  const { value, zone } = splitZone(str);

  // FEEL does not recognize leap seconds
  if (LEAP_SECOND_PATTERN.test(value)) {
    return null;
  }

  try {

    if (!isValidZone(zone)) {
      return null;
    }

    return new FeelTime(Temporal.PlainTime.from(value), zone);
  } catch {
    return null;
  }
}

/**
 * Parse a FEEL <date and time> string (`2020-01-01T10:30:00`,
 * `...Z`, `...@Europe/Paris`).
 */
export function parseDateTime(str: string) : FeelDateTime | null {

  if (str.startsWith('-')) {
    throw notImplemented('negative date');
  }

  const { value: parsedValue, zone } = splitZone(str);

  let value = parsedValue;

  if (!value.includes('T')) {
    value = `${value}T00:00:00`;
  }

  try {

    if (!isValidZone(zone)) {
      return null;
    }

    return new FeelDateTime(Temporal.PlainDateTime.from(value), zone);
  } catch {
    return null;
  }
}


// public factories //////////////////////////////////////////////////

/**
 * Parse a FEEL date-ish string into the most specific temporal value:
 * a plain <date> or, if the string carries a time / zone, a
 * <date and time>.
 */
export function date(str: string) : FeelTemporal | null {

  if (str.includes('T')) {
    return parseDateTime(str);
  }

  return parseDate(str);
}

/**
 * Parse a FEEL <time> string into a {@link FeelTime}.
 */
export function time(str: string) : FeelTime | null {
  return parseTime(str);
}

/**
 * Parse a FEEL <date and time> string into a {@link FeelDateTime}.
 */
export function dateAndTime(str: string) : FeelDateTime | null {
  return parseDateTime(str);
}

/**
 * The current system date and time as a zoned value.
 */
export function now() : FeelDateTime {
  const zdt = Temporal.Now.zonedDateTimeISO();

  return new FeelDateTime(zdt.toPlainDateTime(), zdt.timeZoneId);
}

/**
 * The current system date.
 */
export function today() : FeelDate {
  return new FeelDate(Temporal.Now.plainDateISO());
}


// coercion //////////////////////////////////////////////////////////

/**
 * Coerce a raw temporal value into its FEEL wrapper.
 *
 * Accepts the wrapper types (returned as-is), native `Temporal` values
 * and native `Date` instances. Anything else is returned untouched.
 */
export function toFeel(value) {

  if (isDate(value) || isTime(value) || isDateTime(value) || isDuration(value)) {
    return value;
  }

  if (value instanceof Temporal.PlainDate) {
    return new FeelDate(value);
  }

  if (value instanceof Temporal.PlainTime) {
    return new FeelTime(value);
  }

  if (value instanceof Temporal.PlainDateTime) {
    return new FeelDateTime(value);
  }

  if (value instanceof Temporal.ZonedDateTime) {
    return new FeelDateTime(value.toPlainDateTime(), value.timeZoneId);
  }

  if (value instanceof Temporal.Duration) {
    return new FeelDuration(value);
  }

  if (value instanceof Date) {
    const zdt = Temporal.Instant
      .fromEpochMilliseconds(value.getTime())
      .toZonedDateTimeISO('UTC');

    return new FeelDateTime(zdt.toPlainDateTime(), 'UTC');
  }

  return value;
}
