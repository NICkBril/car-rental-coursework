import { describe, it, expect, beforeEach } from "vitest";
import { testPrisma } from "../prisma.js";
import { startRental, cancelRental, completeRental } from "../../src/services/rentalService.js";
import { resetDatabase, createTestBranch, createTestCustomer, createTestCar } from "../helpers.js";

const DAY = 24 * 60 * 60 * 1000;

async function expectAppError(action: () => Promise<unknown>, code: string) {
  await expect(action()).rejects.toMatchObject({ name: "AppError", code });
}

type CarStatus = "available" | "rented" | "maintenance" | "unavailable";
type RentalStatus = "planned" | "active" | "completed" | "cancelled";

async function prepare(
  carStatus: CarStatus,
  rentalStatus: RentalStatus,
  startDate: Date = new Date(Date.now() - 30 * DAY)
) {
  const branchA = await createTestBranch("Branch A");
  const branchB = await createTestBranch("Branch B");
  const customer = await createTestCustomer();
  const car = await createTestCar(branchA.id, { status: carStatus });

  const rental = await testPrisma.rental.create({
    data: {
      customerId: customer.id,
      carId: car.id,
      pickupBranchId: branchA.id,
      returnBranchId: branchB.id,
      startDate,
      endDate: new Date(Date.now() + 60 * DAY),
      price: 100,
      status: rentalStatus,
      payments: {
        create: {
          amount: 100,
          paymentDate: new Date(),
          status: "pending_confirmation",
        },
      },
    },
  });

  return { branchA, branchB, car, rental };
}

describe("startRental", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("makes the rental active and the car rented", async () => {
    const { car, rental } = await prepare("available", "planned");

    const result = await startRental(rental.id);

    expect(result.status).toBe("active");
    expect(result.car.status).toBe("rented");
    expect(
      (await testPrisma.car.findUniqueOrThrow({ where: { id: car.id } })).status
    ).toBe("rented");
  });

  it("rejects a rental that has not reached its start date", async () => {
    const { car, rental } = await prepare(
      "available",
      "planned",
      new Date(Date.now() + 30 * DAY)
    );

    await expectAppError(() => startRental(rental.id), "RENTAL_TOO_EARLY");

    expect(
      (await testPrisma.rental.findUniqueOrThrow({ where: { id: rental.id } })).status
    ).toBe("planned");
    expect(
      (await testPrisma.car.findUniqueOrThrow({ where: { id: car.id } })).status
    ).toBe("available");
  });

  it("rejects a rental that is not planned", async () => {
    const { rental } = await prepare("rented", "active");
    await expectAppError(() => startRental(rental.id), "RENTAL_NOT_PLANNED");
  });

  it("rejects when the car is not available", async () => {
    const { rental } = await prepare("rented", "planned");
    await expectAppError(() => startRental(rental.id), "CAR_NOT_AVAILABLE");
  });

  it("rejects when the car is not at the pickup branch", async () => {
    const { branchB, car, rental } = await prepare("available", "planned");
    await testPrisma.car.update({ where: { id: car.id }, data: { branchId: branchB.id } });

    await expectAppError(() => startRental(rental.id), "CAR_WRONG_BRANCH");
  });

  it("rejects a missing rental", async () => {
    await expectAppError(() => startRental(999999), "RENTAL_NOT_FOUND");
  });
});

describe("cancelRental", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("cancels the rental and its pending payments", async () => {
    const { rental } = await prepare("available", "planned");

    const result = await cancelRental(rental.id);

    expect(result.status).toBe("cancelled");
    expect(result.payments).toHaveLength(1);
    expect(result.payments[0]!.status).toBe("cancelled");
  });

  it("rejects an active rental", async () => {
    const { rental } = await prepare("rented", "active");
    await expectAppError(() => cancelRental(rental.id), "RENTAL_NOT_PLANNED");
  });

  it("rejects an already cancelled rental", async () => {
    const { rental } = await prepare("available", "planned");
    await cancelRental(rental.id);
    await expectAppError(() => cancelRental(rental.id), "RENTAL_NOT_PLANNED");
  });

  it("rejects a missing rental", async () => {
    await expectAppError(() => cancelRental(999999), "RENTAL_NOT_FOUND");
  });
});

describe("completeRental", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("completes the rental, moves the car to the return branch and confirms payments", async () => {
    const { branchB, car, rental } = await prepare("rented", "active");

    const result = await completeRental(rental.id);

    expect(result.status).toBe("completed");
    expect(result.payments[0]!.status).toBe("paid");

    const carAfter = await testPrisma.car.findUniqueOrThrow({ where: { id: car.id } });
    expect(carAfter.status).toBe("available");
    expect(carAfter.branchId).toBe(branchB.id);
  });

  it("rejects a rental that is not active", async () => {
    const { rental } = await prepare("available", "planned");
    await expectAppError(() => completeRental(rental.id), "RENTAL_NOT_ACTIVE");
  });

  it("rejects a missing rental", async () => {
    await expectAppError(() => completeRental(999999), "RENTAL_NOT_FOUND");
  });

  it("completes the rental only once when called twice at the same time", async () => {
    const { car, rental } = await prepare("rented", "active");

    const results = await Promise.allSettled([
      completeRental(rental.id),
      completeRental(rental.id),
    ]);

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);

    const rentalAfter = await testPrisma.rental.findUniqueOrThrow({ where: { id: rental.id } });
    expect(rentalAfter.status).toBe("completed");

    const paidCount = await testPrisma.payment.count({
      where: { rentalId: rental.id, status: "paid" },
    });
    expect(paidCount).toBe(1);

    const carAfter = await testPrisma.car.findUniqueOrThrow({ where: { id: car.id } });
    expect(carAfter.status).toBe("available");
  });
});