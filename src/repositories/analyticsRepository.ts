import { prisma } from "../lib/prisma.js";

// Аналітичний запит 1: щомісячний дохід за категоріями моделей
export async function getMonthlyRevenueByCategory(minRevenue = 0) {
  const rows = await prisma.$queryRaw<
    { category: string; month: Date; rental_count: number; total_revenue: string }[]
  >`
    SELECT
      cm.category,
      DATE_TRUNC('month', r.start_date) AS month,
      COUNT(DISTINCT r.rental_id)::int AS rental_count,
      SUM(p.amount)::text AS total_revenue
    FROM rental r
    JOIN payment p ON p.rental_id = r.rental_id
    JOIN car c ON c.car_id = r.car_id
    JOIN car_model cm ON cm.car_model_id = c.car_model_id
    WHERE r.status = 'completed'
      AND p.status = 'paid'
    GROUP BY cm.category, DATE_TRUNC('month', r.start_date)
    HAVING SUM(p.amount) > ${minRevenue}
    ORDER BY month DESC, cm.category ASC
  `;
  
  return rows;
}