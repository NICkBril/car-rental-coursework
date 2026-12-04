import "dotenv/config";
import { prisma } from "../lib/prisma.js";
import { getMonthlyRevenueByCategory } from "../repositories/analyticsRepository.js";

async function main() {
  console.log("\n1. Monthly revenue by category (revenue > 200):");
  const rows = await getMonthlyRevenueByCategory(200);
  console.table(
    rows.map((r) => ({
      month: r.month.toISOString().slice(0, 7),
      category: r.category,
      rentals: r.rental_count,
      revenue: r.total_revenue,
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