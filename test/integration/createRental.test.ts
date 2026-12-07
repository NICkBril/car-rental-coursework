import { describe, it, expect, beforeEach } from "vitest";
import { testPrisma } from "../prisma.js";
import { createRental } from "../../src/services/rentalService.js";
import { resetDatabase, createTestBranch, createTestCustomer, createTestCar } from "../helpers.js";

async function expectAppError(action: () => Promise<unknown>, code: string) {
  await expect(action()).rejects.toMatchObject({ name: "AppError", code });
}

describe("createRental", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("creates a rental with a pending payment and calculates the price", async () => {
    const branch = await createTestBranch();
    const customer = await createTestCustomer();
    const car = await createTestCar(branch.id, { dailyRate: 50 });

    const rental = await createRental({
      customerId: customer.id,
      carId: car.id,
      returnBranchId: branch.id,
      startDate: new Date("2027-01-10T10:00:00Z"),
      endDate: new Date("2027-01-13T10:00:00Z"),
    });

    expect(rental.status).toBe("planned");
    expect(rental.price.toString()).toBe("150");
    expect(rental.pickupBranchId).toBe(branch.id);
    expect(rental.payments).toHaveLength(1);
    expect(rental.payments[0]!.status).toBe("pending_confirmation");
    expect(rental.payments[0]!.amount.toString()).toBe("150");
  });

  it("rounds an incomplete day up to a full day", async () => {
    const branch = await createTestBranch();
    const customer = await createTestCustomer();
    const car = await createTestCar(branch.id, { dailyRate: 50 });

    const rental = await createRental({
      customerId: customer.id,
      carId: car.id,
      returnBranchId: branch.id,
      startDate: new Date("2027-01-10T10:00:00Z"),
      endDate: new Date("2027-01-11T12:00:00Z"),
    });

    expect(rental.price.toString()).toBe("100");
  });

  it("rejects overlapping dates for the same car", async () => {
    const branch = await createTestBranch();
    const customer = await createTestCustomer();
    const car = await createTestCar(branch.id);

    await createRental({
      customerId: customer.id,
      carId: car.id,
      returnBranchId: branch.id,
      startDate: new Date("2027-01-10T10:00:00Z"),
      endDate: new Date("2027-01-13T10:00:00Z"),
    });

    await expectAppError(
      () =>
        createRental({
          customerId: customer.id,
          carId: car.id,
          returnBranchId: branch.id,
          startDate: new Date("2027-01-12T10:00:00Z"),
          endDate: new Date("2027-01-15T10:00:00Z"),
        }),
      "CAR_BUSY"
    );


    expect(await testPrisma.rental.count()).toBe(1);
    expect(await testPrisma.payment.count()).toBe(1);
  });

  it("allows a booking that starts right when another one ends", async () => {
    const branch = await createTestBranch();
    const customer = await createTestCustomer();
    const car = await createTestCar(branch.id);

    await createRental({
      customerId: customer.id,
      carId: car.id,
      returnBranchId: branch.id,
      startDate: new Date("2027-01-10T10:00:00Z"),
      endDate: new Date("2027-01-13T10:00:00Z"),
    });

    const second = await createRental({
      customerId: customer.id,
      carId: car.id,
      returnBranchId: branch.id,
      startDate: new Date("2027-01-13T10:00:00Z"),
      endDate: new Date("2027-01-15T10:00:00Z"),
    });

    expect(second.status).toBe("planned");
    expect(await testPrisma.rental.count()).toBe(2);
  });

  it("allows booking a rented car for future dates", async () => {
    const branch = await createTestBranch();
    const customer = await createTestCustomer();
    const car = await createTestCar(branch.id, { status: "rented" });

    const rental = await createRental({
      customerId: customer.id,
      carId: car.id,
      returnBranchId: branch.id,
      startDate: new Date("2027-02-01T10:00:00Z"),
      endDate: new Date("2027-02-03T10:00:00Z"),
    });

    expect(rental.status).toBe("planned");
  });

  it("rejects cars in maintenance or unavailable", async () => {
    const branch = await createTestBranch();
    const customer = await createTestCustomer();
    const maintenanceCar = await createTestCar(branch.id, { status: "maintenance" });
    const unavailableCar = await createTestCar(branch.id, { status: "unavailable" });

    for (const car of [maintenanceCar, unavailableCar]) {
      await expectAppError(
        () =>
          createRental({
            customerId: customer.id,
            carId: car.id,
            returnBranchId: branch.id,
            startDate: new Date("2027-01-10T10:00:00Z"),
            endDate: new Date("2027-01-12T10:00:00Z"),
          }),
        "CAR_NOT_AVAILABLE"
      );
    }
  });

  it("rejects a missing customer, car and branch", async () => {
    const branch = await createTestBranch();
    const customer = await createTestCustomer();
    const car = await createTestCar(branch.id);
    const dates = {
      startDate: new Date("2027-01-10T10:00:00Z"),
      endDate: new Date("2027-01-12T10:00:00Z"),
    };

    await expectAppError(
      () => createRental({ customerId: 999999, carId: car.id, returnBranchId: branch.id, ...dates }),
      "CUSTOMER_NOT_FOUND"
    );
    await expectAppError(
      () => createRental({ customerId: customer.id, carId: 999999, returnBranchId: branch.id, ...dates }),
      "CAR_NOT_FOUND"
    );
    await expectAppError(
      () => createRental({ customerId: customer.id, carId: car.id, returnBranchId: 999999, ...dates }),
      "BRANCH_NOT_FOUND"
    );
  });

  it("rejects invalid dates", async () => {
    const branch = await createTestBranch();
    const customer = await createTestCustomer();
    const car = await createTestCar(branch.id);

    await expectAppError(
      () =>
        createRental({
          customerId: customer.id,
          carId: car.id,
          returnBranchId: branch.id,
          startDate: new Date("not-a-date"),
          endDate: new Date("2027-01-12T10:00:00Z"),
        }),
      "INVALID_DATE_FORMAT"
    );
    await expectAppError(
      () =>
        createRental({
          customerId: customer.id,
          carId: car.id,
          returnBranchId: branch.id,
          startDate: new Date("2027-01-12T10:00:00Z"),
          endDate: new Date("2027-01-10T10:00:00Z"),
        }),
      "INVALID_DATES"
    );
  });

  it("rolls back the rental when the payment insert fails", async () => {
    const branch = await createTestBranch();
    const customer = await createTestCustomer();
    const car = await createTestCar(branch.id, { dailyRate: 0 });

    await expect(
      createRental({
        customerId: customer.id,
        carId: car.id,
        returnBranchId: branch.id,
        startDate: new Date("2027-03-01T10:00:00Z"),
        endDate: new Date("2027-03-03T10:00:00Z"),
      })
    ).rejects.toThrow();

    expect(await testPrisma.rental.count()).toBe(0);
    expect(await testPrisma.payment.count()).toBe(0);
  });

  it("creates only one rental when two requests book the same car at once", async () => {
    const branch = await createTestBranch();
    const customer = await createTestCustomer();
    const car = await createTestCar(branch.id);

    const input = {
      customerId: customer.id,
      carId: car.id,
      returnBranchId: branch.id,
      startDate: new Date("2027-04-01T10:00:00Z"),
      endDate: new Date("2027-04-04T10:00:00Z"),
    };

    const results = await Promise.allSettled([createRental(input), createRental(input)]);

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    expect(await testPrisma.rental.count()).toBe(1);
  });
});