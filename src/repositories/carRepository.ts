import { prisma } from "../lib/prisma.js";

// SELECT 1: доступні авто у філії
export async function findAvailableCars(branchId: number, page = 1, pageSize = 5) {
  return prisma.car.findMany({
    where: { branchId, status: "available" },
    include: { carModel: true },
    orderBy: [{ carModel: { dailyRate: "desc" } }, { id: "asc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  });
}