import "dotenv/config";
import { prisma } from "./lib/prisma.js";

async function main() {
  const result = await prisma.$queryRaw<{ database: string }[]>`
    SELECT current_database() AS database
  `;

  console.log("Connected to database:", result[0]?.database);
}

main()
  .catch((error) => {
    console.error("Database connection failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });