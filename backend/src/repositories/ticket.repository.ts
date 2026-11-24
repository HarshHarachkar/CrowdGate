import { pool } from "../database/database.js";

import type {
    EncryptedToken
} from "../services/ticketCrypto.service.js";

export interface TicketRecord {
    id: string;
    event_id: string;
    attendee_id: string;
    category_id: string;
    status: string;
    issued_at: Date;
}

export interface AttendeeTicketRecord {
    id: string;
    event_id: string;
    attendee_id: string;
    category_id: string;
    event_title: string;
    category_name: string;
    venue: string;
    starts_at: Date;
    status: string;
}

export async function getAttendeeTickets(
    attendeeId: string
): Promise<AttendeeTicketRecord[]> {

    const query = `
        SELECT
            t.id,
            t.event_id,
            t.attendee_id,
            t.category_id,
            e.title AS event_title,
            tc.name AS category_name,
            e.venue,
            e.starts_at,
            t.status
        FROM tickets t

        JOIN events e
            ON e.id = t.event_id

        JOIN ticket_categories tc
            ON tc.id = t.category_id
           AND tc.event_id = t.event_id

        WHERE t.attendee_id = $1

        ORDER BY t.issued_at DESC, t.id DESC
    `;

    const result = await pool.query<AttendeeTicketRecord>(
        query,
        [attendeeId]
    );

    return result.rows;
}

export interface EncryptedTicketRecord {
    id: string;
    token_ciphertext: string | null;
    token_iv: string | null;
    token_auth_tag: string | null;
}

export async function getEncryptedAttendeeTicket(
    ticketId: string,
    attendeeId: string
): Promise<EncryptedTicketRecord | null> {

    const query = `
        SELECT
            t.id,
            t.token_ciphertext,
            t.token_iv,
            t.token_auth_tag
        FROM tickets t
        JOIN events e
          ON e.id = t.event_id
        WHERE t.id = $1
          AND t.attendee_id = $2
          AND t.status = 'ACTIVE'
          AND e.status = 'PUBLISHED'
        LIMIT 1
    `;

    const result = await pool.query<EncryptedTicketRecord>(
        query,
        [ticketId, attendeeId]
    );

    return result.rows[0] ?? null;
}

export async function createTicket(
    eventId: string,
    organizerId: string,
    attendeeId: string,
    categoryId: string,
    tokenHash: string,
    encryptedToken: EncryptedToken
): Promise<TicketRecord | null> {

    const client = await pool.connect();

    try {

        await client.query("BEGIN");

        // 1. Verify and lock the event

        const eventResult = await client.query(
            `
            SELECT id
            FROM events
            WHERE id = $1
              AND organizer_id = $2
              AND status = 'PUBLISHED'
              AND starts_at > NOW()
            FOR SHARE
            `,
            [eventId, organizerId]
        );

        if (eventResult.rowCount === 0) {
            await client.query("ROLLBACK");
            return null;
        }

        // 2. Verify and lock the category

        const categoryResult = await client.query<{
            quota: number;
        }>(
            `
            SELECT quota
            FROM ticket_categories
            WHERE id = $1
              AND event_id = $2
            FOR UPDATE
            `,
            [categoryId, eventId]
        );

        const category = categoryResult.rows[0];

        if (!category) {
            await client.query("ROLLBACK");
            return null;
        }

        // 3. Verify attendee

        const attendeeResult = await client.query(
            `
            SELECT id
            FROM users
            WHERE id = $1
              AND role = 'ATTENDEE'
            `,
            [attendeeId]
        );

        if (attendeeResult.rowCount === 0) {
            await client.query("ROLLBACK");
            return null;
        }

        // 4. Check that the category has an active
        // permitted gate

        const permissionResult = await client.query(
            `
            SELECT tgp.id
            FROM ticket_gate_permissions tgp
            JOIN gates g
              ON g.id = tgp.gate_id
             AND g.event_id = tgp.event_id
            WHERE tgp.event_id = $1
              AND tgp.category_id = $2
              AND g.is_active = TRUE
            LIMIT 1
            `,
            [eventId, categoryId]
        );

        if (permissionResult.rowCount === 0) {
            await client.query("ROLLBACK");
            return null;
        }

        // 5. Count previously issued tickets

        const countResult = await client.query<{
            issued_count: number;
        }>(
            `
            SELECT COUNT(*)::INTEGER AS issued_count
            FROM tickets
            WHERE event_id = $1
              AND category_id = $2
            `,
            [eventId, categoryId]
        );

        const issuedCount =
            countResult.rows[0].issued_count;

        // 6. Enforce category quota

        if (issuedCount >= category.quota) {
            throw new Error("TICKET_QUOTA_EXCEEDED");
        }

        // 7. Insert ticket

       const result = await client.query<TicketRecord>(
    `
    INSERT INTO tickets (
        event_id,
        attendee_id,
        category_id,
        token_hash,
        token_ciphertext,
        token_iv,
        token_auth_tag
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    RETURNING
        id,
        event_id,
        attendee_id,
        category_id,
        status,
        issued_at
    `,
    [
        eventId,
        attendeeId,
        categoryId,
        tokenHash,
        encryptedToken.ciphertext,
        encryptedToken.iv,
        encryptedToken.authTag
    ]
);

        await client.query("COMMIT");

        return result.rows[0];

    } catch (error) {

        await client.query("ROLLBACK");
        throw error;

    } finally {

        client.release();

    }
}