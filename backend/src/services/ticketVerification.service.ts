import {
    createHash
} from "node:crypto";

import {
    verifyAndRedeemTicket
} from "../repositories/ticketVerification.repository.js";

import type {
    VerifyTicketInput
} from "../validators/ticketVerification.validator.js";

export async function verifyTicket(
    staffId: string,
    data: VerifyTicketInput
) {
    // Normalize the hexadecimal token.

    const normalizedToken = data.token.toLowerCase();

    // Hash the submitted QR token.

    const tokenHash = createHash("sha256")
        .update(normalizedToken)
        .digest("hex");

    // Ask PostgreSQL to verify and redeem it.

    return verifyAndRedeemTicket(
        tokenHash,
        data.gateId,
        staffId
    );
}