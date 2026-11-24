import { pool } from "../database/database.js";

import type {
    CreateEventInput
} from "../validators/event.validator.js";

export interface EventRecord {
    id: string;
    organizer_id: string;
    title: string;
    description: string | null;
    venue: string;
    starts_at: Date;
    ends_at: Date;
    capacity: number;
    status: string;
}

export async function createEvent(
    data: CreateEventInput,
    organizerId: string
): Promise<EventRecord> {

    const query = `
        INSERT INTO events (
            organizer_id,
            title,
            description,
            venue,
            starts_at,
            ends_at,
            capacity,
            status
        )
        VALUES (
            $1, $2, $3, $4,
            $5, $6, $7, 'DRAFT'
        )
        RETURNING
            id,
            organizer_id,
            title,
            description,
            venue,
            starts_at,
            ends_at,
            capacity,
            status
    `;

    const values = [
        organizerId,
        data.title,
        data.description ?? null,
        data.venue,
        data.startsAt,
        data.endsAt,
        data.capacity
    ];

    const result = await pool.query<EventRecord>(
        query,
        values
    );

    return result.rows[0];
}