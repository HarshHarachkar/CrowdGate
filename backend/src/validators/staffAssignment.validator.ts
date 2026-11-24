import { z } from "zod";

const idSchema = z.string()
    .regex(/^[1-9]\d*$/, "Invalid ID")
    .refine(
        (value) => BigInt(value) <= 9223372036854775807n,
        "ID exceeds PostgreSQL BIGINT range"
    );

export const assignStaffSchema = z.object({

    staffId: idSchema,

    gateId: idSchema

}).strict();

export type AssignStaffInput =
    z.infer<typeof assignStaffSchema>;