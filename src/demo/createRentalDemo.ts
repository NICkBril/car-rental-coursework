import "dotenv/config";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../lib/errors.js";
import { createRental } from "../services/rentalService.js";

async function main() {
  const customer = await prisma.customer.findFirstOrThrow({ orderBy: { id: "asc" } });

  const car = await prisma.car.findFirstOrThrow({
    where: { status: "available", rentals: { none: { status: { in: ["planned", "active"] } } } },
    orderBy: { id: "asc" },
  });

  const rentalsBefore = await prisma.rental.count();
  const paymentsBefore = await prisma.payment.count();

  console.log("\n--- Rental successfully created ---");
  const rental = await createRental({
    customerId: customer.id,
    carId: car.id,
    returnBranchId: car.branchId,
    startDate: new Date("2026-12-20T10:00:00"),
    endDate: new Date("2026-12-23T10:00:00"),
  });
  console.log("Created rental:", {
    id: rental.id,
    customer: `${rental.customer.firstName} ${rental.customer.lastName}`,
    car: `${rental.car.carModel.brand} ${rental.car.carModel.model}`,
    price: rental.price.toString(),
    status: rental.status,
    payments: rental.payments.map((p) => ({ amount: p.amount.toString(), status: p.status })),
  });

  console.log("\n--- Error: date overlap ---");
  try {
    await createRental({
      customerId: customer.id,
      carId: car.id,
      returnBranchId: car.branchId,
      startDate: new Date("2026-12-21T10:00:00"),
      endDate: new Date("2026-12-24T10:00:00"),
    });
  } catch (error) {
    if (error instanceof AppError) {
      console.log(`Expected error [${error.code}]: ${error.message}`);
    } else {
      throw error;
    }
  }

  console.log("\n--- Error: Non-existent client ---");
  try {
    await createRental({
      customerId: 999999,
      carId: car.id,
      returnBranchId: car.branchId,
      startDate: new Date("2027-01-10T10:00:00"),
      endDate: new Date("2027-01-12T10:00:00"),
    });
  } catch (error) {
    if (error instanceof AppError) {
      console.log(`Expected error [${error.code}]: ${error.message}`);
    } else {
      throw error;
    }
  }


  console.log("\n--- Error: invalid date ---");
  try {
    await createRental({
      customerId: customer.id,
      carId: car.id,
      returnBranchId: car.branchId,
      startDate: new Date("not-a-date"),
      endDate: new Date("2027-02-12T10:00:00"),
    });
  } catch (error) {
    if (error instanceof AppError) {
      console.log(`Expected error [${error.code}]: ${error.message}`);
    } else {
      throw error;
    }
  }

  console.log("\n--- Error: end date before start date ---");
  try {
    await createRental({
      customerId: customer.id,
      carId: car.id,
      returnBranchId: car.branchId,
      startDate: new Date("2027-02-12T10:00:00"),
      endDate: new Date("2027-02-10T10:00:00"),
    });
  } catch (error) {
    if (error instanceof AppError) {
      console.log(`Expected error [${error.code}]: ${error.message}`);
    } else {
      throw error;
    }
  }

  const rentalsAfter = await prisma.rental.count();
  const paymentsAfter = await prisma.payment.count();
  console.log(`\nRentals created: ${rentalsAfter - rentalsBefore}`);
  console.log(`Payments created: ${paymentsAfter - paymentsBefore}`);
}

main()
  .catch((error) => {
    console.error("Demo failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
