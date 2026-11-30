
import "dotenv/config";
import { prisma } from "../lib/prisma.js";
import { findAvailableCars } from "../repositories/carRepository.js";
import { searchCarModels } from "../repositories/carModelRepository.js";
import { findRentalsByCustomer } from "../repositories/rentalRepository.js";
import { findCustomers } from "../repositories/customerRepository.js";

async function main() {
  const branch = await prisma.branch.findFirstOrThrow({
    orderBy: { id: "asc" },
  });

  console.log(`\n1. Available cars at the branch "${branch.name}" (page 1):`);
  const cars = await findAvailableCars(branch.id, 1, 5);
  console.table(
    cars.map((c) => ({
      id: c.id,
      brand: c.carModel.brand,
      model: c.carModel.model,
      color: c.color,
      dailyRate: c.carModel.dailyRate.toString(),
    }))
  );

  console.log('\n2. Model search by text "toyota":');
  const models = await searchCarModels("toyota");
  console.table(
    models.map((m) => ({
      id: m.id,
      brand: m.brand,
      model: m.model,
      dailyRate: m.dailyRate.toString()
    }))
  );

  const customers = await findCustomers(1, 3);

  if (customers[0]) {
    const first = customers[0];

    console.log(
      `\n3. Client rentals ${first.firstName} ${first.lastName}:`
    );

    const rentals = await findRentalsByCustomer(first.id);
    console.table(
      rentals.map((r) => ({
        id: r.id,
        car: `${r.car.carModel.brand} ${r.car.carModel.model}`,
        start: r.startDate.toISOString().slice(0, 10),
        status: r.status,
        price: r.price.toString()
      }))
    );
  }

  console.log("\n4. Customers (the first 3, in alphabetical order):");
  console.table(
    customers.map((c) => ({
      id: c.id,
      name: `${c.firstName} ${c.lastName}`,
      email: c.email
    }))
  );
}

main()
  .catch((error) => {
    console.error("Demo failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
