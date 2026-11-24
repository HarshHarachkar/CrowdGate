import { z } from "zod";

export const createGateSchema = z.object({

    name: z.string()
        .trim()
        .min(3, "Gate name must contain at least 3 characters")
        .max(50, "Gate name cannot exceed 50 characters")

}).strict();

export type CreateGateInput =
    z.infer<typeof createGateSchema>;                       

export const updateGateSchema = z.object({
    name: z.string()
        .trim()
        .min(3, "Gate name must contain at least 3 characters")
        .max(50)
}).strict();

export type UpdateGateInput =
    z.infer<typeof updateGateSchema>;

export const gateStatusSchema = z.object({
    isActive: z.boolean()
}).strict();

export type GateStatusInput =
    z.infer<typeof gateStatusSchema>;