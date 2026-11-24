import { pool } from "../database/database.js";

export interface StaffAssignmentRecord {
    id: string;
    staff_id: string;
    event_id: string;
    gate_id: string;
    is_active: boolean;
}

export async function createStaffAssignment(
    eventId: string,
    organizerId: string,
    staffId: string,
    gateId: string
): Promise<StaffAssignmentRecord | null> {

    const query = `
        INSERT INTO staff_assignments (
            staff_id,
            event_id,
            gate_id
        )
        SELECT
            u.id,
            e.id,
            g.id
        FROM events e
        INNER JOIN gates g
            ON g.event_id = e.id
        INNER JOIN users u
            ON u.id = $3
        WHERE e.id = $1
          AND e.organizer_id = $2
          AND e.status = 'DRAFT'
          AND g.id = $4
          AND g.is_active = TRUE
          AND u.role = 'STAFF'
        RETURNING
            id,
            staff_id,
            event_id,
            gate_id,
            is_active
    `;

    const values = [
        eventId,
        organizerId,
        staffId,
        gateId
    ];

    const result =
        await pool.query<StaffAssignmentRecord>(
            query,
            values
        );

    return result.rows[0] ?? null;
}
export async function getEventStaffAssignments(
    eventId: string,
    organizerId: string
): Promise<StaffAssignmentRecord[]> {

    const query = `
        SELECT
            sa.id,
            sa.staff_id,
            sa.event_id,
            sa.gate_id,
            sa.is_active
        FROM staff_assignments sa
        INNER JOIN events e
            ON e.id = sa.event_id
        WHERE sa.event_id = $1
          AND e.organizer_id = $2
        ORDER BY sa.id ASC
    `;

    const result = await pool.query<StaffAssignmentRecord>(
        query,
        [eventId, organizerId]
    );

    return result.rows;
}
export async function deactivateStaffAssignment(
    eventId: string,
    assignmentId: string,
    organizerId: string
): Promise<StaffAssignmentRecord | null> {

    const query = `
        UPDATE staff_assignments sa
        SET is_active = FALSE
        FROM events e
        WHERE sa.id = $2
          AND sa.event_id = $1
          AND e.id = sa.event_id
          AND e.organizer_id = $3
          AND e.status = 'DRAFT'
          AND sa.is_active = TRUE
        RETURNING
            sa.id,
            sa.staff_id,
            sa.event_id,
            sa.gate_id,
            sa.is_active
    `;

    const result = await pool.query<StaffAssignmentRecord>(
        query,
        [eventId, assignmentId, organizerId]
    );

    return result.rows[0] ?? null;
}
export async function reactivateStaffAssignment(
    eventId: string,
    assignmentId: string,
    organizerId: string
): Promise<StaffAssignmentRecord | null> {

    const query = `
        UPDATE staff_assignments sa
        SET is_active = TRUE
        FROM events e, gates g, users u
        WHERE sa.id = $2
          AND sa.event_id = $1
          AND e.id = sa.event_id
          AND e.organizer_id = $3
          AND e.status = 'DRAFT'
          AND g.id = sa.gate_id
          AND g.event_id = sa.event_id
          AND g.is_active = TRUE
          AND u.id = sa.staff_id
          AND u.role = 'STAFF'
          AND sa.is_active = FALSE
        RETURNING
            sa.id,
            sa.staff_id,
            sa.event_id,
            sa.gate_id,
            sa.is_active
    `;

    const result = await pool.query<StaffAssignmentRecord>(
        query,
        [eventId, assignmentId, organizerId]
    );

    return result.rows[0] ?? null;
}