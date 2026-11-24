import { z } from "zod";

export const createCategorySchema = z.object({

    name: z.string()
        .trim()
        .min(2, "Category name must contain at least 2 characters")
        .max(50, "Category name cannot exceed 50 characters"),

    quota: z.number()
        .int("Quota must be a whole number")
        .positive("Quota must be greater than zero")
        .max(100000)

}).strict();

export type CreateCategoryInput =
    z.infer<typeof createCategorySchema>;