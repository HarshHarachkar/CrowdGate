import { pool } from "./database.js";

// ========================================
// CROWDGATE TEST FIXTURE INSPECTOR
// ========================================

// READ-ONLY INSPECTION
//
// This file does not:
// - Delete records
// - Truncate tables
// - Change database schema
// - Modify migration history

const EXPECTED_DATABASE = "crowdgate_test_db";

// ========================================
// VERIFY DATABASE
// ========================================

export async function verifyFixtureDatabase():
    Promise<void> {

    if (process.env.NODE_ENV !== "test") {

        throw new Error(
            "Fixture inspection requires NODE_ENV=test"
        );
    }

    const result = await pool.query<{
        database_name: string;
    }>(
        `
        SELECT current_database()
            AS database_name
        `
    );

    const databaseName =
        result.rows[0]?.database_name;

    if (databaseName !== EXPECTED_DATABASE) {

        throw new Error(
            `DATABASE SAFETY ERROR: Expected ${EXPECTED_DATABASE}, received ${databaseName}`
        );
    }
}

// ========================================
// DATABASE RECORD COUNTS
// ========================================

export interface TableCount {
    table_name: string;
    records: string;
}

export async function getFixtureTableCounts():
    Promise<TableCount[]> {

    const result = await pool.query<TableCount>(
        `
        SELECT
            'users' AS table_name,
            COUNT(*)::TEXT AS records
        FROM users

        UNION ALL

        SELECT
            'events',
            COUNT(*)::TEXT
        FROM events

        UNION ALL

        SELECT
            'gates',
            COUNT(*)::TEXT
        FROM gates

        UNION ALL

        SELECT
            'ticket_categories',
            COUNT(*)::TEXT
        FROM ticket_categories

        UNION ALL

        SELECT
            'staff_assignments',
            COUNT(*)::TEXT
        FROM staff_assignments

        UNION ALL

        SELECT
            'ticket_gate_permissions',
            COUNT(*)::TEXT
        FROM ticket_gate_permissions

        UNION ALL

        SELECT
            'tickets',
            COUNT(*)::TEXT
        FROM tickets

        UNION ALL

        SELECT
            'scan_logs',
            COUNT(*)::TEXT
        FROM scan_logs
        `
    );

    return result.rows;
}

// ========================================
// IDENTIFY KNOWN TEST USER PATTERNS
// ========================================

export interface FixturePatternCount {
    fixture_pattern: string;
    records: string;
}

export async function getKnownFixturePatterns():
    Promise<FixturePatternCount[]> {

    const result =
        await pool.query<FixturePatternCount>(
            `
            SELECT
                'audit-security-' AS fixture_pattern,
                COUNT(*)::TEXT AS records

            FROM users

            WHERE email LIKE 'audit-security-%'
            `
        );

    return result.rows;
}

// ========================================
// INSPECT AUDIT SECURITY FIXTURES
// ========================================

export interface FixtureRelationshipCounts {
    users: string;
    organized_events: string;
    tickets_as_attendee: string;
    staff_assignments: string;
    scan_logs_as_staff: string;
}

export async function getFixtureRelationships():
    Promise<FixtureRelationshipCounts> {

    const result =
        await pool.query<FixtureRelationshipCounts>(
            `
            WITH fixture_users AS (
                SELECT id
                FROM users
                WHERE email LIKE 'audit-security-%'
            )

            SELECT

                (
                    SELECT COUNT(*)::TEXT
                    FROM fixture_users
                ) AS users,

                (
                    SELECT COUNT(*)::TEXT
                    FROM events
                    WHERE organizer_id IN (
                        SELECT id FROM fixture_users
                    )
                ) AS organized_events,

                (
                    SELECT COUNT(*)::TEXT
                    FROM tickets
                    WHERE attendee_id IN (
                        SELECT id FROM fixture_users
                    )
                ) AS tickets_as_attendee,

                (
                    SELECT COUNT(*)::TEXT
                    FROM staff_assignments
                    WHERE staff_id IN (
                        SELECT id FROM fixture_users
                    )
                ) AS staff_assignments,

                (
                    SELECT COUNT(*)::TEXT
                    FROM scan_logs
                    WHERE staff_id IN (
                        SELECT id FROM fixture_users
                    )
                ) AS scan_logs_as_staff
            `
        );

    return result.rows[0];
}

// ========================================
// READ-ONLY REPORT
// ========================================

export async function inspectTestFixtures():
    Promise<void> {

    await verifyFixtureDatabase();

    console.log(
        "\n========================================"
    );

    console.log(
        " CROWDGATE TEST FIXTURE INSPECTION"
    );

    console.log(
        "========================================"
    );

    console.log(
        "\n✅ Database: crowdgate_test_db"
    );

    // ------------------------------------
    // DATABASE TABLE COUNTS
    // ------------------------------------

    const tables =
        await getFixtureTableCounts();

    console.log(
        "\nDATABASE RECORD COUNTS"
    );

    console.log(
        "----------------------------------------"
    );

    let total = 0;

    for (const table of tables) {

        const count = Number(table.records);

        total += count;

        console.log(
            `${table.table_name.padEnd(25)} ${count}`
        );
    }

    console.log(
        "----------------------------------------"
    );

    console.log(
        `Total records: ${total}`
    );

    // ------------------------------------
    // KNOWN TEST USER PATTERNS
    // ------------------------------------

    const patterns =
        await getKnownFixturePatterns();

    console.log(
        "\nKNOWN AUTOMATED TEST PATTERNS"
    );

    console.log(
        "----------------------------------------"
    );

    for (const pattern of patterns) {

        console.log(
            `${pattern.fixture_pattern.padEnd(25)} ${pattern.records}`
        );
    }

    // ------------------------------------
    // RELATED RECORDS
    // ------------------------------------

    const relationships =
        await getFixtureRelationships();

    console.log(
        "\nAUDIT SECURITY FIXTURE RELATIONSHIPS"
    );

    console.log(
        "----------------------------------------"
    );

    console.log(
        `Fixture users: ${relationships.users}`
    );

    console.log(
        `Organized events: ${relationships.organized_events}`
    );

    console.log(
        `Attendee tickets: ${relationships.tickets_as_attendee}`
    );

    console.log(
        `Staff assignments: ${relationships.staff_assignments}`
    );

    console.log(
        `Staff scan logs: ${relationships.scan_logs_as_staff}`
    );

    // ------------------------------------
    // SAFETY SUMMARY
    // ------------------------------------

    console.log(
        "\n========================================"
    );

    console.log(
        " READ-ONLY INSPECTION COMPLETE"
    );

    console.log(
        "========================================"
    );

    console.log(
        "\n✅ No database records modified"
    );

    console.log(
        "✅ No tables deleted"
    );

    console.log(
        "✅ Migration history preserved"
    );

    console.log(
        "⚠️ Matching an email pattern does not prove a record is safe to delete."
    );

    console.log(
        "⚠️ Cleanup execution is not enabled.\n"
    );
}