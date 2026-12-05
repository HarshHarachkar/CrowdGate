import { readdir, readFile } from "node:fs/promises";

import { pool } from "./database.js";

import {
    validateFixtureOwnership
} from "./testFixtureOwnership.js";

import type {
    FixtureOwnershipRecord
} from "./testFixtureOwnership.js";

// ========================================
// CONFIGURATION
// ========================================

const EXPECTED_DATABASE = "crowdgate_test_db";

const OWNERSHIP_DIRECTORY = new URL(
    "../../database/fixture-ownership/",
    import.meta.url
);

// ========================================
// TYPES
// ========================================

export interface OwnershipPreview {
    registeredFixtures: number;
    verifiedUsers: number;
    organizedEvents: number;
    attendeeTickets: number;
    eventTickets: number;
    otherAttendeeTickets: number;
    staffAssignments: number;
    scanLogsAsStaff: number;
}

// ========================================
// VERIFY DATABASE
// ========================================

async function verifyDatabase(): Promise<void> {

    if (process.env.NODE_ENV !== "test") {
        throw new Error(
            "Ownership preview requires NODE_ENV=test"
        );
    }

    const result = await pool.query<{
        database_name: string;
    }>(
        "SELECT current_database() AS database_name"
    );

    if (
        result.rows[0]?.database_name !==
        EXPECTED_DATABASE
    ) {
        throw new Error(
            "DATABASE SAFETY ERROR: Wrong database"
        );
    }
}

// ========================================
// READ OWNERSHIP FILES
// ========================================

export async function readOwnershipRegistry():
    Promise<FixtureOwnershipRecord[]> {

    await verifyDatabase();

    let filenames: string[];

    try {

        filenames = await readdir(
            OWNERSHIP_DIRECTORY
        );

    } catch (error: unknown) {

        // An absent directory means no
        // ownership files have been created.

        if (
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            error.code === "ENOENT"
        ) {
            return [];
        }

        throw error;
    }

    const jsonFiles = filenames
        .filter(name => name.endsWith(".json"))
        .sort();

    const records: FixtureOwnershipRecord[] = [];

    const fixtureIds = new Set<string>();

    const userIds = new Set<string>();

    const emails = new Set<string>();

    for (const filename of jsonFiles) {

        const fileUrl = new URL(
            filename,
            OWNERSHIP_DIRECTORY
        );

        const content = await readFile(
            fileUrl,
            "utf8"
        );

        const parsed: unknown = JSON.parse(
            content.replace(/^\uFEFF/, "")
        );

        const record = validateFixtureOwnership(
            parsed
        );

        // Validate the relationship between
        // the filename and its fixture ID.

        if (
            filename !== `${record.fixtureId}.json`
        ) {
            throw new Error(
                `Ownership filename mismatch: ${filename}`
            );
        }

        // Prevent multiple ownership files
        // from claiming the same user.

        if (
            fixtureIds.has(record.fixtureId) ||
            userIds.has(record.userId) ||
            emails.has(record.email)
        ) {
            throw new Error(
                "Duplicate fixture ownership detected"
            );
        }

        fixtureIds.add(record.fixtureId);

        userIds.add(record.userId);

        emails.add(record.email);

        records.push(record);
    }

    return records;
}

// ========================================
// VERIFY REGISTERED USERS
// ========================================

