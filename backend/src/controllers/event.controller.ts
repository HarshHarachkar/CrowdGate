import type {
    Request,
    Response,
    NextFunction
} from "express";

import {
    createEventSchema
} from "../validators/event.validator.js";

import {
    createNewEvent
} from "../services/event.service.js";

import type {
    UserRecord
} from "../repositories/user.repository.js";

export async function createEventController(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {

        const validation =
            createEventSchema.safeParse(req.body);

        if (!validation.success) {

            res.status(400).json({
                success: false,
                message: "Invalid event data",
                errors: validation.error.issues
            });

            return;
        }

        const organizer =
            res.locals.authUser as UserRecord;

        const event = await createNewEvent(
            validation.data,
            organizer.id
        );

        res.status(201).json({
            success: true,
            message: "Event created successfully",
            event
        });

    } catch (error) {
        next(error);
    }
}