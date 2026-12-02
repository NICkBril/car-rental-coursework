
import "dotenv/config";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../lib/errors.js";
import { createRental } from "../services/rentalService.js";

async function main() {
  const customer = await prisma.customer.findFirstOrThrow({
    orderBy: { id: "asc" }
  });
  const branch = await prisma.branch.findFirstOrThrow({
    orderBy: { id: "asc" }
  });

  let zeroModelId: number | undefined;
  let zeroCarId: number | undefined;

  try {
    // Тестова модель із dailyRate = 0 (дозволено CHECK daily_rate >= 0) і авто цієї моделі. Після закінчення вони видаляються.
    const zeroModel = await prisma.carModel.create({
      data: {
        brand: "Test",
        model: "ZeroRate",
        category: "test",
        dailyRate: 0
      },
    });
    zeroModelId = zeroModel.id;

    const zeroCar = await prisma.car.create({
      data: {
        modelId: zeroModel.id,
        branchId: branch.id,
        color: "grey",
      },
    });
    zeroCarId = zeroCar.id;

    const rentalsBefore = await prisma.rental.count();
    const paymentsBefore = await prisma.payment.count();

    console.log("\n--- Rollback test: price = 0, payment amount = 0 violates CHECK (amount > 0) ---");

    let rollbackError: unknown;

    try {
      await createRental({
        customerId: customer.id,
        carId: zeroCar.id,
        returnBranchId: branch.id,
        startDate: new Date("2027-03-01T10:00:00"),
        endDate: new Date("2027-03-03T10:00:00")
      });

      console.log("Unexpected success: no error was thrown");
    } catch (error) {
      rollbackError = error;

      console.log(
        "Error is AppError:",
        error instanceof AppError,
        "(false = expected database error)"
      );

      const message = error instanceof Error ? error.message : String(error);
      console.log("Database error:", message);
    }

    const rentalsAfter = await prisma.rental.count();
    const paymentsAfter = await prisma.payment.count();
    const leftovers = await prisma.rental.count({
      where: { carId: zeroCar.id }
    });

    console.log(`\nRentals:  ${rentalsBefore} -> ${rentalsAfter} (must be equal)`);
    console.log(`Payments: ${paymentsBefore} -> ${paymentsAfter} (must be equal)`);
    console.log(`Rentals left for the test car: ${leftovers} (must be 0)`);

    if (!rollbackError) {
      throw new Error("Rollback test failed: rental creation unexpectedly succeeded");
    }

    if (rollbackError instanceof AppError) {
      throw new Error("Rollback test failed: expected a database error, but got AppError");
    }

    if (
      rentalsBefore !== rentalsAfter ||
      paymentsBefore !== paymentsAfter ||
      leftovers !== 0
    ) {
      throw new Error("Rollback test failed: database records were not rolled back");
    }

    console.log("\nRollback test passed: transaction was rolled back successfully.");
  } finally {
    if (zeroCarId !== undefined) {
      await prisma.payment.deleteMany({
        where: { rental: { carId: zeroCarId } },
      });

      await prisma.rental.deleteMany({
        where: { carId: zeroCarId }
      });

      await prisma.car.delete({
        where: { id: zeroCarId }
      });
    }

    if (zeroModelId !== undefined) {
      await prisma.carModel.delete({
        where: { id: zeroModelId }
      });
    }
  }
}

main()
  .catch((error) => {
    console.error("Demo failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
