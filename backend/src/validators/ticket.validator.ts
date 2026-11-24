import { z } from "zod";

export const idSchema = z.string()
    .regex(/^[1-9]\d*$/, "Invalid ID")
    .refine(
        (value) => BigInt(value) <= 9223372036854775807n,
        "ID exceeds PostgreSQL BIGINT range"
    );

export const issueTicketSchema = z.object({

    attendeeId: idSchema,

    categoryId: idSchema

}).strict();

export type IssueTicketInput =
    z.infer<typeof issueTicketSchema>;