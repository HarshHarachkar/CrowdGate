import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

import type { PoolClient } from "pg";

import { pool } from "./database.js";

import {
    verifyMigrationDatabase,
    readMigrationFiles,
    readMigrationHistory,
    createMigrationPlan
} from "./migrationPlanner.js";

const MIGRATION_DIRECTORY = new URL(
    "../../database/migrations/",
    import.meta.url
);

const LEGACY_MIGRATIONS = [
    "001_initial_schema.sql",
    "002_ticket_encryption.sql",
    "003_scan_audit_logging.sql",
    "004_performance_indexes.sql"
] as const;

const EXPECTED_LEGACY_STATUS: Record<
    string,
    string
> = {
    "001_initial_schema.sql": "BASELINED",
    "002_ticket_encryption.sql": "BASELINED",
    "003_scan_audit_logging.sql": "SUPERSEDED",
    "004_performance_indexes.sql": "BASELINED"
};

// ========================================
// SQL VALIDATION
// ========================================

export function validateMigrationSql(
    filename: string,
    sql: string
): void {

    // Validate migration filename
    if (!/^\d{3}_[a-zA-Z0-9_]+\.sql$/.test(filename)) {
        throw new Error(
            `Invalid migration filename: ${filename}`
        );
    }

    // Block legacy migrations
    const version = Number(filename.slice(0, 3));

    if (version < 5) {
        throw new Error(
            `Legacy migration execution prohibited: ${filename}`
        );
    }

    // Reject empty migrations
    if (!sql.trim()) {
        throw new Error(
            `Empty migration file: ${filename}`
        );
    }

    // Split statements to detect transaction commands
    // even when they appear on the same line.

    const statements = sql.split(";");

    const forbiddenCommands =
        /^(BEGIN|COMMIT|ROLLBACK|START\s+TRANSACTION|END|SAVEPOINT|RELEASE\s+SAVEPOINT)\b/i;

    for (const statement of statements) {

        const trimmed = statement.trim();

        if (forbiddenCommands.test(trimmed)) {
            throw new Error(
                `Migration contains transaction control statements: ${filename}`
            );
        }
    }
}

// ========================================
// VERIFY MIGRATION CONTENT
// ========================================
export function verifyMigrationContent(
    filename: string,
    fileContent: Buffer,
    expectedChecksum: string
): string {

    // Calculate the checksum from the
    // actual bytes about to be executed.

    const actualChecksum = createHash("sha256")
        .update(fileContent)
        .digest("hex");

    if (actualChecksum !== expectedChecksum) {
        throw new Error(
            `MIGRATION CONTENT CHANGED: ${filename}`
        );
    }

    // Remove the UTF-8 BOM if present.
    // This does not change the checksum
    // calculation above.

    const sql = fileContent
        .toString("utf8")
        .replace(/^\uFEFF/, "");

    validateMigrationSql(filename, sql);

    return sql;
}

// ========================================
// VERIFY EXISTING MIGRATION HISTORY
// ========================================

async function verifyLegacyHistory(
    client: PoolClient
): Promise<void> {

    const history = await readMigrationHistory(
        client
    );

    const recorded = new Map(
        history.map((migration) => [
            migration.filename,
            migration.status
        ])
    );

    for (const filename of LEGACY_MIGRATIONS) {

        const expectedStatus =
            EXPECTED_LEGACY_STATUS[filename];

        const actualStatus =
            recorded.get(filename);

        if (actualStatus !== expectedStatus) {

            throw new Error(
                `Legacy migration history is incomplete: ${filename}. Expected ${expectedStatus}, received ${actualStatus ?? "MISSING"}`
            );
        }
    }
}

// ========================================
// EXECUTE PENDING MIGRATIONS
// ========================================

export async function executePendingMigrations():
    Promise<void> {

    if (process.env.NODE_ENV !== "test") {
        throw new Error(
            "Migration execution requires NODE_ENV=test"
        );
    }

    const client = await pool.connect();

    let transactionStarted = false;

    try {

        // ------------------------------------
        // 1. VERIFY DATABASE
        // ------------------------------------

        await verifyMigrationDatabase(client);

        console.log(
            "✅ Database verified: crowdgate_test_db"
        );

        // ------------------------------------
        // 2. BEGIN TRANSACTION
        // ------------------------------------

        await client.query("BEGIN");

        transactionStarted = true;

        // ------------------------------------
        // 3. ACQUIRE ADVISORY LOCK
        // ------------------------------------

        await client.query(
            "SELECT pg_advisory_xact_lock(2405, 1)"
        );

        console.log(
            "✅ Migration advisory lock acquired"
        );

        // ------------------------------------
        // 4. VERIFY LEGACY HISTORY
        // ------------------------------------

        await verifyLegacyHistory(client);

        // ------------------------------------
        // 5. READ MIGRATIONS AND HISTORY
        // ------------------------------------

        const files = await readMigrationFiles();

        const history = await readMigrationHistory(
            client
        );

        const plan = createMigrationPlan(
            files,
            history
        );

        const pending = plan.filter(
            (migration) =>
                migration.action === "PENDING"
        );

        // ------------------------------------
        // 6. ENSURE NO UNRECORDED LEGACY FILES
        // ------------------------------------

        const recordedFiles = new Set(
            history.map(
                (migration) => migration.filename
            )
        );

        for (const filename of LEGACY_MIGRATIONS) {

            if (!recordedFiles.has(filename)) {
                throw new Error(
                    `Cannot execute migrations before reconciliation: ${filename}`
                );
            }
        }

        console.log(
            `Pending migrations: ${pending.length}`
        );

        // ------------------------------------
        // 7. EXECUTE PENDING MIGRATIONS
        // ------------------------------------

        for (const migration of pending) {

            console.log(
                `Applying: ${migration.filename}`
            );

            const fileUrl = new URL(
                migration.filename,
                MIGRATION_DIRECTORY
            );

           // Read the exact migration file bytes.

const fileContent = await readFile(fileUrl);

// Verify the bytes against the
// checksum calculated by the planner.

const sql = verifyMigrationContent(
    migration.filename,
    fileContent,
    migration.checksum
);

// Execute only the verified content.

await client.query(sql);
            // Record successful migration
            // in the same transaction.

            await client.query(
                `
                INSERT INTO public.schema_migrations (
                    filename,
                    checksum,
                    status
                )
                VALUES (
                    $1,
                    $2,
                    'APPLIED'
                )
                `,
                [
                    migration.filename,
                    migration.checksum
                ]
            );

            console.log(
                `✅ Applied: ${migration.filename}`
            );
        }

        // ------------------------------------
        // 8. COMMIT ALL CHANGES
        // ------------------------------------

        await client.query("COMMIT");

        transactionStarted = false;

        console.log(
            "\n✅ Migration execution completed"
        );

        console.log(
            `✅ Newly applied migrations: ${pending.length}`
        );

    } catch (error) {

        if (transactionStarted) {

            await client.query("ROLLBACK");

            console.error(
                "❌ Migration transaction rolled back"
            );
        }

        throw error;

    } finally {

        client.release();
    }
}