import type {
    Request,
    Response,
    NextFunction
} from "express";

import {
    idSchema,
    issueTicketSchema
} from "../validators/ticket.validator.js";

import {
    issueNewTicket
} from "../services/ticket.service.js";

import type {
    UserRecord
} from "../repositories/user.repository.js";

export async function issueTicketController(
    req: Request,
    res: Response,
    next: NextFunction
) {

    try {

        // Validate Event ID

        const eventIdResult = idSchema.safeParse(
            req.params.eventId
        );

        if (!eventIdResult.success) {

            res.status(400).json({
                success: false,
                message: "Invalid event ID"
            });

            return;
        }

        // Validate Request Body

        const validation = issueTicketSchema.safeParse(
            req.body
        );

        if (!validation.success) {

            res.status(400).json({
                success: false,
                message: "Invalid ticket data",
                errors: validation.error.issues
            });

            return;
        }

        // Identify Organizer

        const organizer =
            res.locals.authUser as UserRecord;

        // Issue Ticket

        const result = await issueNewTicket(
            eventIdResult.data,
            organizer.id,
            validation.data
        );

        if (!result) {

            res.status(404).json({
                success: false,
                message: "Eligible event, attendee, category or gate permission not found"
            });

            return;
        }

        // Successful Response

        res.status(201).json({
            success: true,
            message: "Ticket issued successfully",
            ticket: result.ticket,
            ticketToken: result.ticketToken
        });

    } catch (error: unknown) {

        if (
            error instanceof Error &&
            error.message === "TICKET_QUOTA_EXCEEDED"
        ) {

            res.status(409).json({
                success: false,
                message: "Ticket category quota exceeded"
            });

            return;
        }

        next(error);
    }
}