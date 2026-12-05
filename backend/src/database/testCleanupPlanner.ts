import { readFile } from "node:fs/promises";

import { pool } from "./database.js";

// ========================================
// CROWDGATE TEST CLEANUP PLANNER
// ========================================

// IMPORTANT:
//
// This module is READ-ONLY.
//
// It does not delete users, events,
// tickets, scan logs, or any other data.

// ========================================
// CONFIGURATION
// ========================================

const EXPECTED_DATABASE = "crowdgate_test_db";

const MANIFEST_FILE = new URL(
    "../../database/test-fixtures.json",
    import.meta.url
);

// ========================================
// TYPES
// ========================================

export interface TestFixture {
    email: string;
    source: "automated-test";
}

export interface FixtureManifest {
    version: number;
    database: string;
    fixtures: TestFixture[];
}

export interface CleanupPreview {
    registeredFixtures: number;
    matchedUsers: number;
    missingUsers: number;
    relatedEvents: number;
    relatedTickets: number;
    relatedStaffAssignments: number;
    relatedScanLogs: number;
}

// ========================================
// DATABASE SAFETY
// ========================================

export async function verifyCleanupDatabase():
    Promise<void> {

    if (process.env.NODE_ENV !== "test") {
        throw new Error(
            "Cleanup planning requires NODE_ENV=test"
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
            "DATABASE SAFETY ERROR: Unexpected database"
        );
    }
}

// ========================================
// VALIDATE FIXTURE MANIFEST
// ========================================

export function validateFixtureManifest(
    input: unknown
): FixtureManifest {

    if (
        typeof input !== "object" ||
        input === null ||
        Array.isArray(input)
    ) {
        throw new Error(
            "Invalid fixture manifest"
        );
    }

    const data = input as Record<
        string,
        unknown
    >;

    if (data.version !== 1) {
        throw new Error(
            "Unsupported fixture manifest version"
        );
    }

    if (
        data.database !==
        EXPECTED_DATABASE
    ) {
        throw new Error(
            "Fixture manifest database mismatch"
        );
    }

    if (!Array.isArray(data.fixtures)) {
        throw new Error(
            "Fixture manifest must contain fixtures array"
        );
    }

    const fixtures: TestFixture[] = [];

    const seenEmails = new Set<string>();

    for (const item of data.fixtures) {

        if (
            typeof item !== "object" ||
            item === null ||
            Array.isArray(item)
        ) {
            throw new Error(
                "Invalid fixture entry"
            );
        }

        const fixture = item as Record<
            string,
            unknown
        >;

        if (
            fixture.source !==
            "automated-test"
        ) {
            throw new Error(
                "Fixture source must be automated-test"
            );
        }

        if (
            typeof fixture.email !==
            "string"
        ) {
            throw new Error(
                "Fixture email must be a string"
            );
        }

        // Only explicitly generated fixture
        // addresses are accepted.
        //
        // This is a naming restriction,
        // not independent proof of ownership.

        const emailPattern =
            /^cg-fixture-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}@example\.com$/;

        if (
            !emailPattern.test(
                fixture.email
            )
        ) {
            throw new Error(
                `Invalid test fixture email: ${fixture.email}`
            );
        }

        if (
            seenEmails.has(
                fixture.email
            )
        ) {
            throw new Error(
                "Duplicate fixture email"
            );
        }

        seenEmails.add(
            fixture.email
        );

        fixtures.push({
            email: fixture.email,
            source: "automated-test"
        });
    }

    return {
        version: 1,
        database: EXPECTED_DATABASE,
        fixtures
    };
}

// ========================================
// READ FIXTURE MANIFEST
// ========================================

export async function readFixtureManifest():
    Promise<FixtureManifest> {

    const content = await readFile(
        MANIFEST_FILE,
        "utf8"
    );

    const parsed: unknown = JSON.parse(
        content.replace(/^\uFEFF/, "")
    );

    return validateFixtureManifest(
        parsed
    );
}

// ========================================
// GENERATE CLEANUP PREVIEW
// ========================================

