import { describe, it, expect, beforeEach } from "vitest";
import { testPrisma } from "../prisma.js";
import { createReview } from "../../src/services/reviewService.js";
import { resetDatabase, createTestBranch, createTestCustomer, createTestCar } from "../helpers.js";

async function expectAppError(action: () => Promise<unknown>, code: string) {
  await expect(action()).rejects.toMatchObject({ name: "AppError", code });
}

async function prepare(rentalStatus: "planned" | "active" | "completed" | "cancelled") {
  const branch = await createTestBranch();
  const customer = await createTestCustomer();
  const car = await createTestCar(branch.id);

  return testPrisma.rental.create({
    data: {
      customerId: customer.id,
      carId: car.id,
      pickupBranchId: branch.id,
      returnBranchId: branch.id,
      startDate: new Date("2025-05-10T10:00:00Z"),
      endDate: new Date("2025-05-12T10:00:00Z"),
      price: 100,
      status: rentalStatus,
      payments: {
        create: {
          amount: 100,
          paymentDate: new Date("2025-05-10T10:00:00Z"),
          status: "paid",
        },
      },
    },
  });
}

describe("createReview", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("creates a review for a completed rental", async () => {
    const rental = await prepare("completed");

    const review = await createReview({ rentalId: rental.id, rating: 5, comment: "Great" });

    expect(review.rating).toBe(5);
    expect(review.comment).toBe("Great");
    expect(review.rental.id).toBe(rental.id);
  });

  it("allows creating a review without a comment", async () => {
    const rental = await prepare("completed");

    const review = await createReview({ rentalId: rental.id, rating: 3 });

    expect(review.comment).toBeNull();
  });

  it("rejects a second review for the same rental", async () => {
    const rental = await prepare("completed");
    await createReview({ rentalId: rental.id, rating: 5 });

    await expectAppError(
      () => createReview({ rentalId: rental.id, rating: 4 }),
      "REVIEW_ALREADY_EXISTS"
    );
    expect(await testPrisma.review.count()).toBe(1);
  });

  it("rejects a review if rental is not completed", async () => {
    const rental = await prepare("active");

    await expectAppError(
      () => createReview({ rentalId: rental.id, rating: 5 }),
      "RENTAL_NOT_COMPLETED"
    );
    expect(await testPrisma.review.count()).toBe(0);
  });

  it("rejects an invalid rating", async () => {
    const rental = await prepare("completed");

    for (const rating of [0, 6, 3.5]) {
      await expectAppError(
        () => createReview({ rentalId: rental.id, rating }),
        "INVALID_RATING"
      );
    }
    expect(await testPrisma.review.count()).toBe(0);
  });

  it("rejects a missing rental", async () => {
    await expectAppError(
      () => createReview({ rentalId: 999999, rating: 5 }),
      "RENTAL_NOT_FOUND"
    );
  });

  it("creates only one review when two requests come at the same time", async () => {
    const rental = await prepare("completed");

    const results = await Promise.allSettled([
      createReview({ rentalId: rental.id, rating: 5 }),
      createReview({ rentalId: rental.id, rating: 4 }),
    ]);

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    expect(await testPrisma.review.count()).toBe(1);
  });
});