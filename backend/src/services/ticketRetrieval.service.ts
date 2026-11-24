import QRCode from "qrcode";

import {
    getAttendeeTickets,
    getEncryptedAttendeeTicket
} from "../repositories/ticket.repository.js";

import {
    decryptTicketToken
} from "./ticketCrypto.service.js";

export async function listMyTickets(
    attendeeId: string
) {
    return getAttendeeTickets(attendeeId);
}

export async function generateTicketQR(
    ticketId: string,
    attendeeId: string
): Promise<Buffer | null> {

    const ticket = await getEncryptedAttendeeTicket(
        ticketId,
        attendeeId
    );

    if (!ticket) {
        return null;
    }

    if (
        !ticket.token_ciphertext ||
        !ticket.token_iv ||
        !ticket.token_auth_tag
    ) {
        throw new Error("TICKET_TOKEN_UNAVAILABLE");
    }

    const rawToken = decryptTicketToken({
        ciphertext: ticket.token_ciphertext,
        iv: ticket.token_iv,
        authTag: ticket.token_auth_tag
    });

    return QRCode.toBuffer(rawToken, {
        type: "png",
        errorCorrectionLevel: "M",
        width: 300,
        margin: 2
    });
}