export async function generateOwnershipPreview():
    Promise<OwnershipPreview> {

    await verifyDatabase();

    const records = await readOwnershipRegistry();

    if (records.length === 0) {

        return {
            registeredFixtures: 0,
            verifiedUsers: 0,
            organizedEvents: 0,
            attendeeTickets: 0,
            eventTickets: 0,
            otherAttendeeTickets: 0,
            staffAssignments: 0,
            scanLogsAsStaff: 0
        };
    }

    const ids = records.map(
        record => record.userId
    );

    const usersResult = await pool.query<{
        id: string;
        email: string;
    }>(
        `
        SELECT
            id::TEXT AS id,
            email
        FROM public.users
        WHERE id = ANY($1::BIGINT[])
        `,
        [ids]
    );

    const databaseUsers = new Map(
        usersResult.rows.map(
            user => [user.id, user.email]
        )
    );

    // Every ownership record must match
    // its exact PostgreSQL user.

    for (const record of records) {

        const actualEmail = databaseUsers.get(
            record.userId
        );

        if (actualEmail !== record.email) {
            throw new Error(
                `Ownership verification failed: ${record.fixtureId}`
            );
        }
    }

    // ====================================
    // COUNT RELATED APPLICATION RECORDS
    // ====================================

    const result = await pool.query<{
        organized_events: string;
        attendee_tickets: string;
        event_tickets: string;
        other_attendee_tickets: string;
        staff_assignments: string;
        scan_logs_as_staff: string;
    }>(
        `
        WITH owned_users AS (

            SELECT id
            FROM public.users
            WHERE id = ANY($1::BIGINT[])

        ),

        owned_events AS (

            SELECT id
            FROM public.events
            WHERE organizer_id IN (
                SELECT id FROM owned_users
            )

        )

        SELECT

            (
                SELECT COUNT(*)::TEXT
                FROM owned_events
            ) AS organized_events,

            (
                SELECT COUNT(*)::TEXT
                FROM public.tickets
                WHERE attendee_id IN (
                    SELECT id FROM owned_users
                )
            ) AS attendee_tickets,

            (
                SELECT COUNT(*)::TEXT
                FROM public.tickets
                WHERE event_id IN (
                    SELECT id FROM owned_events
                )
            ) AS event_tickets,

            (
                SELECT COUNT(*)::TEXT
                FROM public.tickets
                WHERE event_id IN (
                    SELECT id FROM owned_events
                )
                AND attendee_id NOT IN (
                    SELECT id FROM owned_users
                )
            ) AS other_attendee_tickets,

            (
                SELECT COUNT(*)::TEXT
                FROM public.staff_assignments
                WHERE staff_id IN (
                    SELECT id FROM owned_users
                )
                OR event_id IN (
                    SELECT id FROM owned_events
                )
            ) AS staff_assignments,

            (
                SELECT COUNT(*)::TEXT
                FROM public.scan_logs
                WHERE staff_id IN (
                    SELECT id FROM owned_users
                )
            ) AS scan_logs_as_staff
        `,
        [ids]
    );

    const row = result.rows[0];

    if (!row) {
        throw new Error(
            "Unable to inspect fixture relationships"
        );
    }

    return {
        registeredFixtures: records.length,

        verifiedUsers: usersResult.rows.length,

        organizedEvents:
            Number(row.organized_events),

        attendeeTickets:
            Number(row.attendee_tickets),

        eventTickets:
            Number(row.event_tickets),

        otherAttendeeTickets:
            Number(row.other_attendee_tickets),

        staffAssignments:
            Number(row.staff_assignments),

        scanLogsAsStaff:
            Number(row.scan_logs_as_staff)
    };
}

// ========================================
// DISPLAY OWNERSHIP PREVIEW
// ========================================

export async function showOwnedFixturePreview():
    Promise<void> {

    const preview =
        await generateOwnershipPreview();

    console.log(
        "\n========================================"
    );

    console.log(
        " CROWDGATE OWNERSHIP CLEANUP PREVIEW"
    );

    console.log(
        "========================================\n"
    );

    console.log(
        "Database: crowdgate_test_db\n"
    );

    console.log(
        `Registered fixtures: ${preview.registeredFixtures}`
    );

    console.log(
        `Verified users: ${preview.verifiedUsers}`
    );

    console.log(
        `Organized events: ${preview.organizedEvents}`
    );

    console.log(
        `Attendee tickets: ${preview.attendeeTickets}`
    );

    console.log(
        `Tickets at owned events: ${preview.eventTickets}`
    );

    console.log(
        `Other attendees' tickets: ${preview.otherAttendeeTickets}`
    );

    console.log(
        `Related staff assignments: ${preview.staffAssignments}`
    );

    console.log(
        `Scan logs as staff: ${preview.scanLogsAsStaff}`
    );

    console.log(
        "\n----------------------------------------"
    );

    console.log(
        "✅ Ownership records validated"
    );

    console.log(
        "✅ PostgreSQL user identities verified"
    );

    console.log(
        "✅ No database modifications performed"
    );

    console.log(
        "✅ Migration history preserved"
    );

    console.log(
        "⚠️ This is not yet a complete deletion plan."
    );

    console.log(
        "⚠️ Cross-account relationships require review."
    );

    console.log(
        "⚠️ Cleanup execution remains disabled."
    );

    console.log(
        "----------------------------------------\n"
    );
}