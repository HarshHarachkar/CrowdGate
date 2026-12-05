import { z } from "zod";

// ========================================
// POSTGRESQL BIGINT VALIDATION
// ========================================

const MAX_BIGINT = 9223372036854775807n;

const idSchema = z.string()
    .refine(
        (value) => {

            // Reject invalid ID formats
            if (!/^[1-9]\d*$/.test(value)) {
                return false;
            }

            // Check PostgreSQL BIGINT range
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
// ASSIGN STAFF VALIDATION
// ========================================

export const assignStaffSchema = z.object({

    staffId: idSchema,

    gateId: idSchema

}).strict();

export type AssignStaffInput =
    z.infer<typeof assignStaffSchema>;