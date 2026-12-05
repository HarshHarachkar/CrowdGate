import { pool } from "../database/database.js";

import {
    insertScanLog
} from "./scanLog.repository.js";

import type {
    ScanResult
} from "./scanLog.repository.js";

// ========================================
// VERIFICATION TYPES
// ========================================

export type VerificationFailureCode =
    | "INVALID_TICKET"
    | "ALREADY_USED"
    | "TICKET_CANCELLED"
    | "EVENT_NOT_ACTIVE"
    | "GATE_NOT_AUTHORIZED";

export type VerificationResult =
    | {
        approved: true;
        ticket: {
            id: string;
            eventId: string;
            categoryId: string;
            gateId: string;
            status: "USED";
        };
    }
    | {
        approved: false;
        code: VerificationFailureCode;
    };

// ========================================
// VERIFY AND REDEEM TICKET
// ========================================

export async function verifyAndRedeemTicket(
    tokenHash: string,
    gateId: string,
    staffId: string
): Promise<VerificationResult> {

    const client = await pool.connect();

    try {

        // ====================================
        // STEP 1: BEGIN TRANSACTION
        // ====================================

        await client.query("BEGIN");

        // ====================================
        // STEP 2: FIND GATE AND STAFF ASSIGNMENT
        // ====================================

        const gateResult = await client.query<{
            event_id: string;
            is_active: boolean;
            is_assigned: boolean;
        }>(
            `
            SELECT
                g.event_id,
                g.is_active,

                EXISTS (
                    SELECT 1
                    FROM staff_assignments sa

                    JOIN users u
                        ON u.id = sa.staff_id

                    WHERE sa.gate_id = g.id
                      AND sa.event_id = g.event_id
                      AND sa.staff_id = $2
                      AND sa.is_active = TRUE
                      AND u.role = 'STAFF'

                ) AS is_assigned

            FROM gates g

            WHERE g.id = $1

            LIMIT 1
            `,
            [gateId, staffId]
        );

        const gate = gateResult.rows[0];

        // ====================================
        // STEP 3: HANDLE NONEXISTENT GATE
        // ====================================

        // The scan_logs table requires an existing
        // gate because of its foreign-key constraints.

        if (!gate) {

            await client.query("ROLLBACK");

            return {
                approved: false,
                code: "GATE_NOT_AUTHORIZED"
            };
        }

        // ====================================
        // STEP 4: HANDLE UNAUTHORIZED GATE
        // ====================================

        // This includes:
        // - Staff not assigned to the gate.
        // - Staff assignment is inactive.
        // - Gate is inactive.
        // - Staff account no longer has STAFF role.

        if (!gate.is_active || !gate.is_assigned) {

            await insertScanLog(client, {

                ticketId: null,

                eventId: gate.event_id,

                gateId,

                staffId,

                result: "UNAUTHORIZED",

                failureReason: "GATE_NOT_AUTHORIZED"
            });

            await client.query("COMMIT");

            return {
                approved: false,
                code: "GATE_NOT_AUTHORIZED"
            };
        }

        // ====================================
        // STEP 5: IDENTIFY SCAN EVENT
        // ====================================

        const scanEventId = gate.event_id;

        // ====================================
        // STEP 6: REUSABLE DENIAL FUNCTION
        // ====================================

        async function deny(
            code: VerificationFailureCode,
            ticketId: string | null,
            result: ScanResult
        ): Promise<VerificationResult> {

            await insertScanLog(client, {

                ticketId,

                eventId: scanEventId,

                gateId,

                staffId,

                result,

                failureReason: code
            });

            await client.query("COMMIT");

            return {
                approved: false,
                code
            };
        }

        // ====================================
        // STEP 7: FIND AND LOCK TICKET
        // ====================================

        const ticketResult = await client.query<{
            id: string;
            event_id: string;
            category_id: string;
            status: string;
        }>(
            `
            SELECT
                id,
                event_id,
                category_id,
                status

            FROM tickets

            WHERE token_hash = $1

            FOR UPDATE
            `,
            [tokenHash]
        );

        const ticket = ticketResult.rows[0];

        // ====================================
        // STEP 8: INVALID TICKET
        // ====================================

        if (!ticket) {

            return deny(
                "INVALID_TICKET",
                null,
                "INVALID"
            );
        }

        // ====================================
        // STEP 9: WRONG EVENT
        // ====================================

        if (ticket.event_id !== scanEventId) {

            // Keep ticketId NULL because the ticket
            // belongs to another event.

            return deny(
                "GATE_NOT_AUTHORIZED",
                null,
                "WRONG_GATE"
            );
        }

        // ====================================
        // STEP 10: CHECK TICKET STATUS
        // ====================================

        if (ticket.status === "USED") {

            return deny(
                "ALREADY_USED",
                ticket.id,
                "ALREADY_USED"
            );
        }

        if (ticket.status !== "ACTIVE") {

            return deny(
                "TICKET_CANCELLED",
                ticket.id,
                "CANCELLED"
            );
        }

        // ====================================
        // STEP 11: CHECK EVENT STATUS
        // ====================================

        const eventResult = await client.query(
            `
            SELECT id

            FROM events

            WHERE id = $1
              AND status = 'PUBLISHED'
              AND starts_at <= NOW()
              AND ends_at > NOW()

            FOR SHARE
            `,
            [ticket.event_id]
        );

        if (eventResult.rowCount === 0) {

            return deny(
                "EVENT_NOT_ACTIVE",
                ticket.id,
                "EXPIRED"
            );
        }

        // ====================================
        // STEP 12: CHECK GATE PERMISSIONS
        // ====================================

        const permissionResult = await client.query(
            `
            SELECT id

            FROM ticket_gate_permissions

            WHERE event_id = $1
              AND category_id = $2
              AND gate_id = $3

            LIMIT 1
            `,
            [
                ticket.event_id,
                ticket.category_id,
                gateId
            ]
        );

        if (permissionResult.rowCount === 0) {

            return deny(
                "GATE_NOT_AUTHORIZED",
                ticket.id,
                "WRONG_GATE"
            );
        }

        // ====================================
        // STEP 13: REDEEM TICKET ATOMICALLY
        // ====================================

        const updateResult = await client.query<{
            id: string;
            event_id: string;
            category_id: string;
        }>(
            `
            UPDATE tickets

            SET
                status = 'USED',
                used_at = NOW(),
                used_gate_id = $2

            WHERE id = $1
              AND event_id = $3
              AND status = 'ACTIVE'

            RETURNING
                id,
                event_id,
                category_id
            `,
            [
                ticket.id,
                gateId,
                ticket.event_id
            ]
        );

        const updatedTicket = updateResult.rows[0];

        if (!updatedTicket) {

            return deny(
                "ALREADY_USED",
                ticket.id,
                "ALREADY_USED"
            );
        }

        // ====================================
        // STEP 14: RECORD APPROVED SCAN
        // ====================================

        await insertScanLog(client, {

            ticketId: updatedTicket.id,

            eventId: ticket.event_id,

            gateId,

            staffId,

            result: "APPROVED",

            failureReason: null
        });

        // ====================================
        // STEP 15: COMMIT TRANSACTION
        // ====================================

        await client.query("COMMIT");

        return {
            approved: true,

            ticket: {
                id: updatedTicket.id,
                eventId: updatedTicket.event_id,
                categoryId: updatedTicket.category_id,
                gateId,
                status: "USED"
            }
        };

    } catch (error) {

        // Roll back if verification or logging fails.
        await client.query("ROLLBACK");

        throw error;

    } finally {

        // Always release the database connection.
        client.release();
    }
}