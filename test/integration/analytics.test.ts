import { describe, it, expect, beforeEach } from "vitest";
import { testPrisma } from "../prisma.js";
import { getMonthlyRevenueByCategory, getTopModelsByBranch, getCustomerTiers } from "../../src/repositories/analyticsRepository.js";
import { resetDatabase, createTestBranch } from "../helpers.js";

const DAY = 24 * 60 * 60 * 1000;

type RentalStatus = "planned" | "active" | "completed" | "cancelled";
type PaymentStatus = "paid" | "cancelled" | "pending_confirmation";

async function createModelWithCar(brand: string, category: string, branchId: number) {
  const model = await testPrisma.carModel.create({
    data: { brand, model: "X", category, dailyRate: 50 },
  });
  const car = await testPrisma.car.create({
    data: { modelId: model.id, branchId, color: "black" },
  });
  return { model, car };
}

async function createCustomer(firstName: string, email: string) {
  return testPrisma.customer.create({
    data: {
      firstName,
      lastName: "Client",
      email,
      phone: "+380000000001",
      city: "Kyiv",
      street: "Test",
      houseNumber: "1",
    },
  });
}

async function addRental(o: {
  customerId: number;
  carId: number;
  branchId: number;
  status: RentalStatus;
  start: string;
  amount: number;
  paymentStatus: PaymentStatus;
  archived?: boolean;
}) {
  const startDate = new Date(o.start);
  return testPrisma.rental.create({
    data: {
      customerId: o.customerId,
      carId: o.carId,
      pickupBranchId: o.branchId,
      returnBranchId: o.branchId,
      startDate,
      endDate: new Date(startDate.getTime() + 2 * DAY),
      price: o.amount,
      status: o.status,
      archivedAt: o.archived ? new Date("2026-11-01T10:00:00Z") : null,
      payments: {
        create: {
          amount: o.amount,
          paymentDate: startDate,
          status: o.paymentStatus,
        },
      },
    },
  });
}

describe("getMonthlyRevenueByCategory", () => {
  beforeEach(async () => {
    await resetDatabase();
  });


  // Дані:
  // economy, вересень: 100 + 150 + 50 (архівна) = 300, 3 оренди
  // suv, жовтень: 400, 1 оренда
  // не мають потрапити: скасована оренда (500) і оренда з неоплаченим платежем (400)

  async function prepareData() {
    const branch = await createTestBranch();
    const customer = await createCustomer("Test", "test@example.com");
    const economy = await createModelWithCar("Economy", "economy", branch.id);
    const suv = await createModelWithCar("Suv", "suv", branch.id);

    const base = { customerId: customer.id, branchId: branch.id };

    await addRental({ ...base, carId: economy.car.id, status: "completed", start: "2026-09-10T10:00:00Z", amount: 100, paymentStatus: "paid" });
    await addRental({ ...base, carId: economy.car.id, status: "completed", start: "2026-09-20T10:00:00Z", amount: 150, paymentStatus: "paid" });
    await addRental({ ...base, carId: economy.car.id, status: "completed", start: "2026-09-28T10:00:00Z", amount: 50, paymentStatus: "paid", archived: true });

    await addRental({ ...base, carId: suv.car.id, status: "completed", start: "2026-10-05T10:00:00Z", amount: 400, paymentStatus: "paid" });

    await addRental({ ...base, carId: economy.car.id, status: "cancelled", start: "2026-09-25T10:00:00Z", amount: 500, paymentStatus: "cancelled" });
    await addRental({ ...base, carId: economy.car.id, status: "completed", start: "2026-09-26T10:00:00Z", amount: 400, paymentStatus: "pending_confirmation" });
  }

  it("sums only paid payments of completed rentals, including archived ones", async () => {
    await prepareData();

    const rows = await getMonthlyRevenueByCategory(0);

    expect(rows).toHaveLength(2);
    expect(rows[0]!.category).toBe("suv");
    expect(rows[0]!.month.toISOString().slice(0, 7)).toBe("2026-10");
    expect(rows[0]!.rental_count).toBe(1);
    expect(rows[0]!.total_revenue).toBe("400.00");

    expect(rows[1]!.category).toBe("economy");
    expect(rows[1]!.month.toISOString().slice(0, 7)).toBe("2026-09");
    expect(rows[1]!.rental_count).toBe(3);
    expect(rows[1]!.total_revenue).toBe("300.00");
  });

  it("filters groups with HAVING: the revenue must be strictly greater than the limit", async () => {
    await prepareData();

    const rows = await getMonthlyRevenueByCategory(300);

    expect(rows).toHaveLength(1);
    expect(rows[0]!.category).toBe("suv");
  });

  it("returns nothing when there are no completed rentals", async () => {
    expect(await getMonthlyRevenueByCategory(0)).toHaveLength(0);
  });
});

