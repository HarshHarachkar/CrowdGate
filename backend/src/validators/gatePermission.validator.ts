import { z } from "zod";

const idSchema = z.string()
    .regex(/^[1-9]\d*$/, "Invalid ID")
    .refine(
        (value) => BigInt(value) <= 9223372036854775807n,
        "ID exceeds PostgreSQL BIGINT range"
    );

export const createGatePermissionSchema = z.object({

    categoryId: idSchema,

    gateId: idSchema

}).strict();

export const eventIdSchema = idSchema;

export type CreateGatePermissionInput =
    z.infer<typeof createGatePermissionSchema>;