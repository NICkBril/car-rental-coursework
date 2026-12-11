
import { expect, test } from "vitest";
import { testPrisma } from "../prisma.js";

test("connects to the test database", async () => {
  const result = await testPrisma.$queryRaw<
    { database_name: string }[]
  >`SELECT current_database() AS database_name`;

  expect(result[0]?.database_name).toBe("car_rental_test");
});
