import { pool } from "../database/database.js";
export interface GatePermissionRecord {
    id: string;
    event_id: string;
    category_id: string;
    gate_id: string;
}
export async function createGatePermission(
    eventId: string,
    organizerId: string,
    categoryId: string,
    gateId: string
): Promise<GatePermissionRecord | null> {

    const query = `
        INSERT INTO ticket_gate_permissions (
            event_id,
            category_id,
            gate_id
        )

        SELECT
            e.id,
            tc.id,
            g.id

        FROM events e

        INNER JOIN ticket_categories tc
            ON tc.event_id = e.id

        INNER JOIN gates g
            ON g.event_id = e.id

        WHERE e.id = $1
          AND e.organizer_id = $2
          AND e.status = 'DRAFT'

          AND tc.id = $3

          AND g.id = $4
          AND g.is_active = TRUE

        RETURNING
            id,
            event_id,
            category_id,
            gate_id
    `;

    const values = [
        eventId,
        organizerId,
        categoryId,
        gateId
    ];

    const result = await pool.query<GatePermissionRecord>(
        query,
        values
    );

    return result.rows[0] ?? null;
}
export async function getGatePermissions(
    eventId: string,
    organizerId: string
): Promise<GatePermissionRecord[]> {

    const query = `
        SELECT
            tgp.id,
            tgp.event_id,
            tgp.category_id,
            tgp.gate_id

        FROM ticket_gate_permissions tgp

        INNER JOIN events e
            ON e.id = tgp.event_id

        WHERE tgp.event_id = $1
          AND e.organizer_id = $2

        ORDER BY tgp.id ASC
    `;

    const result = await pool.query<GatePermissionRecord>(
        query,
        [eventId, organizerId]
    );

    return result.rows;
}
