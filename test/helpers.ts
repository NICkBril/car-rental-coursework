import { testPrisma } from "./prisma.js";

export async function resetDatabase() {
  await testPrisma.$executeRaw`
    TRUNCATE TABLE "payment", "review", "rental", "car", "car_model", "branch", "customer"
    RESTART IDENTITY CASCADE
  `;
}

export async function createTestBranch(name = "Test branch") {
  return testPrisma.branch.create({
    data: {
      name,
      phone: "+380000000000",
      city: "Kyiv",
      street: "Test",
      houseNumber: "1",
    },
  });
}

export async function createTestCustomer(email = "hghghg3456@example.com") {
  return testPrisma.customer.create({
    data: {
      firstName: "Test",
      lastName: "Customer",
      email,
      phone: "+380000000001",
      city: "Kyiv",
      street: "Test",
      houseNumber: "1",
    },
  });
}

export async function createTestCar(
  branchId: number,
  options: {
    dailyRate?: number;
    status?: "available" | "rented" | "maintenance" | "unavailable";
  } = {}
) {
  const model = await testPrisma.carModel.create({
    data: {
      brand: "Test",
      model: "Model",
      category: "economy",
      dailyRate: options.dailyRate ?? 50,
    },
  });

  return testPrisma.car.create({
    data: {
      modelId: model.id,
      branchId,
      color: "black",
      status: options.status ?? "available",
    },
  });
}
