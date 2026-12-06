import "dotenv/config";
import { defineConfig } from "prisma/config";

const testDatabaseUrl = process.env["TEST_DATABASE_URL"];

if (!testDatabaseUrl) {
  throw new Error("TEST_DATABASE_URL is not defined");
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: testDatabaseUrl,
  },
});
