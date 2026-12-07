import { describe, it, expect, beforeEach } from "vitest";
import { testPrisma } from "../prisma.js";
import { archiveRental, unarchiveRental } from "../../src/services/rentalService.js";
import { findRentalsByCustomer } from "../../src/repositories/rentalRepository.js";
import { resetDatabase, createTestBranch, createTestCustomer, createTestCar } from "../helpers.js";

async function expectAppError(action: () => Promise<unknown>, code: string) {
  await expect(action()).rejects.toMatchObject({ name: "AppError", code });
}

async function prepare(rentalStatus: "planned" | "active" | "completed" | "cancelled") {
  const branch = await createTestBranch();
  const customer = await createTestCustomer();
  const car = await createTestCar(branch.id);

  const rental = await testPrisma.rental.create({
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

  return { customer, rental };
}

describe("archiveRental", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("archives a completed rental without deleting it", async () => {
    const { rental } = await prepare("completed");

    const result = await archiveRental(rental.id);

    expect(result.archivedAt).not.toBeNull();
    expect(await testPrisma.rental.count()).toBe(1);
  });

  it("rejects archiving a rental that is not completed", async () => {
    const { rental } = await prepare("active");
    await expectAppError(() => archiveRental(rental.id), "RENTAL_NOT_COMPLETED");
  });

  it("rejects archiving an already archived rental", async () => {
    const { rental } = await prepare("completed");
    await archiveRental(rental.id);
    await expectAppError(() => archiveRental(rental.id), "RENTAL_ALREADY_ARCHIVED");
  });

  it("rejects a missing rental", async () => {
    await expectAppError(() => archiveRental(999999), "RENTAL_NOT_FOUND");
  });

  it("excludes archived rentals by default in findRentalsByCustomer", async () => {
    const { customer, rental } = await prepare("completed");
    await archiveRental(rental.id);

    expect(await findRentalsByCustomer(customer.id)).toHaveLength(0);
    expect(await findRentalsByCustomer(customer.id, true)).toHaveLength(1);
  });
});

describe("unarchiveRental", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("restores an archived rental", async () => {
    const { customer, rental } = await prepare("completed");
    await archiveRental(rental.id);

    const result = await unarchiveRental(rental.id);

    expect(result.archivedAt).toBeNull();
    expect(await findRentalsByCustomer(customer.id)).toHaveLength(1);
  });

  it("rejects unarchiving a rental that is not archived", async () => {
    const { rental } = await prepare("completed");
    await expectAppError(() => unarchiveRental(rental.id), "RENTAL_NOT_ARCHIVED");
  });

  it("rejects a missing rental", async () => {
    await expectAppError(() => unarchiveRental(999999), "RENTAL_NOT_FOUND");
  });
});