import "dotenv/config";
import { prisma } from "../src/lib/prisma.js";

const DAY = 24 * 60 * 60 * 1000;
const addDays = (date: Date, days: number) => new Date(date.getTime() + days * DAY);

async function main() {
  await prisma.$executeRaw`
    TRUNCATE TABLE "payment", "review", "rental", "car", "car_model", "branch", "customer"
    RESTART IDENTITY CASCADE
  `;


  const branches = await Promise.all([
    prisma.branch.create({
      data: { name: "Central", phone: "+380661110001", city: "Kyiv", street: "Khreshchatyk", houseNumber: "10" },
    }),
    prisma.branch.create({
      data: { name: "North", phone: "+380501110002", city: "Kyiv", street: "Beresteiskyi Avenue", houseNumber: "1" },
    }),
    prisma.branch.create({
      data: { name: "Lvivska", phone: "+380441110003", city: "Lviv", street: "Saksahanskoho Street", houseNumber: "25" },
    }),
  ]);


  const models = await Promise.all([
    prisma.carModel.create({
      data: { brand: "Toyota", model: "Corolla", category: "economy", dailyRate: 35, description: "Budget sedan" },
    }),
    prisma.carModel.create({
      data: { brand: "Skoda", model: "Octavia", category: "economy", dailyRate: 40 },
    }),
    prisma.carModel.create({
      data: { brand: "BMW", model: "3 Series", category: "premium", dailyRate: 90, description: "Premium sedan" },
    }),
    prisma.carModel.create({
      data: { brand: "Audi", model: "A6", category: "premium", dailyRate: 110 },
    }),
    prisma.carModel.create({
      data: { brand: "Toyota", model: "RAV4", category: "suv", dailyRate: 70 },
    }),
    prisma.carModel.create({
      data: { brand: "Hyundai", model: "Tucson", category: "suv", dailyRate: 65 },
    }),
  ]);


  const colors = ["black", "white", "silver", "blue", "red"];
  const cars = await Promise.all(
    Array.from({ length: 12 }, (_, i) =>
      prisma.car.create({
        data: {
          modelId: models[i % 6]!.id,
          branchId: branches[i % 3]!.id,
          color: colors[i % colors.length]!,
        },
      })
    )
  );


  const customers = await Promise.all(
    [
      ["Ivan", "Petrenko"], ["Olena", "Kovalenko"], ["Andrii", "Shevchenko"], ["Lionel", "Messi"],
      ["Alex", "Patriot"], ["Oleg", "Ravich"], ["Alena", "Lisova"], ["July", "Aver"],
    ].map(([firstName, lastName], i) =>
      prisma.customer.create({
        data: {
          firstName: firstName!,
          lastName: lastName!,
          email: `customer${i + 1}@example.com`,
          phone: `+38050000000${i}`,
          city: "Kyiv",
          street: "Volodymyrska",
          houseNumber: String(i + 1),
        },
      })
    )
  );


  type Status = "completed" | "cancelled" | "active" | "planned";
  const rentalsData = Array.from({ length: 40 }, (_, i) => {
    let status: Status;
    let start: Date;
    if (i < 24) {
      status = "completed";
      start = addDays(new Date("2026-09-01T10:00:00"), i * 2);
    } else if (i < 28) {
      status = "cancelled";
      start = addDays(new Date("2026-11-20T10:00:00"), i - 24);
    } else if (i < 32) {
      status = "active";
      start = addDays(new Date("2026-11-25T10:00:00"), i - 28);
    } else {
      status = "planned";
      start = addDays(new Date("2026-12-05T10:00:00"), (i - 32) * 3);
    }

    const days = 2 + (i % 5);
    const carIndex = status === "planned" ? (i - 32) % 8 : i % 12;
    const car = cars[carIndex]!;
    const dailyRate = Number(models[carIndex % 6]!.dailyRate);


    const returnBranchId =
      status === "active" && i === 29
        ? branches.find((b) => b.id !== car.branchId)!.id
        : car.branchId;

    return {
      customerId: customers[i % 8]!.id,
      carId: car.id,
      pickupBranchId: car.branchId,
      returnBranchId,
      startDate: start,
      endDate: addDays(start, days),
      price: dailyRate * days,
      status,
    };
  });

  const rentals = await prisma.rental.createManyAndReturn({ data: rentalsData });


  await prisma.payment.createMany({
    data: rentals.map((r) => ({
      rentalId: r.id,
      amount: r.price,
      paymentDate: r.status === "planned" ? new Date("2026-11-28T10:00:00") : r.startDate,
      status:
        r.status === "cancelled" ? ("cancelled" as const)
        : r.status === "planned" ? ("pending_confirmation" as const)
        : ("paid" as const),
    })),
  });


  await prisma.review.createMany({
    data: rentals
      .filter((r, i) => r.status === "completed" && i % 2 === 0)
      .map((r, i) => ({
        rentalId: r.id,
        rating: 3 + (i % 3),
        comment: "Everything went well",
      })),
  });


  const activeCarIds = rentals.filter((r) => r.status === "active").map((r) => r.carId);
  await prisma.car.updateMany({ where: { id: { in: activeCarIds } }, data: { status: "rented" } });
  await prisma.car.update({ where: { id: cars[11]!.id }, data: { status: "maintenance" } });

  console.log("Seed completed");
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });