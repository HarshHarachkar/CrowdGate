import { pool } from "../database/database.js";

import type {
    CreateEventInput
} from "../validators/event.validator.js";

import type {
    UpdateEventInput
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
export async function getPublishedEvents(): Promise<EventRecord[]> {

    const query = `
        SELECT
            id,
            organizer_id,
            title,
            description,
            venue,
            starts_at,
            ends_at,
            capacity,
            status
        FROM events
        WHERE status = 'PUBLISHED'
        ORDER BY starts_at ASC, id ASC
        LIMIT 100
    `;

    const result = await pool.query<EventRecord>(query);

    return result.rows;
}
export async function getOrganizerEvents(
    organizerId: string
): Promise<EventRecord[]> {

    const query = `
        SELECT
            id,
            organizer_id,
            title,
            description,
            venue,
            starts_at,
            ends_at,
            capacity,
            status
        FROM events
        WHERE organizer_id = $1
        ORDER BY created_at DESC, id DESC
        LIMIT 100
    `;

    const result = await pool.query<EventRecord>(
        query,
        [organizerId]
    );

    return result.rows;
}
export async function getPublishedEventById(
    eventId: string
): Promise<EventRecord | null> {

    const query = `
        SELECT
            id,
            organizer_id,
            title,
            description,
            venue,
            starts_at,
            ends_at,
            capacity,
            status
        FROM events
        WHERE id = $1
          AND status = 'PUBLISHED'
        LIMIT 1
    `;

    const result = await pool.query<EventRecord>(
        query,
        [eventId]
    );

    return result.rows[0] ?? null;
}
export async function findOwnedEvent(
    eventId: string,
    organizerId: string
): Promise<EventRecord | null> {

    const query = `
        SELECT
            id,
            organizer_id,
            title,
            description,
            venue,
            starts_at,
            ends_at,
            capacity,
            status
        FROM events
        WHERE id = $1
          AND organizer_id = $2
    `;

    const result = await pool.query<EventRecord>(
        query,
        [eventId, organizerId]
    );

    return result.rows[0] ?? null;
}
export async function updateDraftEvent(
    eventId: string,
    organizerId: string,
    data: UpdateEventInput
): Promise<EventRecord | null> {

    const query = `
        UPDATE events
        SET
            title = COALESCE($3, title),
            description = CASE
                WHEN $4::BOOLEAN
                THEN $5::TEXT
                ELSE description
            END,
            venue = COALESCE($6, venue),
            starts_at = COALESCE($7, starts_at),
            ends_at = COALESCE($8, ends_at),
            capacity = COALESCE($9, capacity)
        WHERE id = $1
          AND organizer_id = $2
          AND status = 'DRAFT'
        RETURNING *
    `;

    const values = [
        eventId,
        organizerId,
        data.title ?? null,
        data.description !== undefined,
        data.description ?? null,
        data.venue ?? null,
        data.startsAt ?? null,
        data.endsAt ?? null,
        data.capacity ?? null
    ];

    const result = await pool.query<EventRecord>(
        query,
        values
    );

    return result.rows[0] ?? null;
}
export async function publishDraftEvent(
    eventId: string,
    organizerId: string
): Promise<EventRecord | null> {

    const query = `
        UPDATE events
        SET status = 'PUBLISHED'
        WHERE id = $1
          AND organizer_id = $2
          AND status = 'DRAFT'
          AND ends_at > NOW()
        RETURNING *
    `;

    const result = await pool.query<EventRecord>(
        query,
        [eventId, organizerId]
    );

    return result.rows[0] ?? null;
}
export async function cancelExistingEvent(
    eventId: string,
    organizerId: string
): Promise<EventRecord | null> {

    const query = `
        UPDATE events
        SET status = 'CANCELLED'
        WHERE id = $1
          AND organizer_id = $2
          AND status IN ('DRAFT', 'PUBLISHED')
        RETURNING *
    `;

    const result = await pool.query<EventRecord>(
        query,
        [eventId, organizerId]
    );

    return result.rows[0] ?? null;
}