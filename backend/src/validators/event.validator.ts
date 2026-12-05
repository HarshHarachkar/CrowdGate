import { z } from "zod";

export const createEventSchema = z.object({

    title: z.string()
        .trim()
        .min(3, "Event title must contain at least 3 characters")
        .max(150),

    description: z.string()
        .trim()
        .max(2000)
        .optional(),

    venue: z.string()
        .trim()
        .min(3, "Venue must contain at least 3 characters")
        .max(255),

    startsAt: z.iso.datetime({ offset: true }),

    endsAt: z.iso.datetime({ offset: true }),

    capacity: z.number()
        .int()
        .positive()
        .max(100000)

}).strict().refine(
    (data) =>
        new Date(data.endsAt).getTime() >
        new Date(data.startsAt).getTime(),
    {
        message: "End time must be after start time",
        path: ["endsAt"]
    }
);

export type CreateEventInput =
    z.infer<typeof createEventSchema>;

export const updateEventSchema = z.object({

    title: z.string()
        .trim()
        .min(3)
        .max(150)
        .optional(),

    description: z.string()
        .trim()
        .max(2000)
        .nullable()
        .optional(),

    venue: z.string()
        .trim()
        .min(3)
        .max(255)
        .optional(),

    startsAt: z.iso.datetime({
        offset: true
    }).optional(),

    endsAt: z.iso.datetime({
        offset: true
    }).optional(),

    capacity: z.number()
        .int()
        .positive()
        .max(100000)
        .optional()

}).strict().refine(
    (data) => Object.keys(data).length > 0,
    {
        message: "At least one field is required"
    }
);

export type UpdateEventInput =
    z.infer<typeof updateEventSchema>;