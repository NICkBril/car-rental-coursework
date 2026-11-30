import { prisma } from "../lib/prisma.js";

// SELECT 4: усі клієнти за алфавітом
export async function findCustomers(page = 1, pageSize = 5) {
  return prisma.customer.findMany({
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  });
}