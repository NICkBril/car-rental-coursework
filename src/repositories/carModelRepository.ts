import { prisma } from "../lib/prisma.js";

// SELECT 2: пошук моделей за частиною бренду або моделі (аналог LIKE)
export async function searchCarModels(text: string) {
  return prisma.carModel.findMany({
    where: {
      OR: [
        { brand: { contains: text, mode: "insensitive" } },
        { model: { contains: text, mode: "insensitive" } },
      ],
    },
    orderBy: { dailyRate: "asc" },
  });
}