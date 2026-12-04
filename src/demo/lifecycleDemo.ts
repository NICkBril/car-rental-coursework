import "dotenv/config";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../lib/errors.js";
import { createRental, startRental, cancelRental, completeRental } from "../services/rentalService.js";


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
        throw new Error(
          `Expected ${expectedCode}, but got ${error.code}`
        );
      }

      console.log(`Expected error [${error.code}]: ${error.message}`);
    } else {
      throw error;
    }
  }
}


async function main() {
  const customer = await prisma.customer.findFirstOrThrow({ orderBy: { id: "asc" } });

  const car = await prisma.car.findFirstOrThrow({
    where: { status: "available", rentals: { none: { status: { in: ["planned", "active"] } } } },
    orderBy: { id: "asc" },
  });

  const now = Date.now();
  const hour = 60 * 60 * 1000;


  console.log("\n--- Create rental that already began ---");
  const rental = await createRental({
    customerId: customer.id,
    carId: car.id,
    returnBranchId: car.branchId,
    startDate: new Date(now - hour),
    endDate: new Date(now + 48 * hour),
  });
  console.log("Status:", rental.status);

  console.log("\n--- Start rental ---");
  const started = await startRental(rental.id);
  console.log("Rental:", started.status, "| Car:", started.car.status);

  await expectError("Error: start the same rental again", "RENTAL_NOT_PLANNED", () => startRental(rental.id));
  await expectError("Error: cancel an active rental", "RENTAL_NOT_PLANNED", () => cancelRental(rental.id));

  console.log("\n--- Complete rental (returns car to available) ---");
  const completed = await completeRental(rental.id);
  console.log("Rental:", completed.status, "| Car:", completed.car.status);


  console.log("\n--- Create future rental ---");
  const future = await createRental({
    customerId: customer.id,
    carId: car.id,
    returnBranchId: car.branchId,
    startDate: new Date(now + 240 * hour),
    endDate: new Date(now + 288 * hour),
  });

  await expectError("Error: start rental before its start date", "RENTAL_TOO_EARLY", () => startRental(future.id));

  console.log("\n--- Cancel future rental ---");
  const cancelled = await cancelRental(future.id);
  console.log("Rental:", cancelled.status, "| Payments:", cancelled.payments.map((p) => p.status));

  await expectError("Error: cancel again", "RENTAL_NOT_PLANNED", () => cancelRental(future.id));
  await expectError("Error: rental does not exist", "RENTAL_NOT_FOUND", () => startRental(999999));
}

main()
  .catch((error) => {
    console.error("Demo failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });