import { pool } from "../database/database.js";
export interface TicketCategoryRecord {

    id: string;

    event_id: string;

    name: string;

    quota: number;
}
export async function createTicketCategory(
    eventId: string,
    organizerId: string,
    name: string,
    quota: number
): Promise<TicketCategoryRecord | null> {

    const client = await pool.connect();

    try {

        await client.query("BEGIN");

        const eventResult = await client.query<{
            id: string;
            capacity: number;
        }>(
            `
            SELECT id, capacity
            FROM events
            WHERE id = $1
              AND organizer_id = $2
              AND status = 'DRAFT'
            FOR UPDATE
            `,
            [eventId, organizerId]
        );

        const event = eventResult.rows[0];

        if (!event) {
            await client.query("ROLLBACK");
            return null;
        }

        const quotaResult = await client.query<{
            allocated: number;
        }>(
            `
            SELECT COALESCE(SUM(quota), 0)::INTEGER
                   AS allocated
            FROM ticket_categories
            WHERE event_id = $1
            `,
            [eventId]
        );

        const allocated = quotaResult.rows[0].allocated;

        if (allocated + quota > event.capacity) {
            throw new Error("CATEGORY_CAPACITY_EXCEEDED");
        }

        const result = await client.query<TicketCategoryRecord>(
            `
            INSERT INTO ticket_categories (
                event_id,
                name,
                quota
            )
            VALUES ($1, $2, $3)
            RETURNING id, event_id, name, quota
            `,
            [eventId, name, quota]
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
export async function getEventCategories(
    eventId: string,
    organizerId: string
): Promise<TicketCategoryRecord[]> {

    const query = `
        SELECT
            tc.id,
            tc.event_id,
            tc.name,
            tc.quota
        FROM ticket_categories tc

        INNER JOIN events e
            ON e.id = tc.event_id

        WHERE tc.event_id = $1
          AND e.organizer_id = $2

        ORDER BY tc.id ASC
    `;

    const result = await pool.query<TicketCategoryRecord>(
        query,
        [eventId, organizerId]
    );

    return result.rows;
}