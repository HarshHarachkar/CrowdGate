import { z } from "zod";

// ========================================
// POSTGRESQL BIGINT VALIDATION
// ========================================

const MAX_BIGINT = 9223372036854775807n;

const idSchema = z.string().refine(
    (value) => {

        if (!/^[1-9]\d*$/.test(value)) {
            return false;
        }

        try {
            return BigInt(value) <= MAX_BIGINT;
        } catch {
            return false;
        }

    },
    {
        message: "Invalid ID or ID exceeds PostgreSQL BIGINT range"
    }
);

// ========================================
// CREATE GATE PERMISSION
// ========================================

export const createGatePermissionSchema = z.object({

    categoryId: idSchema,

    gateId: idSchema

}).strict();

// ========================================
// EVENT ID
// ========================================

export const eventIdSchema = idSchema;

export type CreateGatePermissionInput =
    z.infer<typeof createGatePermissionSchema>;