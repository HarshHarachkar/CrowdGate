import type {
    Request,
    Response,
    NextFunction
} from "express";

import {
    createGateSchema,
    updateGateSchema,
    gateStatusSchema
} from "../validators/gate.validator.js";

import {
    createNewGate,
    listEventGates,
    renameEventGate,
    changeEventGateStatus
} from "../services/gate.service.js";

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

export async function createGateController(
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

        const validation = createGateSchema.safeParse(
            req.body
        );

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Invalid gate data",
                errors: validation.error.issues
            });

            return;
        }

        const organizer =
            res.locals.authUser as UserRecord;

        const gate = await createNewGate(
            eventId,
            organizer.id,
            validation.data
        );

        if (!gate) {

            const event = await findOrganizerEvent(
                eventId,
                organizer.id
            );

            res.status(event ? 409 : 404).json({
                success: false,
                message: event
                    ? "Gates can only be added to draft events"
                    : "Event not found"
            });

            return;
        }

        res.status(201).json({
            success: true,
            message: "Gate created successfully",
            gate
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
                message: "A gate with this name already exists"
            });

            return;
        }

        next(error);
    }
}
export async function listGatesController(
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

        const organizer = res.locals.authUser as UserRecord;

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

        const gates = await listEventGates(
            eventId,
            organizer.id
        );

        res.status(200).json({
            success: true,
            message: "Gates fetched successfully",
            count: gates.length,
            gates
        });

    } catch (error) {
        next(error);
    }
}
export async function renameGateController(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {
        const eventId = req.params.eventId;
        const gateId = req.params.gateId;

        if (
            !isValidEventId(eventId) ||
            !isValidEventId(gateId)
        ) {
            res.status(400).json({
                success: false,
                message: "Invalid event or gate ID"
            });
            return;
        }

        const validation = updateGateSchema.safeParse(
            req.body
        );

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Invalid gate data",
                errors: validation.error.issues
            });
            return;
        }

        const organizer = res.locals.authUser as UserRecord;

        const gate = await renameEventGate(
            eventId,
            gateId,
            organizer.id,
            validation.data.name
        );

        if (!gate) {
            res.status(404).json({
                success: false,
                message: "Gate not found or modification not permitted"
            });
            return;
        }

        res.status(200).json({
            success: true,
            message: "Gate renamed successfully",
            gate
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
                message: "A gate with this name already exists"
            });
            return;
        }

        next(error);
    }
}
export async function gateStatusController(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {
        const eventId = req.params.eventId;
        const gateId = req.params.gateId;

        if (
            !isValidEventId(eventId) ||
            !isValidEventId(gateId)
        ) {
            res.status(400).json({
                success: false,
                message: "Invalid event or gate ID"
            });
            return;
        }

        const validation = gateStatusSchema.safeParse(
            req.body
        );

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Invalid gate status",
                errors: validation.error.issues
            });
            return;
        }

        const organizer = res.locals.authUser as UserRecord;

        const gate = await changeEventGateStatus(
            eventId,
            gateId,
            organizer.id,
            validation.data.isActive
        );

        if (!gate) {
            res.status(404).json({
                success: false,
                message: "Gate not found or modification not permitted"
            });
            return;
        }

        res.status(200).json({
            success: true,
            message: "Gate status updated successfully",
            gate
        });

    } catch (error) {
        next(error);
    }
}