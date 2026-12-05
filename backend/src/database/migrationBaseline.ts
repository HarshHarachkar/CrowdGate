import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { pool } from "./database.js";

const TEST_DATABASE = "crowdgate_test_db";

const MIGRATION_DIRECTORY = new URL(
    "../../database/migrations/",
    import.meta.url
);

const REQUIRED_TABLES = [
    "users",
    "events",
    "gates",
    "ticket_categories",
    "staff_assignments",
    "ticket_gate_permissions",
    "tickets",
    "scan_logs"
];

const REQUIRED_INITIAL_CONSTRAINTS = [
    "chk_user_role",
    "chk_event_capacity",
    "chk_event_dates",
    "chk_event_status",
    "chk_category_quota",
    "chk_ticket_status",
    "chk_ticket_usage",
    "fk_ticket_category",
    "fk_ticket_used_gate",
    "fk_assignment_gate",
    "fk_permission_category",
    "fk_permission_gate",
    "fk_scan_ticket",
    "fk_scan_gate",
    "chk_scan_result"
];

const REQUIRED_INDEXES = [
    "idx_events_organizer_created",
    "idx_tickets_attendee_issued",
    "idx_tickets_event_category",
    "idx_scan_logs_event_scanned",
    "idx_staff_active_gate"
];

const BASELINE_FILES = [
    "001_initial_schema.sql",
    "002_ticket_encryption.sql",
    "004_performance_indexes.sql"
];

// ========================================
// DATABASE SAFETY
// ========================================

async function verifyDatabase(
    client: import("pg").PoolClient
): Promise<void> {

    if (process.env.NODE_ENV !== "test") {
        throw new Error(
            "Baseline requires NODE_ENV=test"
        );
    }

    const result = await client.query<{
        database_name: string;
    }>(
        "SELECT current_database() AS database_name"
    );

    if (
        result.rows[0]?.database_name !==
        TEST_DATABASE
    ) {
        throw new Error(
            "DATABASE SAFETY ERROR: Wrong database"
        );
    }

    console.log(
        "✅ Connected to crowdgate_test_db"
    );
}

// ========================================
// VERIFY EXISTING SCHEMA
// ========================================

async function verifySchema(
    client: import("pg").PoolClient
): Promise<void> {

    // ------------------------------------
    // INITIAL TABLES
    // ------------------------------------

    const tables = await client.query<{
        table_name: string;
    }>(
        `
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_type = 'BASE TABLE'
        `
    );

    const tableNames = new Set(
        tables.rows.map(
            (row) => row.table_name
        )
    );

    for (const table of REQUIRED_TABLES) {
        if (!tableNames.has(table)) {
            throw new Error(
                `Missing required table: ${table}`
            );
        }
    }

    // ------------------------------------
    // IMPORTANT INITIAL CONSTRAINTS
    // ------------------------------------

    const constraints = await client.query<{
        conname: string;
    }>(
        `
        SELECT con.conname
        FROM pg_constraint con
        JOIN pg_class rel
            ON rel.oid = con.conrelid
        JOIN pg_namespace ns
            ON ns.oid = rel.relnamespace
        WHERE ns.nspname = 'public'
        `
    );

    const constraintNames = new Set(
        constraints.rows.map(
            (row) => row.conname
        )
    );

    for (
        const constraint of
        REQUIRED_INITIAL_CONSTRAINTS
    ) {
        if (!constraintNames.has(constraint)) {
            throw new Error(
                `Missing constraint: ${constraint}`
            );
        }
    }

    console.log(
        "✅ Initial tables and key constraints verified"
    );

    // ------------------------------------
    // ENCRYPTION COLUMNS
    // ------------------------------------

    const columns = await client.query<{
        column_name: string;
    }>(
        `
        SELECT column_name
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'tickets'
        `
    );

    const columnNames = new Set(
        columns.rows.map(
            (row) => row.column_name
        )
    );

    for (const column of [
        "token_ciphertext",
        "token_iv",
        "token_auth_tag"
    ]) {
        if (!columnNames.has(column)) {
            throw new Error(
                `Missing encryption column: ${column}`
            );
        }
    }

    if (
        !constraintNames.has(
            "chk_ticket_encryption"
        )
    ) {
        throw new Error(
            "Missing ticket encryption constraint"
        );
    }

    console.log(
        "✅ Ticket encryption schema verified"
    );

    // ------------------------------------
    // PERFORMANCE INDEXES
    // ------------------------------------

    const indexes = await client.query<{
        indexname: string;
    }>(
        `
        SELECT indexname
        FROM pg_indexes
        WHERE schemaname = 'public'
        `
    );

    const indexNames = new Set(
        indexes.rows.map(
            (row) => row.indexname
        )
    );

    for (const index of REQUIRED_INDEXES) {
        if (!indexNames.has(index)) {
            throw new Error(
                `Missing performance index: ${index}`
            );
        }
    }

    console.log(
        "✅ Five performance indexes verified"
    );

    // ------------------------------------
    // CHECK LEGACY AUDIT COLUMNS
    // ------------------------------------

    const auditColumns = await client.query<{
        column_name: string;
    }>(
        `
        SELECT column_name
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'scan_logs'
          AND column_name IN (
              'decision',
              'reason'
          )
        `
    );

    if (auditColumns.rows.length > 0) {
        throw new Error(
            "Unexpected legacy audit columns; inspect Migration 003 before baselining"
        );
    }

    console.log(
        "⚠️ Migration 003 remains unresolved"
    );
}

