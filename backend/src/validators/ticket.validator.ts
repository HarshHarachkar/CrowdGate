import { z } from "zod";

// ========================================
// POSTGRESQL BIGINT VALIDATION
// ========================================

const MAX_BIGINT = 9223372036854775807n;

export const idSchema = z.string().refine(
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
// TICKET ISSUANCE VALIDATION
// ========================================

export const issueTicketSchema = z.object({

    attendeeId: idSchema,

    categoryId: idSchema

}).strict();

export type IssueTicketInput =
    z.infer<typeof issueTicketSchema>;