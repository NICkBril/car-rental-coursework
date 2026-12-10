import { describe, it, expect, beforeEach } from "vitest";
import { testPrisma } from "../prisma.js";
import { findAvailableCars } from "../../src/repositories/carRepository.js";
import { searchCarModels } from "../../src/repositories/carModelRepository.js";
import { findCustomers } from "../../src/repositories/customerRepository.js";
import { resetDatabase, createTestBranch, createTestCar } from "../helpers.js";

describe("findAvailableCars", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("returns only available cars of the given branch sorted by daily rate descending", async () => {
    const branchA = await createTestBranch("Branch A");
    const branchB = await createTestBranch("Branch B");

    await createTestCar(branchA.id, { dailyRate: 45 });
    await createTestCar(branchA.id, { dailyRate: 95 });
    await createTestCar(branchA.id, { dailyRate: 70, status: "maintenance" });
    await createTestCar(branchA.id, { dailyRate: 80, status: "rented" });
    await createTestCar(branchB.id, { dailyRate: 983 });

    const cars = await findAvailableCars(branchA.id);

    expect(cars.map((c) => c.carModel.dailyRate.toString())).toEqual(["95", "45"]);
    expect(cars.every((c) => c.branchId === branchA.id)).toBe(true);
  });

  it("splits the result into pages", async () => {
    const branch = await createTestBranch();

    await createTestCar(branch.id, { dailyRate: 60 });
    await createTestCar(branch.id, { dailyRate: 40 });
    await createTestCar(branch.id, { dailyRate: 25 });

    const page1 = await findAvailableCars(branch.id, 1, 2);
    const page2 = await findAvailableCars(branch.id, 2, 2);

    expect(page1.map((c) => c.carModel.dailyRate.toString())).toEqual(["60", "40"]);
    expect(page2.map((c) => c.carModel.dailyRate.toString())).toEqual(["25"]);
  });

  it("returns an empty list for a branch without cars", async () => {
    const branch = await createTestBranch();
    expect(await findAvailableCars(branch.id)).toHaveLength(0);
  });
});

describe("searchCarModels", () => {
  beforeEach(async () => {
    await resetDatabase();

    await testPrisma.carModel.create({
      data: { brand: "Toyota", model: "RAV4", category: "suv", dailyRate: 70 },
    });
    await testPrisma.carModel.create({
      data: { brand: "Toyota", model: "Corolla", category: "economy", dailyRate: 35 },
    });
    await testPrisma.carModel.create({
      data: { brand: "Skoda", model: "Octavia", category: "economy", dailyRate: 40 },
    });
  });

  it("finds models based on a partial brand name, sorted by daily rate in ascending order", async () => {
    const models = await searchCarModels("toyo");

    expect(models.map((m) => m.model)).toEqual(["Corolla", "RAV4"]);
  });

  it("ignores letter case", async () => {
    const models = await searchCarModels("TOYOTA");
    expect(models).toHaveLength(2);
  });

  it("finds models by a part of the model name", async () => {
    const models = await searchCarModels("octa");

    expect(models).toHaveLength(1);
    expect(models[0]!.brand).toBe("Skoda");
  });

  it("returns an empty list if no matches are found", async () => {
    expect(await searchCarModels("tesla")).toHaveLength(0);
  });
});

describe("findCustomers", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  async function createCustomer(firstName: string, lastName: string, email: string) {
    return testPrisma.customer.create({
      data: {
        firstName,
        lastName,
        email,
        phone: "+380000000001",
        city: "Kyiv",
        street: "Test",
        houseNumber: "1",
      },
    });
  }

  it("sorts by last name, then by first name and divides the results into pages", async () => {
    await createCustomer("Ricert", "Frehi", "afi@example.com");
    await createCustomer("Eren", "Yeager", "bse@example.com");
    await createCustomer("Grisha", "Yeager", "cth@example.com");

    const page1 = await findCustomers(1, 2);
    const page2 = await findCustomers(2, 2);

    expect(page1.map((c) => `${c.firstName} ${c.lastName}`)).toEqual([
      "Ricert Frehi",
      "Eren Yeager",
    ]);
    expect(page2.map((c) => `${c.firstName} ${c.lastName}`)).toEqual(["Grisha Yeager"]);
  });
});