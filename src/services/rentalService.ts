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

    if (car.status !== "available") {
      throw new AppError("CAR_NOT_AVAILABLE", `Car is not available (status: ${car.status})`
        );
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