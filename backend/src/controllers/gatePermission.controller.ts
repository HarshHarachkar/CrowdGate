import type {
    Request,
    Response,
    NextFunction
} from "express";

import {
    createGatePermissionSchema,
    eventIdSchema
} from "../validators/gatePermission.validator.js";

import {
    createNewGatePermission,
    listGatePermissions
} from "../services/gatePermission.service.js";

import {
    findOrganizerEvent
} from "../services/event.service.js";

import type {
    UserRecord
} from "../repositories/user.repository.js";
export async function createGatePermissionController(
    req: Request,
    res: Response,
    next: NextFunction
) {

    try {

        const eventIdResult = eventIdSchema.safeParse(
            req.params.eventId
        );

        if (!eventIdResult.success) {

            res.status(400).json({
                success: false,
                message: "Invalid event ID"
            });

            return;
        }

        const validation = createGatePermissionSchema.safeParse(
            req.body
        );

        if (!validation.success) {

            res.status(400).json({
                success: false,
                message: "Invalid gate permission data",
                errors: validation.error.issues
            });

            return;
        }

        const organizer =
            res.locals.authUser as UserRecord;

        const permission = await createNewGatePermission(
            eventIdResult.data,
            organizer.id,
            validation.data
        );

        if (!permission) {

            res.status(404).json({
                success: false,
                message: "Eligible event, category or gate not found"
            });

            return;
        }

        res.status(201).json({
            success: true,
            message: "Gate permission created successfully",
            permission
        });

    } catch (error: unknown) {

        if (
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            error.code === "23505"
        ) {

            res.status(409).json({
                success: false,
                message: "Gate permission already exists"
            });

            return;
        }

        next(error);
    }
}
export async function listGatePermissionsController(
    req: Request,
    res: Response,
    next: NextFunction
) {

    try {

        const eventIdResult = eventIdSchema.safeParse(
            req.params.eventId
        );

        if (!eventIdResult.success) {

            res.status(400).json({
                success: false,
                message: "Invalid event ID"
            });

            return;
        }

        const organizer =
            res.locals.authUser as UserRecord;

        const event = await findOrganizerEvent(
            eventIdResult.data,
            organizer.id
        );

        if (!event) {

            res.status(404).json({
                success: false,
                message: "Event not found"
            });

            return;
        }

        const permissions = await listGatePermissions(
            eventIdResult.data,
            organizer.id
        );

        res.status(200).json({
            success: true,
            message: "Gate permissions fetched successfully",
            count: permissions.length,
            permissions
        });

    } catch (error) {

        next(error);
    }
}