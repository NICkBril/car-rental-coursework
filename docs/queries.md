# Складні запити

## Запит 1: Щомісячний дохід за категоріями моделей

**Бізнес-питання:** який дохід приносить кожна категорія авто по місяцях?

**Файл:** `src/repositories/analyticsRepository.ts`, функція `getMonthlyRevenueByCategory`

**SQL:**
```sql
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
```

**Пояснення:**
- JOIN чотирьох таблиць: rental, payment, car, car_model
- DATE_TRUNC визначає місяць початку оренди, а GROUP BY групує записи за місяцем і категорією
- SUM обчислює загальний дохід для кожної групи
- COUNT(DISTINCT) рахує унікальні оренди, оскільки одна оренда може мати декілька записів про платежі
- WHERE залишає лише завершені оренди та оплачені платежі
- HAVING відсіює групи, дохід яких не перевищує задане значення
- Архівні оренди враховуються, бо фільтра archived_at немає
- ${minRevenue} — параметр, який задає мінімальний дохід для відображення груп. До результату потрапляють лише групи, у яких загальний дохід більший за це значення

**Приклад виводу:**
```text
1. Monthly revenue by category (revenue > 200):
┌─────────┬───────────┬───────────┬─────────┬───────────┐
│ (index) │ month     │ category  │ rentals │ revenue   │
├─────────┼───────────┼───────────┼─────────┼───────────┤
│ 0       │ '2026-10' │ 'economy' │ 2       │ '415.00'  │
│ 1       │ '2026-10' │ 'premium' │ 3       │ '730.00'  │
│ 2       │ '2026-10' │ 'suv'     │ 4       │ '1075.00' │
│ 3       │ '2026-09' │ 'economy' │ 6       │ '795.00'  │
│ 4       │ '2026-09' │ 'premium' │ 5       │ '2560.00' │
│ 5       │ '2026-09' │ 'suv'     │ 4       │ '885.00'  │
└─────────┴───────────┴───────────┴─────────┴───────────┘
```


## Запит 2: Топ моделей за доходом у кожній філії видачі

**Бізнес-питання:** які моделі найприбутковіші в кожній філії?

**Файл:** `src/repositories/analyticsRepository.ts`, функція `getTopModelsByBranch`

**SQL:**
```sql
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
```

**Пояснення:**
- JOIN об'єднує п'ять таблиць: rental, payment, car, car_model, branch
- CTE model_revenue рахує дохід кожної моделі в кожній філії
- CTE ranked_models використовує DENSE_RANK() для визначення місць моделей за доходом
- PARTITION BY branch_id забезпечує незалежне визначення місць моделей для кожної філії
- Зовнішній запит залишає моделі, місце яких не перевищує значення topN
- Фільтрацію за рангом виконуємо в зовнішньому запиті, оскільки результат віконної функції не можна використовувати у WHERE того самого рівня SELECT
- Оскільки використовується DENSE_RANK(), моделі з однаковим доходом отримують однакове місце, тому кількість результатів для однієї філії може перевищувати значення topN
- ${topN} — параметр, який визначає максимальне місце моделі, до якого вона потрапляє у результат

**Приклад виводу:**
```text
2. Top 3 car models by revenue in pickup branches:
┌─────────┬───────────┬──────────────────┬─────────┬───────────┬──────┐
│ (index) │ branch    │ car              │ rentals │ revenue   │ rank │
├─────────┼───────────┼──────────────────┼─────────┼───────────┼──────┤
│ 0       │ 'Central' │ 'Audi A6'        │ 4       │ '1760.00' │ 1    │
│ 1       │ 'Central' │ 'Toyota Corolla' │ 4       │ '490.00'  │ 2    │
│ 2       │ 'Lvivska' │ 'BMW 3 Series'   │ 4       │ '1530.00' │ 1    │
│ 3       │ 'Lvivska' │ 'Hyundai Tucson' │ 4       │ '910.00'  │ 2    │
│ 4       │ 'North'   │ 'Toyota RAV4'    │ 4       │ '1050.00' │ 1    │
│ 5       │ 'North'   │ 'Skoda Octavia'  │ 4       │ '720.00'  │ 2    │
└─────────┴───────────┴──────────────────┴─────────┴───────────┴──────┘
```


**Додатково до 1-го та 2-го запиту:**
- Параметри запитів передаються з TypeScript-функцій та використовуються в параметризованих SQL-запитах за допомогою Prisma $queryRaw
- У демонстраційному виводі назви деяких колонок скорочено для зручності читання. У другому запиті також поля brand та model об'єднано в одну колонку car
