import "dotenv/config";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../lib/errors.js";
import { archiveRental, unarchiveRental } from "../services/rentalService.js";
import { findRentalsByCustomer } from "../repositories/rentalRepository.js";


// Очікуємо помилку
async function expectError(label: string, action: () => Promise<unknown>) {
  console.log(`\n--- ${label} ---`);
  try {
    await action();
    console.log("Unexpected success: no error was thrown");
  } catch (error) {
    if (error instanceof AppError) {
      console.log(`Expected error [${error.code}]: ${error.message}`);
    } else {
      throw error;
    }
  }
}

async function main() {
  const rental = await prisma.rental.findFirstOrThrow({
    where: { status: "completed", archivedAt: null },
    orderBy: { id: "asc" },
  });
  const active = await prisma.rental.findFirstOrThrow({ where: { status: "active" } });
  const customerId = rental.customerId;

  const before = await findRentalsByCustomer(customerId);
  console.log(`\nCustomer ${customerId} rentals (excluding archived) before archiving: ${before.length}`);

  console.log(`\n--- Archiving rental ${rental.id} ---`);
  const archived = await archiveRental(rental.id);
  console.log("archivedAt:", archived.archivedAt);

  const after = await findRentalsByCustomer(customerId);
  const withArchived = await findRentalsByCustomer(customerId, true);
  console.log(`Regular query: ${after.length} (before ${before.length})`);
  console.log(`Query including archived rentals: ${withArchived.length}`);

  await expectError("Error: Re-archiving", () => archiveRental(rental.id));
  await expectError("Error: Archiving an active rental", () => archiveRental(active.id));

  console.log(`\n--- Restoring rental ${rental.id} from archive ---`);
  const restored = await unarchiveRental(rental.id);
  console.log("archivedAt:", restored.archivedAt);
  const restoredList = await findRentalsByCustomer(customerId);
  console.log(`Regular query after unarchiving: ${restoredList.length}`);

  await expectError("Error: Unarchiving a non-archived rental", () => unarchiveRental(rental.id));
}

main()
  .catch((error) => {
    console.error("Demo failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });