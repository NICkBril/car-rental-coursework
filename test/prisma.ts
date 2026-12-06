import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

if (!testDatabaseUrl) {
  throw new Error("TEST_DATABASE_URL is not defined");
}

const adapter = new PrismaPg({
  connectionString: testDatabaseUrl,
});

export const testPrisma = new PrismaClient({
  adapter,
});
