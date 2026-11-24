import { pool } from "../database/database.js";

export interface TicketRecord {
    id: string;
    event_id: string;
    attendee_id: string;
    category_id: string;
    status: string;
    issued_at: Date;
}

export async function createTicket(
    eventId: string,
    organizerId: string,
    attendeeId: string,
    categoryId: string,
    tokenHash: string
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
                token_hash
            )
            VALUES ($1, $2, $3, $4)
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
                tokenHash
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