describe("getTopModelsByBranch", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("returns the top models separately for each branch", async () => {
    const branchA = await createTestBranch("Branch A");
    const branchB = await createTestBranch("Branch B");
    const customer = await createCustomer("Test", "test@example.com");

    const m1 = await createModelWithCar("M1", "economy", branchA.id);
    const m2 = await createModelWithCar("M2", "economy", branchA.id);
    const m3 = await createModelWithCar("M3", "economy", branchA.id);
    const m4 = await createModelWithCar("M4", "economy", branchA.id);
    const m5 = await createModelWithCar("M5", "economy", branchB.id);

    const a = { customerId: customer.id, branchId: branchA.id, status: "completed" as const, paymentStatus: "paid" as const };
    const b = { customerId: customer.id, branchId: branchB.id, status: "completed" as const, paymentStatus: "paid" as const };

    await addRental({ ...a, carId: m1.car.id, start: "2026-09-01T10:00:00Z", amount: 300 });
    await addRental({ ...a, carId: m1.car.id, start: "2026-09-10T10:00:00Z", amount: 200 });
    await addRental({ ...a, carId: m2.car.id, start: "2026-09-01T10:00:00Z", amount: 300 });
    await addRental({ ...a, carId: m3.car.id, start: "2026-09-01T10:00:00Z", amount: 200 });
    await addRental({ ...a, carId: m4.car.id, start: "2026-09-01T10:00:00Z", amount: 100 });

    await addRental({ ...b, carId: m5.car.id, start: "2026-09-01T10:00:00Z", amount: 50 });

    const rows = await getTopModelsByBranch(3);

    expect(rows.map((r) => `${r.branch_name}:${r.brand}:${r.revenue_rank}`)).toEqual([
      "Branch A:M1:1",
      "Branch A:M2:2",
      "Branch A:M3:3",
      "Branch B:M5:1",
    ]);
    expect(rows[0]!.rental_count).toBe(2);
    expect(rows[0]!.total_revenue).toBe("500.00");
  });

  it("gives the same rank to models with equal revenue (DENSE_RANK)", async () => {
    const branch = await createTestBranch("Branch A");
    const customer = await createCustomer("Test", "test@example.com");

    const m1 = await createModelWithCar("M1", "economy", branch.id);
    const m2 = await createModelWithCar("M2", "economy", branch.id);
    const m3 = await createModelWithCar("M3", "economy", branch.id);

    const base = { customerId: customer.id, branchId: branch.id, status: "completed" as const, paymentStatus: "paid" as const };

    await addRental({ ...base, carId: m1.car.id, start: "2026-09-01T10:00:00Z", amount: 300 });
    await addRental({ ...base, carId: m2.car.id, start: "2026-09-01T10:00:00Z", amount: 300 });
    await addRental({ ...base, carId: m3.car.id, start: "2026-09-01T10:00:00Z", amount: 100 });

    const rows = await getTopModelsByBranch(1);

    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.revenue_rank === 1)).toBe(true);
  });

  it("rejects an invalid topN", async () => {
    await expect(getTopModelsByBranch(0)).rejects.toThrow();
    await expect(getTopModelsByBranch(1.5)).rejects.toThrow();
  });
});

describe("getCustomerTiers", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("assigns tiers by total spending of completed rentals", async () => {
    const branch = await createTestBranch();
    const { car } = await createModelWithCar("M1", "economy", branch.id);

    const vip = await createCustomer("Vip", "vip@example.com");
    const regular = await createCustomer("Regular", "regular@example.com");
    const newbie = await createCustomer("New", "new@example.com");
    const ghost = await createCustomer("Ghost", "ghost@example.com");

    const base = { carId: car.id, branchId: branch.id, paymentStatus: "paid" as const };

    await addRental({ ...base, customerId: vip.id, status: "completed", start: "2026-09-01T10:00:00Z", amount: 500 });
    await addRental({ ...base, customerId: vip.id, status: "completed", start: "2026-09-10T10:00:00Z", amount: 400 });
    
    await addRental({ ...base, customerId: regular.id, status: "completed", start: "2026-09-01T10:00:00Z", amount: 400 });
    await addRental({ ...base, customerId: regular.id, status: "completed", start: "2026-09-10T10:00:00Z", amount: 300, archived: true });

    await addRental({ ...base, customerId: newbie.id, status: "completed", start: "2026-09-01T10:00:00Z", amount: 699 });
    await addRental({ ...base, customerId: newbie.id, status: "cancelled", start: "2026-09-20T10:00:00Z", amount: 5000 });

    await addRental({ ...base, customerId: ghost.id, status: "cancelled", start: "2026-09-01T10:00:00Z", amount: 100 });

    const rows = await getCustomerTiers();

    expect(rows.map((r) => `${r.customer}:${r.tier}`)).toEqual([
      "Vip Client:VIP",
      "Regular Client:Regular",
      "New Client:New",
    ]);
    expect(rows[0]!.rental_count).toBe(2);
    expect(rows[0]!.total_spent).toBe("900.00");
    expect(rows[0]!.avg_rental_price).toBe("450.00");
  });
});