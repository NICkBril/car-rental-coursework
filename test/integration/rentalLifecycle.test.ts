import { describe, it, expect, beforeEach } from "vitest";
import { testPrisma } from "../prisma.js";
import { startRental } from "../../src/services/rentalService.js";
import { resetDatabase, createTestBranch, createTestCustomer, createTestCar } from "../helpers.js";

async function expectAppError(action: () => Promise<unknown>, code: string) {
  await expect(action()).rejects.toMatchObject({ name: "AppError", code });
}

type CarStatus = "available" | "rented" | "maintenance" | "unavailable";
type RentalStatus = "planned" | "active" | "completed" | "cancelled";

async function prepare(
  carStatus: CarStatus,
  rentalStatus: RentalStatus,
  startDate: Date = new Date("2025-05-10T10:00:00Z")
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
      endDate: new Date("2027-06-15T10:00:00Z"),
      price: 100,
      status: rentalStatus,
      payments: {
        create: {
          amount: 100,
          paymentDate: new Date("2025-05-10T10:00:00Z"),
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
      new Date("2027-06-01T10:00:00Z")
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