export async function generateCleanupPreview(
    manifest: FixtureManifest
): Promise<CleanupPreview> {

    await verifyCleanupDatabase();

    // Revalidate even when the caller supplies
    // an object directly instead of reading
    // it from the JSON manifest.

    const validated =
        validateFixtureManifest(manifest);

    const emails = validated.fixtures.map(
        (fixture) => fixture.email
    );

    // Empty manifest means no deletion
    // candidates. Do not query or modify
    // unrelated application records.

    if (emails.length === 0) {

        return {
            registeredFixtures: 0,
            matchedUsers: 0,
            missingUsers: 0,
            relatedEvents: 0,
            relatedTickets: 0,
            relatedStaffAssignments: 0,
            relatedScanLogs: 0
        };
    }

    const result = await pool.query<{
        matched_users: string;
        related_events: string;
        related_tickets: string;
        related_staff_assignments: string;
        related_scan_logs: string;
    }>(
        `
        WITH fixture_users AS (

            SELECT id

            FROM users

            WHERE email = ANY($1::TEXT[])

        ),

        fixture_events AS (

            SELECT id

            FROM events

            WHERE organizer_id IN (
                SELECT id FROM fixture_users
            )

        ),

        fixture_tickets AS (

            SELECT id

            FROM tickets

            WHERE attendee_id IN (
                SELECT id FROM fixture_users
            )

            OR event_id IN (
                SELECT id FROM fixture_events
            )

        )

        SELECT

            (
                SELECT COUNT(*)::TEXT
                FROM fixture_users
            ) AS matched_users,

            (
                SELECT COUNT(*)::TEXT
                FROM fixture_events
            ) AS related_events,

            (
                SELECT COUNT(*)::TEXT
                FROM fixture_tickets
            ) AS related_tickets,

            (
                SELECT COUNT(*)::TEXT
                FROM staff_assignments
                WHERE staff_id IN (
                    SELECT id FROM fixture_users
                )
                OR event_id IN (
                    SELECT id FROM fixture_events
                )
            ) AS related_staff_assignments,

            (
                SELECT COUNT(*)::TEXT
                FROM scan_logs
                WHERE staff_id IN (
                    SELECT id FROM fixture_users
                )
                OR event_id IN (
                    SELECT id FROM fixture_events
                )
                OR ticket_id IN (
                    SELECT id FROM fixture_tickets
                )
            ) AS related_scan_logs
        `,
        [emails]
    );

    const row = result.rows[0];

    const matchedUsers = Number(
        row?.matched_users ?? 0
    );

    return {
        registeredFixtures: emails.length,

        matchedUsers,

        missingUsers:
            emails.length - matchedUsers,

        relatedEvents: Number(
            row?.related_events ?? 0
        ),

        relatedTickets: Number(
            row?.related_tickets ?? 0
        ),

        relatedStaffAssignments: Number(
            row?.related_staff_assignments ?? 0
        ),

        relatedScanLogs: Number(
            row?.related_scan_logs ?? 0
        )
    };
}

// ========================================
// DISPLAY CLEANUP PREVIEW
// ========================================

export async function showCleanupPreview():
    Promise<void> {

    await verifyCleanupDatabase();

    const manifest =
        await readFixtureManifest();

    const preview =
        await generateCleanupPreview(
            manifest
        );

    console.log(
        "\n========================================"
    );

    console.log(
        " CROWDGATE TEST CLEANUP PREVIEW"
    );

    console.log(
        "========================================"
    );

    console.log(
        "\nDatabase: crowdgate_test_db"
    );

    console.log(
        `Registered fixtures: ${preview.registeredFixtures}`
    );

    console.log(
        `Matched users: ${preview.matchedUsers}`
    );

    console.log(
        `Missing users: ${preview.missingUsers}`
    );

    console.log(
        `Related events: ${preview.relatedEvents}`
    );

    console.log(
        `Related tickets: ${preview.relatedTickets}`
    );

    console.log(
        `Related staff assignments: ${preview.relatedStaffAssignments}`
    );

    console.log(
        `Related scan logs: ${preview.relatedScanLogs}`
    );

    console.log(
        "\n----------------------------------------"
    );

    console.log(
        "READ-ONLY PREVIEW COMPLETE"
    );

    console.log(
        "No records were deleted."
    );

    console.log(
        "No database schema was modified."
    );

    console.log(
        "Migration history remains unchanged."
    );

    console.log(
        "Fixture names alone do not prove ownership."
    );

    console.log(
        "Cleanup execution is disabled."
    );

    console.log(
        "----------------------------------------\n"
    );
}