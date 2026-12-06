import "dotenv/config";
import { prisma } from "../lib/prisma.js";
import { getMonthlyRevenueByCategory, getTopModelsByBranch, getCustomerTiers } from "../repositories/analyticsRepository.js";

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

  console.log("\n2. Top 3 car models by revenue in pickup branches:");
  const top = await getTopModelsByBranch(3);
  console.table(
    top.map((r) => ({
      branch: r.branch_name,
      car: `${r.brand} ${r.model}`,
      rentals: r.rental_count,
      revenue: r.total_revenue,
      rank: r.revenue_rank,
    }))
  );

  console.log("\n3. Customer tiers (completed rentals):");
  const tiers = await getCustomerTiers();
  console.table(
    tiers.map((t) => ({
      customer: t.customer,
      rentals: t.rental_count,
      spent: t.total_spent,
      avg: t.avg_rental_price,
      tier: t.tier,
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