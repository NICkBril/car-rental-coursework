import { AppError } from "./errors.js";

const DAY = 24 * 60 * 60 * 1000;

export function validateRentalDates(startDate: Date, endDate: Date) {
  if (!(startDate instanceof Date) || !(endDate instanceof Date) ||
    Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())
  ) {
    throw new AppError("INVALID_DATE_FORMAT", "Start date and end date must be valid dates");
  }

  if (!(endDate > startDate)) {
    throw new AppError("INVALID_DATES", "The end date must be later than the start date");
  }
}

export function calculateRentalDays(startDate: Date, endDate: Date): number {
  return Math.ceil((endDate.getTime() - startDate.getTime()) / DAY);
}

export function validateRating(rating: number) {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new AppError("INVALID_RATING", "Rating must be from 1 to 5");
  }
}