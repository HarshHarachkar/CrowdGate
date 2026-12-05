import QRCode from "qrcode";

import {
    createHash,
    timingSafeEqual
} from "node:crypto";

import {
    getAttendeeTickets,
    getEncryptedAttendeeTicket
} from "../repositories/ticket.repository.js";

import {
    decryptTicketToken
} from "./ticketCrypto.service.js";

// ========================================
// LIST ATTENDEE TICKETS
// ========================================

export async function listMyTickets(
    attendeeId: string
) {
    return getAttendeeTickets(attendeeId);
}

// ========================================
// GENERATE SECURE TICKET QR
// ========================================

export async function generateTicketQR(
    ticketId: string,
    attendeeId: string
): Promise<Buffer | null> {

    // STEP 1: Find active attendee ticket

    const ticket = await getEncryptedAttendeeTicket(
        ticketId,
        attendeeId
    );

    if (!ticket) {
        return null;
    }

    // STEP 2: Check encrypted token fields

    if (
        !ticket.token_ciphertext ||
        !ticket.token_iv ||
        !ticket.token_auth_tag
    ) {
        throw new Error("TICKET_TOKEN_UNAVAILABLE");
    }

    // STEP 3: Decrypt original token

    const rawToken = decryptTicketToken({
        ciphertext: ticket.token_ciphertext,
        iv: ticket.token_iv,
        authTag: ticket.token_auth_tag
    });

    // STEP 4: Validate token format

    if (!/^[0-9a-f]{64}$/.test(rawToken)) {
        throw new Error("TICKET_TOKEN_INVALID");
    }

    // STEP 5: Calculate SHA-256 hash

    const calculatedHash = createHash("sha256")
        .update(rawToken)
        .digest();

    // STEP 6: Read stored hash

    if (!/^[0-9a-f]{64}$/.test(ticket.token_hash)) {
        throw new Error("TICKET_TOKEN_INVALID");
    }

    const storedHash = Buffer.from(
        ticket.token_hash,
        "hex"
    );

    // STEP 7: Verify token integrity

    if (
        storedHash.length !== calculatedHash.length ||
        !timingSafeEqual(storedHash, calculatedHash)
    ) {
        throw new Error("TICKET_TOKEN_INVALID");
    }

    // STEP 8: Generate QR PNG

    return QRCode.toBuffer(rawToken, {
        type: "png",
        errorCorrectionLevel: "M",
        width: 300,
        margin: 2
    });
}