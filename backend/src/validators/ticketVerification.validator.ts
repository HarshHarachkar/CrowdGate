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
        message: "Invalid gate ID"
    }
);

// ========================================
// QR VERIFICATION SCHEMA
// ========================================

export const verifyTicketSchema = z.object({

    token: z.string()
        .regex(
            /^[0-9a-fA-F]{64}$/,
            "Invalid QR ticket token"
        ),

    gateId: idSchema

}).strict();

export type VerifyTicketInput =
    z.infer<typeof verifyTicketSchema>;