import type {
    Request,
    Response,
    NextFunction
} from "express";

import {
    verifyTicketSchema
} from "../validators/ticketVerification.validator.js";

import {
    verifyTicket
} from "../services/ticketVerification.service.js";

import type {
    UserRecord
} from "../repositories/user.repository.js";

export async function verifyTicketController(
    req: Request,
    res: Response,
    next: NextFunction
) {

    try {

        // Validate request body.

        const validation = verifyTicketSchema.safeParse(
            req.body
        );

        if (!validation.success) {

            res.status(400).json({
                success: false,
                decision: "DENIED",
                message: "Invalid QR verification request",
                errors: validation.error.issues
            });

            return;
        }

        // Retrieve authenticated staff account.

        const staff =
            res.locals.authUser as UserRecord;

        // Verify and redeem ticket.

        const result = await verifyTicket(
            staff.id,
            validation.data
        );

        // Successful entry.

        if (result.approved) {

            res.status(200).json({
                success: true,
                decision: "APPROVED",
                message: "Entry approved",
                ticket: result.ticket
            });

            return;
        }

        // Rejected entry.

        const failureMessages = {
            INVALID_TICKET: "Invalid ticket",
            ALREADY_USED: "Ticket has already been used",
            TICKET_CANCELLED: "Ticket is not active",
            EVENT_NOT_ACTIVE: "Event is not open for entry",
            GATE_NOT_AUTHORIZED:
                "Ticket or staff member is not authorized for this gate"
        };

        res.status(200).json({
            success: false,
            decision: "DENIED",
            code: result.code,
            message: failureMessages[result.code]
        });

    } catch (error) {

        next(error);
    }
}