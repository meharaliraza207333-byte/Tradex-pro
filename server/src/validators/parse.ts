import { ZodError, type ZodType } from "zod";
import { AppError } from "../errors/app-error.js";

export function parseInput<T>(schema: ZodType<T>, value: unknown): T {
  try {
    return schema.parse(value);
  } catch (error) {
    if (error instanceof ZodError) {
      const fieldErrors = error.issues.reduce<Record<string, string[]>>((result, issue) => {
        const field = issue.path.join(".") || "body";
        result[field] ??= [];
        result[field].push(issue.message);
        return result;
      }, {});
      throw new AppError(422, "VALIDATION_FAILED", "Review the highlighted fields.", fieldErrors);
    }
    throw error;
  }
}