// ========================================
// CALCULATE MIGRATION CHECKSUM
// ========================================

async function calculateChecksum(
    filename: string
): Promise<string> {

    const content = await readFile(
        new URL(
            filename,
            MIGRATION_DIRECTORY
        )
    );

    return createHash("sha256")
        .update(content)
        .digest("hex");
}

// ========================================
// BASELINE EXISTING MIGRATIONS
// ========================================

async function baselineMigrations():
    Promise<void> {

    // Check environment before connecting.

    if (process.env.NODE_ENV !== "test") {
        throw new Error(
            "Baseline is permitted only in test mode"
        );
    }

    const client = await pool.connect();

    let transactionStarted = false;

    try {

        // ====================================
        // STEP 1: VERIFY DATABASE
        // ====================================

        await verifyDatabase(client);

        // ====================================
        // STEP 2: BEGIN TRANSACTION
        // ====================================

        await client.query("BEGIN");

        transactionStarted = true;

        // Prevent simultaneous baseline writers.
        await client.query(
            "SELECT pg_advisory_xact_lock(2405, 1)"
        );

        // ====================================
        // STEP 3: VERIFY HISTORY TABLE
        // ====================================

        const history = await client.query<{
            exists: boolean;
        }>(
            `
            SELECT
                to_regclass(
                    'public.schema_migrations'
                ) IS NOT NULL AS exists
            `
        );

        if (!history.rows[0]?.exists) {
            throw new Error(
                "schema_migrations does not exist"
            );
        }

        // ====================================
        // STEP 4: VERIFY CURRENT SCHEMA
        // ====================================

        await verifySchema(client);

        // ====================================
        // STEP 5: RECORD BASELINES
        // ====================================

        for (const filename of BASELINE_FILES) {

            const checksum =
                await calculateChecksum(filename);

            const existing = await client.query<{
                checksum: string;
                status: string;
            }>(
                `
                SELECT checksum, status
                FROM schema_migrations
                WHERE filename = $1
                `,
                [filename]
            );

            if (existing.rows.length > 0) {

                const record = existing.rows[0];

                if (
                    record.checksum.trim() !== checksum ||
                    record.status !== "BASELINED"
                ) {
                    throw new Error(
                        `Migration history conflict: ${filename}`
                    );
                }

                console.log(
                    `Already baselined: ${filename}`
                );

                continue;
            }

            await client.query(
                `
                INSERT INTO schema_migrations (
                    filename,
                    checksum,
                    status
                )
                VALUES ($1, $2, 'BASELINED')
                `,
                [filename, checksum]
            );

            console.log(
                `✅ Baselined: ${filename}`
            );
        }

        // ====================================
        // STEP 6: COMMIT
        // ====================================

        await client.query("COMMIT");

        transactionStarted = false;

        console.log(
            "\n✅ Migration baseline completed"
        );

        console.log(
            "✅ Application records preserved"
        );

        console.log(
            "⚠️ Migration 003 was not recorded"
        );

    } catch (error) {

        if (transactionStarted) {
            await client.query("ROLLBACK");
        }

        throw error;

    } finally {

        client.release();
    }
}

// ========================================
// EXECUTION
// ========================================

try {

    await baselineMigrations();

} catch (error) {

    console.error(
        "❌ Migration baseline failed:",
        error
    );

    process.exitCode = 1;

} finally {

    await pool.end();
}