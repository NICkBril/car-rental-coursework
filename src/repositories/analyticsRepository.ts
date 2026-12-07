import { prisma } from "../lib/prisma.js";

// Аналітичний запит 1: щомісячний дохід за категоріями моделей
export async function getMonthlyRevenueByCategory(minRevenue = 0) {
  const rows = await prisma.$queryRaw<
    {
      category: string; 
      month: Date;
      rental_count: number;
      total_revenue: string;
    }[]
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



// Аналітичний запит 2: топ-3 моделі за доходом у кожній філії видачі
export async function getTopModelsByBranch(topN = 3) {
  if (!Number.isInteger(topN) || topN < 1) {
    throw new Error("topN must be a positive integer");
  }

  const rows = await prisma.$queryRaw<
    { 
      branch_name: string;
      brand: string;
      model: string;
      rental_count: number;
      total_revenue: string;
      revenue_rank: number;
    }[]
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



// Аналітичний запит 3: рівні клієнтів за кількістю завершених оренд і витратами
export async function getCustomerTiers() {
  const rows = await prisma.$queryRaw<
    {
      customer: string;
      rental_count: number;
      total_spent: string;
      avg_rental_price: string;
      first_rental: Date;
      last_rental: Date;
      tier: string;
    }[]
  >`
    WITH customer_stats AS (
      SELECT
        c.customer_id,
        c.first_name || ' ' || c.last_name AS customer,
        COUNT(r.rental_id)::int AS rental_count,
        SUM(r.price) AS total_spent,
        AVG(r.price) AS avg_rental_price,
        MIN(r.start_date) AS first_rental,
        MAX(r.start_date) AS last_rental
      FROM customer c
      JOIN rental r ON r.customer_id = c.customer_id
      WHERE r.status = 'completed'
      GROUP BY c.customer_id, c.first_name, c.last_name
    )
    SELECT
      customer,
      rental_count,
      total_spent::text AS total_spent,
      ROUND(avg_rental_price, 2)::text AS avg_rental_price,
      first_rental,
      last_rental,
      CASE
        WHEN total_spent >= 900 THEN 'VIP'
        WHEN total_spent >= 700 THEN 'Regular'
        ELSE 'New'
      END AS tier
    FROM customer_stats
    ORDER BY customer_stats.total_spent DESC
  `;

  return rows;
}