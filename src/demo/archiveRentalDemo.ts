import "dotenv/config";
import { prisma } from "../lib/prisma.js";
import { archiveRental, unarchiveRental } from "../services/rentalService.js";
import { findRentalsByCustomer } from "../repositories/rentalRepository.js";
import { expectError } from "./helpers.js";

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

  await expectError("Error: Re-archiving", "RENTAL_ALREADY_ARCHIVED", () => archiveRental(rental.id));
  await expectError("Error: Archiving an active rental", "RENTAL_NOT_COMPLETED", () => archiveRental(active.id));

  console.log(`\n--- Restoring rental ${rental.id} from archive ---`);
  const restored = await unarchiveRental(rental.id);
  console.log("archivedAt:", restored.archivedAt);
  const restoredList = await findRentalsByCustomer(customerId);
  console.log(`Regular query after unarchiving: ${restoredList.length}`);

  await expectError("Error: Unarchiving a non-archived rental", "RENTAL_NOT_ARCHIVED", () => unarchiveRental(rental.id));
}

main()
  .catch((error) => {
    console.error("Demo failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });