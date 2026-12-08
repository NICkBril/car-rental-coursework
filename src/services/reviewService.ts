import { prisma } from "../lib/prisma.js";
import { AppError } from "../lib/errors.js";
import { validateRating } from "../lib/rentalRules.js";

export interface CreateReviewInput {
  rentalId: number;
  rating: number;
  comment?: string;
}

export async function createReview(input: CreateReviewInput) {
  const { rentalId, rating, comment } = input;

  validateRating(rating);

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT rental_id FROM rental WHERE rental_id = ${rentalId} FOR UPDATE`;

    const rental = await tx.rental.findUnique({
      where: { id: rentalId },
      include: { review: true },
    });
    if (!rental) {
      throw new AppError("RENTAL_NOT_FOUND", "Rental not found");
    }
    if (rental.status !== "completed") {
      throw new AppError(
        "RENTAL_NOT_COMPLETED",
        `Review is available for completed rentals (current status: ${rental.status})`
      );
    }
    if (rental.review) {
      throw new AppError("REVIEW_ALREADY_EXISTS", "Review already exists");
    }

    return tx.review.create({
      data: {
        rentalId,
        rating,
        comment: comment ?? null,
      },
      include: {
        rental: { include: { customer: true, car: { include: { carModel: true } } } },
      },
    });
  });
}