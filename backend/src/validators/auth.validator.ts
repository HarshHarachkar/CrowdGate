import { z } from "zod";

// ========================================
// REGISTER VALIDATION
// ========================================

export const registerSchema = z.object({

    fullName: z.string()
        .trim()
        .min(
            2,
            "Name must contain at least 2 characters"
        )
        .max(100),

    email: z.email()
        .transform(
            (value) => value.toLowerCase()
        ),

    password: z.string()
        .min(
            12,
            "Password must contain at least 12 characters"
        )
        .max(
            128,
            "Password must not exceed 128 characters"
        )

}).strict();

export type RegisterInput =
    z.infer<typeof registerSchema>;

// ========================================
// LOGIN VALIDATION
// ========================================

export const loginSchema = z.object({

    email: z.email()
        .transform(
            (value) => value.toLowerCase()
        ),

    password: z.string()
        .min(1)
        .max(
            128,
            "Password must not exceed 128 characters"
        )

}).strict();

export type LoginInput =
    z.infer<typeof loginSchema>;