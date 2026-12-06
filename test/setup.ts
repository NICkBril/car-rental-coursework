import { afterAll } from "vitest";
import { testPrisma } from "./prisma.js";

afterAll(async () => {
  await testPrisma.$disconnect();
});
