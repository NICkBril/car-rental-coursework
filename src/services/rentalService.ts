import { prisma } from "../lib/prisma.js";
import { AppError } from "../lib/errors.js";

const DAY = 24 * 60 * 60 * 1000;

export interface CreateRentalInput {
  customerId: number;
  carId: number;
  returnBranchId: number;
  startDate: Date;
  endDate: Date;
}

export async function createRental(input: CreateRentalInput) {
  const { customerId, carId, returnBranchId, startDate, endDate } = input;

  if (!(startDate instanceof Date) || !(endDate instanceof Date) ||
    Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())
  ) {
    throw new AppError("INVALID_DATE_FORMAT", "Start date and end date must be valid dates");
  }

  if (!(endDate > startDate)) {
    throw new AppError("INVALID_DATES", "The end date must be later than the start date");
  }

  return prisma.$transaction(async (tx) => {
    const customer = await tx.customer.findUnique({ where: { id: customerId } });
    if (!customer) {
      throw new AppError("CUSTOMER_NOT_FOUND", "Customer not found");
    }

    await tx.$queryRaw`SELECT car_id FROM car WHERE car_id = ${carId} FOR UPDATE`;

    const car = await tx.car.findUnique({
      where: { id: carId },
      include: { carModel: true },
    });

    if (!car) {
      throw new AppError("CAR_NOT_FOUND", "Car not found");
    }

    if (car.status === "maintenance" || car.status === "unavailable") {
      throw new AppError("CAR_NOT_AVAILABLE", `Car is not available (status: ${car.status})`);
    }


    const returnBranch = await tx.branch.findUnique({ where: { id: returnBranchId } });
    if (!returnBranch) {
      throw new AppError("BRANCH_NOT_FOUND", "Return branch wasn't found");
    }

    const overlapping = await tx.rental.findFirst({
      where: {
        carId,
        status: { in: ["planned", "active"] },
        startDate: { lt: endDate },
        endDate: { gt: startDate },
      },
    });

    if (overlapping) {
      throw new AppError("CAR_BUSY", "The car has already been reserved for those dates");
    }


    const days = Math.ceil((endDate.getTime() - startDate.getTime()) / DAY);
    const price = car.carModel.dailyRate.mul(days);

    return tx.rental.create({
      data: {
        customerId,
        carId,
        pickupBranchId: car.branchId,
        returnBranchId,
        startDate,
        endDate,
        price,
        status: "planned",
        payments: {
          create: {
            amount: price,
            paymentDate: new Date(),
            status: "pending_confirmation",
          },
        },
      },
      include: {
        customer: true,
        car: { include: { carModel: true } },
        pickupBranch: true,
        returnBranch: true,
        payments: true,
      },
    });
  });
}


// UPDATE-сценарій: завершення активної оренди
export async function completeRental(rentalId: number) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT rental_id FROM rental WHERE rental_id = ${rentalId} FOR UPDATE
    `;

    const rental = await tx.rental.findUnique({
      where: { id: rentalId },
    });

    if (!rental) {
      throw new AppError("RENTAL_NOT_FOUND", "Rental not found");
    }

    if (rental.status !== "active") {
      throw new AppError(
        "RENTAL_NOT_ACTIVE",
        `Only active rentals can be completed (current status: ${rental.status})`
      );
    }

    await tx.$queryRaw`
      SELECT car_id FROM car WHERE car_id = ${rental.carId} FOR UPDATE
    `;

    await tx.rental.update({
      where: { id: rentalId },
      data: { status: "completed" },
    });

    await tx.car.update({
      where: { id: rental.carId },
      data: {
        status: "available",
        branchId: rental.returnBranchId,
      },
    });

    await tx.payment.updateMany({
      where: {
        rentalId,
        status: "pending_confirmation",
      },
      data: { status: "paid" },
    });

    return tx.rental.findUniqueOrThrow({
      where: { id: rentalId },
      include: {
        car: true,
        returnBranch: true,
        payments: true,
      },
    });
  });
}

// DELETE-сценарій (soft delete): архівування завершеної оренди
export async function archiveRental(rentalId: number) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT rental_id FROM rental WHERE rental_id = ${rentalId} FOR UPDATE`;

    const rental = await tx.rental.findUnique({ where: { id: rentalId } });
    if (!rental) {
      throw new AppError("RENTAL_NOT_FOUND", "Rental not found");
    }
    if (rental.status !== "completed") {
      throw new AppError(
        "RENTAL_NOT_COMPLETED",
        `Only completed rentals can be archived (current status: ${rental.status})`
      );
    }
    if (rental.archivedAt !== null) {
      throw new AppError("RENTAL_ALREADY_ARCHIVED", "Rental is already archived");
    }

    return tx.rental.update({
      where: { id: rentalId },
      data: { archivedAt: new Date() },
    });
  });
}


