import { prisma } from "../lib/prisma.js";

// SELECT 3: усі оренди клієнта, спочатку найновіші
export async function findRentalsByCustomer(customerId: number) {
  return prisma.rental.findMany({
    where: { customerId, archivedAt: null },
    include: { car: { include: { carModel: true } } },
    orderBy: { startDate: "desc" },
  });
}