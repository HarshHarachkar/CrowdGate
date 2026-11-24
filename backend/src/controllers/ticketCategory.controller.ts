import type {
    Request,
    Response,
    NextFunction
} from "express";

import {
    createCategorySchema
} from "../validators/ticketCategory.validator.js";

import {
    createNewCategory,
    listEventCategories
} from "../services/ticketCategory.service.js";

import {
    findOrganizerEvent
} from "../services/event.service.js";

import type {
    UserRecord
} from "../repositories/user.repository.js";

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
export async function createCategoryController(
    req: Request,
    res: Response,
    next: NextFunction
) {

    try {

        const eventId = req.params.eventId;

        if (!isValidEventId(eventId)) {

            res.status(400).json({
                success: false,
                message: "Invalid event ID"
            });

            return;
        }

        const validation = createCategorySchema.safeParse(
            req.body
        );

        if (!validation.success) {

            res.status(400).json({
                success: false,
                message: "Invalid category data",
                errors: validation.error.issues
            });

            return;
        }

        const organizer =
            res.locals.authUser as UserRecord;

        const category = await createNewCategory(
            eventId,
            organizer.id,
            validation.data
        );

        if (!category) {

            res.status(404).json({
                success: false,
                message: "Eligible draft event not found"
            });

            return;
        }

        res.status(201).json({
            success: true,
            message: "Ticket category created successfully",
            category
        });

    } catch (error: unknown) {

        if (
            error instanceof Error &&
            error.message === "CATEGORY_CAPACITY_EXCEEDED"
        ) {

            res.status(409).json({
                success: false,
                message: "Category quotas exceed event capacity"
            });

            return;
        }

        if (
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            error.code === "23505"
        ) {

            res.status(409).json({
                success: false,
                message: "Ticket category already exists"
            });

            return;
        }

        next(error);
    }
}
export async function listCategoriesController(
    req: Request,
    res: Response,
    next: NextFunction
) {

    try {

        const eventId = req.params.eventId;

        if (!isValidEventId(eventId)) {

            res.status(400).json({
                success: false,
                message: "Invalid event ID"
            });

            return;
        }

        const organizer =
            res.locals.authUser as UserRecord;

        const event = await findOrganizerEvent(
            eventId,
            organizer.id
        );

        if (!event) {

            res.status(404).json({
                success: false,
                message: "Event not found"
            });

            return;
        }

        const categories = await listEventCategories(
            eventId,
            organizer.id
        );

        res.status(200).json({
            success: true,
            message: "Categories fetched successfully",
            count: categories.length,
            categories
        });

    } catch (error) {

        next(error);
    }
}