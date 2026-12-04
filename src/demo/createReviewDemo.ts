import "dotenv/config";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../lib/errors.js";
import { createReview } from "../services/reviewService.js";

async function expectError(
  label: string,
  expectedCode: string,
  action: () => Promise<unknown>
) {
  console.log(`\n--- ${label} ---`);
  try {
    await action();
    throw new Error("Unexpected success: no error was thrown");
  } catch (error) {
    if (error instanceof AppError) {
      if (error.code !== expectedCode) {
        throw new Error(`Expected ${expectedCode}, but got ${error.code}`);
      }

      console.log(`Expected error [${error.code}]: ${error.message}`);
    } else {
      throw error;
    }
  }
}


async function main() {
  const completed = await prisma.rental.findFirstOrThrow({
    where: { status: "completed", review: null },
    orderBy: { id: "asc" },
  });
  const active = await prisma.rental.findFirstOrThrow({ where: { status: "active" } });

  console.log(`\n--- Create review for rental ${completed.id} ---`);
  const review = await createReview({
    rentalId: completed.id,
    rating: 5,
    comment: "Great car: fast, clean inside, perfect. Recommend!",
  });
  console.log("Review:", {
    id: review.id,
    rating: review.rating,
    customer: `${review.rental.customer.firstName} ${review.rental.customer.lastName}`,
    car: `${review.rental.car.carModel.brand} ${review.rental.car.carModel.model}`,
  });

  await expectError("Error: second review for the same rental", "REVIEW_ALREADY_EXISTS", () =>
    createReview({ rentalId: completed.id, rating: 4 })
  );
  await expectError("Error: review for an active rental", "RENTAL_NOT_COMPLETED", () =>
    createReview({ rentalId: active.id, rating: 4 })
  );
  await expectError("Error: rating out of range", "INVALID_RATING", () =>
    createReview({ rentalId: completed.id, rating: 6 })
  );
  await expectError("Error: rental does not exist", "RENTAL_NOT_FOUND", () =>
    createReview({ rentalId: 999999, rating: 3 })
  );
}

main()
  .catch((error) => {
    console.error("Demo failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });