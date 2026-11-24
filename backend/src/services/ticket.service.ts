import {
    randomBytes,
    createHash
} from "node:crypto";
import {
    createTicket
} from "../repositories/ticket.repository.js";

import {
    encryptTicketToken
} from "./ticketCrypto.service.js";

import type {
    IssueTicketInput
} from "../validators/ticket.validator.js";
function generateTicketToken(): string {

    return randomBytes(32).toString("hex");

}
function hashTicketToken(token: string): string {

    return createHash("sha256")
        .update(token)
        .digest("hex");

}
export async function issueNewTicket(
    eventId: string,
    organizerId: string,
    data: IssueTicketInput
) {

    const rawToken = generateTicketToken();

    const tokenHash = hashTicketToken(rawToken);

    const encryptedToken = encryptTicketToken(
        rawToken
    );

    const ticket = await createTicket(
        eventId,
        organizerId,
        data.attendeeId,
        data.categoryId,
        tokenHash,
        encryptedToken
    );

    return ticket;
}
