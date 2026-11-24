import { pool } from "../database/database.js";

export interface GateRecord {
    id: string;
    event_id: string;
    name: string;
    is_active: boolean;
}

export async function createGate(
    eventId: string,
    organizerId: string,
    gateName: string
): Promise<GateRecord | null> {

    const query = `
        INSERT INTO gates (
            event_id,
            name
        )
        SELECT
            id,
            $3
        FROM events
        WHERE id = $1
          AND organizer_id = $2
          AND status = 'DRAFT'
        RETURNING
            id,
            event_id,
            name,
            is_active
    `;

    const values = [
        eventId,
        organizerId,
        gateName
    ];

    const result = await pool.query<GateRecord>(
        query,
        values
    );

    return result.rows[0] ?? null;
}
export async function getEventGates(
    eventId: string,
    organizerId: string
): Promise<GateRecord[]> {

    const query = `
        SELECT
            g.id,
            g.event_id,
            g.name,
            g.is_active
        FROM gates g
        INNER JOIN events e
            ON g.event_id = e.id
        WHERE g.event_id = $1
          AND e.organizer_id = $2
        ORDER BY g.id ASC
    `;

    const result = await pool.query<GateRecord>(
        query,
        [eventId, organizerId]
    );

    return result.rows;
}
export async function updateGateName(
    eventId: string,
    gateId: string,
    organizerId: string,
    newName: string
): Promise<GateRecord | null> {

    const query = `
        UPDATE gates g
        SET name = $4
        FROM events e
        WHERE g.id = $2
          AND g.event_id = $1
          AND e.id = g.event_id
          AND e.organizer_id = $3
          AND e.status = 'DRAFT'
        RETURNING
            g.id,
            g.event_id,
            g.name,
            g.is_active
    `;

    const result = await pool.query<GateRecord>(
        query,
        [eventId, gateId, organizerId, newName]
    );

    return result.rows[0] ?? null;
}
export async function updateGateStatus(
    eventId: string,
    gateId: string,
    organizerId: string,
    isActive: boolean
): Promise<GateRecord | null> {

    const query = `
        UPDATE gates g
        SET is_active = $4
        FROM events e
        WHERE g.id = $2
          AND g.event_id = $1
          AND e.id = g.event_id
          AND e.organizer_id = $3
          AND e.status = 'DRAFT'
        RETURNING
            g.id,
            g.event_id,
            g.name,
            g.is_active
    `;

    const result = await pool.query<GateRecord>(
        query,
        [eventId, gateId, organizerId, isActive]
    );

    return result.rows[0] ?? null;
}