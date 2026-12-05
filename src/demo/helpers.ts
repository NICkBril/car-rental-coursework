import { AppError } from "../lib/errors.js";

export async function expectError(
  label: string,
  expectedCode: string,
  action: () => Promise<unknown>
) {
  console.log(`\n--- ${label} ---`);
  try {
    await action();
    throw new Error("Unexpected success: no error was thrown");
  } catch (error) {
    if (error instanceof AppError) {
      if (error.code !== expectedCode) {
        throw new Error(
          `Expected ${expectedCode}, but got ${error.code}`
        );
      }

      console.log(`Expected error [${error.code}]: ${error.message}`);
    } else {
      throw error;
    }
  }
}