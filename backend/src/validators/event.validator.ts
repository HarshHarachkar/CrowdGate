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

}).refine(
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