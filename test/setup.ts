import "dotenv/config";
import { afterAll } from "vitest";
import { testPrisma } from "./prisma.js";

const testUrl = process.env.TEST_DATABASE_URL;

if (!testUrl || !testUrl.includes("car_rental_test")) {
  throw new Error("TEST_DATABASE_URL must point to the car_rental_test database");
}

process.env.DATABASE_URL = testUrl;

afterAll(async () => {
  const { prisma } = await import("../src/lib/prisma.js");

  await Promise.all([
    testPrisma.$disconnect(),
    prisma.$disconnect(),
  ]);
});
