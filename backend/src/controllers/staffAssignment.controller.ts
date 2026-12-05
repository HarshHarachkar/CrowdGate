import type {
    Request,
    Response,
    NextFunction
} from "express";



import { z } from "zod";

import {
    assignStaffSchema
} from "../validators/staffAssignment.validator.js";

import {
    assignStaffToGate,
    listStaffAssignments,
    disableStaffAssignment,
    enableStaffAssignment
} from "../services/staffAssignment.service.js";

import {
    findOrganizerEvent
} from "../services/event.service.js";

import type {
    UserRecord
} from "../repositories/user.repository.js";

// ========================================
// SAFE ID VALIDATION
// ========================================

const MAX_BIGINT = 9223372036854775807n;

const safeIdSchema = z.string()
    .refine(
        (value) => {

            if (!/^[1-9]\d*$/.test(value)) {
                return false;
            }

            try {
                return BigInt(value) <= MAX_BIGINT;
            } catch {
                return false;
            }

        },
        {
            message: "Invalid ID"
        }
    );

const eventIdSchema = safeIdSchema;

const assignmentIdSchema = safeIdSchema;

export async function assignStaffController(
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

        const validation = assignStaffSchema.safeParse(
            req.body
        );

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Invalid assignment data",
                errors: validation.error.issues
            });

            return;
        }

        const organizer =
            res.locals.authUser as UserRecord;

        const assignment = await assignStaffToGate(
            eventIdResult.data,
            organizer.id,
            validation.data
        );

        if (!assignment) {
            res.status(404).json({
                success: false,
                message: "Eligible event, gate or staff account not found"
            });

            return;
        }

        res.status(201).json({
            success: true,
            message: "Staff assigned successfully",
            assignment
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
                message: "Staff is already assigned to this gate"
            });

            return;
        }

        next(error);
    }
}
export async function listStaffAssignmentsController(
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

        const eventId = eventIdResult.data;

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

        const assignments = await listStaffAssignments(
            eventId,
            organizer.id
        );

        res.status(200).json({
            success: true,
            message: "Staff assignments fetched successfully",
            count: assignments.length,
            assignments
        });

    } catch (error) {
        next(error);
    }
}
export async function deactivateAssignmentController(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {
        const eventIdResult = eventIdSchema.safeParse(
            req.params.eventId
        );

        const assignmentIdResult = assignmentIdSchema.safeParse(
            req.params.assignmentId
        );

        if (
            !eventIdResult.success ||
            !assignmentIdResult.success
        ) {
            res.status(400).json({
                success: false,
                message: "Invalid event or assignment ID"
            });
            return;
        }

        const organizer = res.locals.authUser as UserRecord;

        const assignment = await disableStaffAssignment(
            eventIdResult.data,
            assignmentIdResult.data,
            organizer.id
        );

        if (!assignment) {
            res.status(404).json({
                success: false,
                message: "Assignment not found or deactivation not permitted"
            });
            return;
        }

        res.status(200).json({
            success: true,
            message: "Staff assignment deactivated successfully",
            assignment
        });

    } catch (error) {
        next(error);
    }
}
export async function reactivateAssignmentController(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {
        const eventIdResult = eventIdSchema.safeParse(
            req.params.eventId
        );

        const assignmentIdResult = assignmentIdSchema.safeParse(
            req.params.assignmentId
        );

        if (
            !eventIdResult.success ||
            !assignmentIdResult.success
        ) {
            res.status(400).json({
                success: false,
                message: "Invalid event or assignment ID"
            });
            return;
        }

        const organizer = res.locals.authUser as UserRecord;

        const assignment = await enableStaffAssignment(
            eventIdResult.data,
            assignmentIdResult.data,
            organizer.id
        );

        if (!assignment) {
            res.status(404).json({
                success: false,
                message: "Assignment not found or reactivation not permitted"
            });
            return;
        }

        res.status(200).json({
            success: true,
            message: "Staff assignment reactivated successfully",
            assignment
        });

    } catch (error) {
        next(error);
    }
}
