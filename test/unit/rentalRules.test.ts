import { describe, it, expect } from "vitest";
import { validateRentalDates, calculateRentalDays, validateRating } from "../../src/lib/rentalRules.js";

describe("calculateRentalDays", () => {
  it("counts full and partial rental days", () => {
    expect(
      calculateRentalDays(new Date("2027-01-10T10:00:00Z"), new Date("2027-01-13T10:00:00Z"))
    ).toBe(3);

    expect(
      calculateRentalDays(new Date("2027-01-10T10:00:00Z"), new Date("2027-01-11T12:00:00Z"))
    ).toBe(2);
  });

  it("counts one hour as one rental day", () => {
    expect(
      calculateRentalDays(new Date("2027-01-10T10:00:00Z"), new Date("2027-01-10T11:00:00Z"))
    ).toBe(1);
  });
});

describe("validateRentalDates", () => {
  const start = new Date("2027-01-10T10:00:00Z");
  const end = new Date("2027-01-12T10:00:00Z");

  it("passes for valid date range", () => {
    expect(() => validateRentalDates(start, end)).not.toThrow();
  });

  it("throws INVALID_DATE_FORMAT for invalid dates", () => {
    expect(() => validateRentalDates(new Date("invalid"), end)).toThrow(
      expect.objectContaining({ code: "INVALID_DATE_FORMAT" })
    );

    expect(() => validateRentalDates(start, new Date("invalid"))).toThrow(
      expect.objectContaining({ code: "INVALID_DATE_FORMAT" })
    );
  });

  it("throws INVALID_DATES for reversed or equal dates", () => {
    expect(() => validateRentalDates(end, start)).toThrow(
      expect.objectContaining({ code: "INVALID_DATES" })
    );

    expect(() => validateRentalDates(start, start)).toThrow(
      expect.objectContaining({ code: "INVALID_DATES" })
    );
  });
});

describe("validateRating", () => {
  it("accepts integer ratings from 1 to 5", () => {
    for (const rating of [1, 2, 3, 4, 5]) {
      expect(() => validateRating(rating)).not.toThrow();
    }
  });

  it("rejects out-of-range or non-integer ratings", () => {
    for (const rating of [0, 6, -1, 2.5, Number.NaN]) {
      expect(() => validateRating(rating)).toThrow(
        expect.objectContaining({ code: "INVALID_RATING" })
      );
    }
  });
});
