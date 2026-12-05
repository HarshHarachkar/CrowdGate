import { createHash } from "node:crypto";

import {
    readdir,
    readFile
} from "node:fs/promises";

import { pool } from "./database.js";

// ========================================
// CROWDGATE DATABASE MIGRATION STATUS
// ========================================

// SAFETY: This script is read-only.
//
// It does not:
// - Create tables
// - Apply migrations
// - Delete records
// - Modify the schema
//
// Initially restricted to the test database.

// ========================================
// CONFIGURATION
// ========================================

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

const PERFORMANCE_INDEXES = [
    "idx_events_organizer_created",
    "idx_tickets_attendee_issued",
    "idx_tickets_event_category",
    "idx_scan_logs_event_scanned",
    "idx_staff_active_gate"
];

const ENCRYPTION_COLUMNS = [
    "token_ciphertext",
    "token_iv",
    "token_auth_tag"
];

// ========================================
// DATABASE SAFETY CHECK
// ========================================

async function verifyDatabase(): Promise<void> {

    if (process.env.NODE_ENV !== "test") {
        throw new Error(
            "Migration status command currently requires NODE_ENV=test"
        );
    }

    const result = await pool.query<{
        database_name: string;
    }>(
        "SELECT current_database() AS database_name"
    );

    const databaseName =
        result.rows[0]?.database_name;

    if (databaseName !== TEST_DATABASE) {
        throw new Error(
            `DATABASE SAFETY ERROR: Expected ${TEST_DATABASE}, received ${databaseName}`
        );
    }

    console.log(
        "\n✅ Database identity verified"
    );

    console.log(
        `Database: ${databaseName}`
    );
}

// ========================================
// READ MIGRATION FILES
// ========================================

interface MigrationFile {
    filename: string;
    checksum: string;
}

async function getMigrationFiles():
    Promise<MigrationFile[]> {

    const files = await readdir(
        MIGRATION_DIRECTORY
    );

    const sqlFiles = files
        .filter(
            (filename) =>
                /^\d{3}_[a-zA-Z0-9_]+\.sql$/.test(
                    filename
                )
        )
        .sort();

    const migrations: MigrationFile[] = [];

    for (const filename of sqlFiles) {

        const content = await readFile(
            new URL(
                filename,
                MIGRATION_DIRECTORY
            )
        );

        const checksum = createHash(
            "sha256"
        )
            .update(content)
            .digest("hex");

        migrations.push({
            filename,
            checksum
        });
    }

    return migrations;
}

// ========================================
// CHECK TABLES
// ========================================

async function getExistingTables():
    Promise<Set<string>> {

    const result = await pool.query<{
        table_name: string;
    }>(
        `
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_type = 'BASE TABLE'
        `
    );

    return new Set(
        result.rows.map(
            (row) => row.table_name
        )
    );
}

// ========================================
// CHECK COLUMNS
// ========================================

async function getTableColumns(
    tableName: string
): Promise<Set<string>> {

    const result = await pool.query<{
        column_name: string;
    }>(
        `
        SELECT column_name

        FROM information_schema.columns

        WHERE table_schema = 'public'
          AND table_name = $1
        `,
        [tableName]
    );

    return new Set(
        result.rows.map(
            (row) => row.column_name
        )
    );
}

// ========================================
// CHECK CONSTRAINTS
// ========================================

async function getConstraints():
    Promise<Set<string>> {

    const result = await pool.query<{
        constraint_name: string;
    }>(
        `
        SELECT con.conname AS constraint_name

        FROM pg_constraint con

        JOIN pg_class rel
            ON rel.oid = con.conrelid

        JOIN pg_namespace ns
            ON ns.oid = rel.relnamespace

        WHERE ns.nspname = 'public'
        `
    );

    return new Set(
        result.rows.map(
            (row) => row.constraint_name
        )
    );
}

// ========================================
// CHECK INDEXES
// ========================================

async function getIndexes():
    Promise<Set<string>> {

    const result = await pool.query<{
        indexname: string;
    }>(
        `
        SELECT indexname

        FROM pg_indexes

        WHERE schemaname = 'public'
        `
    );

    return new Set(
        result.rows.map(
            (row) => row.indexname
        )
    );
}

// ========================================
// CHECK MIGRATION HISTORY
// ========================================

async function checkMigrationHistory():
    Promise<boolean> {

    const result = await pool.query<{
        exists: boolean;
    }>(
        `
        SELECT
            to_regclass(
                'public.schema_migrations'
            ) IS NOT NULL AS exists
        `
    );

    return result.rows[0]?.exists ?? false;
}

// ========================================
// MAIN STATUS FUNCTION
// ========================================

