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



// Аналітичний запит 2: топ-3 моделі за доходом у кожній філії видачі.
export async function getTopModelsByBranch(topN = 3) {
  if (!Number.isInteger(topN) || topN < 1) {
    throw new Error("topN must be a positive integer");
  }

  const rows = await prisma.$queryRaw<
    {branch_name: string; brand: string; model: string; rental_count: number; total_revenue: string; revenue_rank: number }[]
  >`
    WITH model_revenue AS (
      SELECT
        b.branch_id,
        b.name AS branch_name,
        cm.car_model_id,
        cm.brand,
        cm.model,
        COUNT(DISTINCT r.rental_id)::int AS rental_count,
        SUM(p.amount) AS total_revenue
      FROM rental r
      JOIN payment p ON p.rental_id = r.rental_id
      JOIN car c ON c.car_id = r.car_id
      JOIN car_model cm ON cm.car_model_id = c.car_model_id
      JOIN branch b ON b.branch_id = r.pickup_branch_id
      WHERE r.status = 'completed'
        AND p.status = 'paid'
      GROUP BY
        b.branch_id,
        b.name,
        cm.car_model_id,
        cm.brand,
        cm.model
    ),
    ranked_models AS (
      SELECT
        branch_id,
        branch_name,
        car_model_id,
        brand,
        model,
        rental_count,
        total_revenue,
        DENSE_RANK() OVER (
          PARTITION BY branch_id
          ORDER BY total_revenue DESC
        ) AS revenue_rank
      FROM model_revenue
    )
    SELECT
      branch_name,
      brand,
      model,
      rental_count,
      total_revenue::text AS total_revenue,
      revenue_rank::int AS revenue_rank
    FROM ranked_models
    WHERE revenue_rank <= ${topN}
    ORDER BY branch_name, revenue_rank, brand, model;
  `;

  return rows;
}