// Повернення оренди з архіву
export async function unarchiveRental(rentalId: number) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT rental_id FROM rental WHERE rental_id = ${rentalId} FOR UPDATE`;

    const rental = await tx.rental.findUnique({ where: { id: rentalId } });
    if (!rental) {
      throw new AppError("RENTAL_NOT_FOUND", "Rental not found");
    }
    if (rental.archivedAt === null) {
      throw new AppError("RENTAL_NOT_ARCHIVED", "Rental is not archived");
    }
    if (rental.status !== "completed") {
      throw new AppError("RENTAL_NOT_COMPLETED", "Only completed rentals can be unarchived");
    }

    return tx.rental.update({
      where: { id: rentalId },
      data: { archivedAt: null },
    });
  });
}


// UPDATE-сценарій: початок оренди (planned -> active)
export async function startRental(rentalId: number) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT rental_id FROM rental WHERE rental_id = ${rentalId} FOR UPDATE`;

    const rental = await tx.rental.findUnique({ where: { id: rentalId } });
    if (!rental) {
      throw new AppError("RENTAL_NOT_FOUND", "Rental not found");
    }
    if (rental.status !== "planned") {
      throw new AppError(
        "RENTAL_NOT_PLANNED",
        `Only planned rentals can be started (current status: ${rental.status})`
      );
    }
    if (new Date() < rental.startDate) {
      throw new AppError("RENTAL_TOO_EARLY", "The rental start date has not come yet");
    }


    await tx.$queryRaw`SELECT car_id FROM car WHERE car_id = ${rental.carId} FOR UPDATE`;

    const car = await tx.car.findUniqueOrThrow({ where: { id: rental.carId } });
    if (car.status !== "available") {
      throw new AppError("CAR_NOT_AVAILABLE", `Car is not available (status: ${car.status})`);
    }
    if (car.branchId !== rental.pickupBranchId) {
      throw new AppError(
        "CAR_WRONG_BRANCH",
        "Car is not at the pickup branch"
      );
    }

    await tx.rental.update({
      where: { id: rentalId },
      data: { status: "active" },
    });

    await tx.car.update({
      where: { id: rental.carId },
      data: { status: "rented" },
    });

    return tx.rental.findUniqueOrThrow({
      where: { id: rentalId },
      include: { car: true, customer: true, payments: true },
    });
  });
}


// UPDATE-сценарій: скасування запланованої оренди (planned -> cancelled)
export async function cancelRental(rentalId: number) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT rental_id FROM rental WHERE rental_id = ${rentalId} FOR UPDATE`;

    const rental = await tx.rental.findUnique({ where: { id: rentalId } });
    if (!rental) {
      throw new AppError("RENTAL_NOT_FOUND", "Rental not found");
    }
    if (rental.status !== "planned") {
      throw new AppError(
        "RENTAL_NOT_PLANNED",
        `Only planned rentals can be cancelled (current status: ${rental.status})`
      );
    }

    await tx.rental.update({
      where: { id: rentalId },
      data: { status: "cancelled" },
    });

    // скасування неоплачених 
    await tx.payment.updateMany({
      where: { rentalId, status: "pending_confirmation" },
      data: { status: "cancelled" },
    });

    return tx.rental.findUniqueOrThrow({
      where: { id: rentalId },
      include: { payments: true },
    });
  });
}