async function showMigrationStatus():
    Promise<void> {

    // ====================================
    // 1. VERIFY TEST DATABASE
    // ====================================

    await verifyDatabase();

    // ====================================
    // 2. READ MIGRATION FILES
    // ====================================

    const migrations =
        await getMigrationFiles();

    console.log(
        "\n========================================"
    );

    console.log(
        " CROWDGATE DATABASE MIGRATION STATUS"
    );

    console.log(
        "========================================"
    );

    console.log(
        `\nMigration files found: ${migrations.length}`
    );

    for (const migration of migrations) {

        console.log(
            `\n📄 ${migration.filename}`
        );

        console.log(
            `   SHA256: ${migration.checksum}`
        );
    }

    // ====================================
    // 3. READ CURRENT DATABASE SCHEMA
    // ====================================

    const [
        tables,
        ticketColumns,
        scanColumns,
        constraints,
        indexes,
        hasMigrationHistory
    ] = await Promise.all([

        getExistingTables(),

        getTableColumns("tickets"),

        getTableColumns("scan_logs"),

        getConstraints(),

        getIndexes(),

        checkMigrationHistory()
    ]);

    // ====================================
    // 4. INITIAL SCHEMA
    // ====================================

    const existingRequiredTables =
        REQUIRED_TABLES.filter(
            (table) => tables.has(table)
        );

    const initialSchemaPresent =
        existingRequiredTables.length ===
        REQUIRED_TABLES.length;

    console.log(
        "\n----------------------------------------"
    );

    console.log(
        "001 — INITIAL DATABASE SCHEMA"
    );

    console.log(
        "----------------------------------------"
    );

    console.log(
        `Required tables: ${existingRequiredTables.length}/${REQUIRED_TABLES.length}`
    );

    console.log(
        initialSchemaPresent
            ? "✅ All required tables exist"
            : "❌ Some required tables are missing"
    );

    // ====================================
    // 5. TICKET ENCRYPTION
    // ====================================

    const foundEncryptionColumns =
        ENCRYPTION_COLUMNS.filter(
            (column) =>
                ticketColumns.has(column)
        );

    const hasEncryptionConstraint =
        constraints.has(
            "chk_ticket_encryption"
        );

    console.log(
        "\n----------------------------------------"
    );

    console.log(
        "002 — TICKET ENCRYPTION"
    );

    console.log(
        "----------------------------------------"
    );

    console.log(
        `Encryption columns: ${foundEncryptionColumns.length}/3`
    );

    console.log(
        `Encryption constraint: ${
            hasEncryptionConstraint
                ? "Present"
                : "Missing"
        }`
    );

    // ====================================
    // 6. AUDIT LOGGING MIGRATION
    // ====================================

    const hasDecision =
        scanColumns.has("decision");

    const hasReason =
        scanColumns.has("reason");

    const hasOriginalAuditColumns =
        scanColumns.has("result") &&
        scanColumns.has("failure_reason") &&
        scanColumns.has("scanned_at");

    console.log(
        "\n----------------------------------------"
    );

    console.log(
        "003 — SCAN AUDIT LOGGING"
    );

    console.log(
        "----------------------------------------"
    );

    console.log(
        `Original audit columns: ${
            hasOriginalAuditColumns
                ? "Present"
                : "Incomplete"
        }`
    );

    console.log(
        `Legacy decision column: ${
            hasDecision
                ? "Present"
                : "Missing"
        }`
    );

    console.log(
        `Legacy reason column: ${
            hasReason
                ? "Present"
                : "Missing"
        }`
    );

    if (!hasDecision || !hasReason) {

        console.log(
            "⚠️ Migration 003 requires reconciliation"
        );
    }

    // ====================================
    // 7. PERFORMANCE INDEXES
    // ====================================

    const existingIndexes =
        PERFORMANCE_INDEXES.filter(
            (index) => indexes.has(index)
        );

    console.log(
        "\n----------------------------------------"
    );

    console.log(
        "004 — PERFORMANCE INDEXES"
    );

    console.log(
        "----------------------------------------"
    );

    console.log(
        `Indexes found: ${existingIndexes.length}/5`
    );

    for (const index of PERFORMANCE_INDEXES) {

        console.log(
            `${indexes.has(index) ? "✅" : "❌"} ${index}`
        );
    }

    // ====================================
    // 8. MIGRATION HISTORY
    // ====================================

    console.log(
        "\n----------------------------------------"
    );

    console.log(
        "MIGRATION TRACKING"
    );

    console.log(
        "----------------------------------------"
    );

    console.log(
        `schema_migrations table: ${
            hasMigrationHistory
                ? "Present"
                : "Not created"
        }`
    );

    // ====================================
    // 9. SAFETY SUMMARY
    // ====================================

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
        "\nNo database records were modified."
    );

    console.log(
        "Schema evidence is not proof that a migration was executed."
    );

    console.log(
        "Migration execution remains disabled.\n"
    );
}

// ========================================
// RUN COMMAND
// ========================================

try {

    await showMigrationStatus();

} catch (error) {

    console.error(
        "\n❌ Migration inspection failed:",
        error
    );

    process.exitCode = 1;

} finally {

    await pool.end();
}