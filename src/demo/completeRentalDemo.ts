import "dotenv/config";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../lib/errors.js";
import { completeRental } from "../services/rentalService.js";
import { expectError } from "./helpers.js";

async function main() {
  const activeRentals = await prisma.rental.findMany({
    where: { status: "active" },
    orderBy: { id: "asc" },
  });

  // Оренда, де returnBranch != pickupBranch
  const rental = activeRentals.find((r) => r.pickupBranchId !== r.returnBranchId);
  const other = activeRentals.find((r) => r.id !== rental?.id);
  if (!rental || !other) {
    throw new Error("Run seed at first: 2 active rentals are required");
  }

  const carBefore = await prisma.car.findUniqueOrThrow({ where: { id: rental.carId } });
  console.log("\n--- Rental successfully completed ---");
  console.log("Before:", {
    rentalId: rental.id,
    rentalStatus: rental.status,
    carStatus: carBefore.status,
    carBranchId: carBefore.branchId,
    returnBranchId: rental.returnBranchId,
  });

  const result = await completeRental(rental.id);
  console.log("After:", {
    rentalStatus: result.status,
    carStatus: result.car.status,
    carBranchId: result.car.branchId,
    payments: result.payments.map((p) => p.status),
  });

  await expectError("Error: The rental has already ended", "RENTAL_NOT_ACTIVE", () => completeRental(rental.id));
  await expectError("Error: The rental does not exist", "RENTAL_NOT_FOUND", () =>completeRental(999999));

  // Обробка race conditions
  console.log("\n--- Two attempts to complete the same rental at the same time ---");
  const results = await Promise.allSettled([completeRental(other.id), completeRental(other.id)]);
  results.forEach((r, i) => {
    if (r.status === "fulfilled") {
      console.log(`Attempt ${i + 1}: success`);
    } else if (r.reason instanceof AppError) {
      console.log(`Attempt ${i + 1}: error [${r.reason.code}]`);
    } else {
      throw r.reason;
    }
  });
}

main()
  .catch((error) => {
    console.error("Demo failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });