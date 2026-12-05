import type {
    Request,
    Response,
    NextFunction
} from "express";

import {
    idSchema
} from "../validators/ticket.validator.js";

import {
    listMyTickets,
    generateTicketQR
} from "../services/ticketRetrieval.service.js";

import type {
    UserRecord
} from "../repositories/user.repository.js";

export async function myTicketsController(
    _req: Request,
    res: Response,
    next: NextFunction
) {
    try {

        const attendee =
            res.locals.authUser as UserRecord;

        const tickets = await listMyTickets(
            attendee.id
        );

        res.status(200).json({
            success: true,
            message: "Tickets fetched successfully",
            count: tickets.length,
            tickets
        });

    } catch (error) {
        next(error);
    }
}

export async function ticketQRController(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {

        const validation = idSchema.safeParse(
            req.params.ticketId
        );

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Invalid ticket ID"
            });

            return;
        }

        const attendee =
            res.locals.authUser as UserRecord;

        const qrBuffer = await generateTicketQR(
            validation.data,
            attendee.id
        );

        if (!qrBuffer) {
            res.status(404).json({
                success: false,
                message: "Active ticket not found"
            });

            return;
        }

        res.setHeader("Content-Type", "image/png");

        res.setHeader(
            "Cache-Control",
            "no-store, private"
        );

        res.status(200).send(qrBuffer);

   } catch (error) {

    if (
        error instanceof Error &&
        (
            error.message === "TICKET_TOKEN_UNAVAILABLE" ||
            error.message === "TICKET_TOKEN_INVALID"
        )
    ) {
        res.status(409).json({
            success: false,
            message: "QR unavailable for this ticket"
        });

        return;
    }

    next(error);
}
}