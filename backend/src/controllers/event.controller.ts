function isValidEventId(value: unknown): value is string {
    if (typeof value !== "string") {
        return false;
    }

    if (!/^[1-9]\d*$/.test(value)) {
        return false;
    }

    try {
        return BigInt(value) <= 9223372036854775807n;
    } catch {
        return false;
    }
}
import type {
    Request,
    Response,
    NextFunction
} from "express";

import {
    createNewEvent,
    listPublishedEvents,
    listOrganizerEvents,
    findPublishedEvent,
    findOrganizerEvent,
    updateOrganizerEvent,
    publishOrganizerEvent,
    cancelOrganizerEvent
} from "../services/event.service.js";

import {
    createEventSchema,
    updateEventSchema
} from "../validators/event.validator.js";

import type {
    UserRecord
} from "../repositories/user.repository.js";

// ==================== CREATE EVENT CONTROLLER ====================

export async function createEventController(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {
        const validation = createEventSchema.safeParse(req.body);

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Invalid event data",
                errors: validation.error.issues
            });

            return;
        }

        const organizer = res.locals.authUser as UserRecord;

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

export async function updateEventController(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {
        const eventId = req.params.id;

        if (!isValidEventId(eventId)) {
            res.status(400).json({
                success: false,
                message: "Invalid event ID"
            });
            return;
        }

        const validation = updateEventSchema.safeParse(
            req.body
        );

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Invalid event data",
                errors: validation.error.issues
            });
            return;
        }

        const organizer = res.locals.authUser as UserRecord;

        const event = await updateOrganizerEvent(
            eventId,
            organizer.id,
            validation.data
        );

        if (!event) {
            const existing = await findOrganizerEvent(
                eventId,
                organizer.id
            );

            res.status(existing ? 409 : 404).json({
                success: false,
                message: existing
                    ? "Only draft events can be updated"
                    : "Event not found"
            });

            return;
        }

        res.status(200).json({
            success: true,
            message: "Event updated successfully",
            event
        });

    } catch (error: unknown) {

    // ========================================
    // CAPACITY CONFLICT
    // ========================================

    if (
        error instanceof Error &&
        error.message ===
            "EVENT_CAPACITY_BELOW_ALLOCATED_QUOTA"
    ) {

        res.status(409).json({
            success: false,
            code: "EVENT_CAPACITY_CONFLICT",
            message:
                "Event capacity cannot be less than the total allocated ticket category quotas"
        });

        return;
    }

    // ========================================
    // POSTGRESQL CHECK CONSTRAINT
    // ========================================

    if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "23514"
    ) {

        res.status(400).json({
            success: false,
            message:
                "Event update violates database rules"
        });

        return;
    }

    next(error);
}

} // Closes updateEventController()

export async function listEventsController(
    _req: Request,
    res: Response,
    next: NextFunction
) {
    try {

        const events = await listPublishedEvents();

        res.status(200).json({
            success: true,
            message: "Events fetched successfully",
            count: events.length,
            events
        });

    } catch (error) {
        next(error);
    }
}
export async function myEventsController(
    _req: Request,
    res: Response,
    next: NextFunction
) {
    try {

        const organizer =
            res.locals.authUser as UserRecord;

        const events = await listOrganizerEvents(
            organizer.id
        );

        res.status(200).json({
            success: true,
            message: "Organizer events fetched successfully",
            count: events.length,
            events
        });

    } catch (error) {
        next(error);
    }
}
export async function eventDetailsController(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {

        const eventId = req.params.id;

        // Validate event ID
        if (!isValidEventId(eventId)) {
            res.status(400).json({
                success: false,
                message: "Invalid event ID"
            });

            return;
        }

        // Find published event
        const event = await findPublishedEvent(eventId);

        if (!event) {
            res.status(404).json({
                success: false,
                message: "Event not found"
            });

            return;
        }

        // Return event details
        res.status(200).json({
            success: true,
            message: "Event fetched successfully",
            event
        });

    } catch (error) {
        next(error);
    }
}
export async function publishEventController(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {
        const eventId = req.params.id;

        if (!isValidEventId(eventId)) {
            res.status(400).json({
                success: false,
                message: "Invalid event ID"
            });
            return;
        }

        const organizer = res.locals.authUser as UserRecord;

        const event = await publishOrganizerEvent(
            eventId,
            organizer.id
        );

        if (!event) {
            const existing = await findOrganizerEvent(
                eventId,
                organizer.id
            );

            res.status(existing ? 409 : 404).json({
                success: false,
                message: existing
                    ? "Event cannot be published in its current state"
                    : "Event not found"
            });

            return;
        }

        res.status(200).json({
            success: true,
            message: "Event published successfully",
            event
        });

    } catch (error) {
        next(error);
    }
}
export async function cancelEventController(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {
        const eventId = req.params.id;

        if (!isValidEventId(eventId)) {
            res.status(400).json({
                success: false,
                message: "Invalid event ID"
            });
            return;
        }

        const organizer = res.locals.authUser as UserRecord;

        const event = await cancelOrganizerEvent(
            eventId,
            organizer.id
        );

        if (!event) {
            const existing = await findOrganizerEvent(
                eventId,
                organizer.id
            );

            res.status(existing ? 409 : 404).json({
                success: false,
                message: existing
                    ? "Event is already cancelled"
                    : "Event not found"
            });

            return;
        }

        res.status(200).json({
            success: true,
            message: "Event cancelled successfully",
            event
        });

    } catch (error) {
        next(error);
    }
}