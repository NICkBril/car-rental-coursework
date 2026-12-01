import { prisma } from "../lib/prisma.js";

// SELECT 3: оренди клієнта, спочатку найновіші.
// За замовчуванням архівні оренди приховані
export async function findRentalsByCustomer(customerId: number, includeArchived = false) {
  const where = includeArchived ? { customerId } : { customerId, archivedAt: null };

  return prisma.rental.findMany({
    where,
    include: { car: { include: { carModel: true } } },
    orderBy: { startDate: "desc" },
  });
}