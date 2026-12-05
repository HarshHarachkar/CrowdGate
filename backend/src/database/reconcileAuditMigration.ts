import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { PoolClient } from "pg";

import { pool } from "./database.js";

// ========================================
// CONFIGURATION
// ========================================

const EXPECTED_DATABASE = "crowdgate_test_db";

const MIGRATION_FILENAME =
    "003_scan_audit_logging.sql";

const MIGRATION_FILE = new URL(
    "../../database/migrations/003_scan_audit_logging.sql",
    import.meta.url
);

// ========================================
// VERIFY TEST ENVIRONMENT
// ========================================

async function verifyDatabase(
    client: PoolClient
): Promise<void> {

    if (process.env.NODE_ENV !== "test") {
        throw new Error(
            "Audit reconciliation requires NODE_ENV=test"
        );
    }

    const result = await client.query<{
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

    console.log(
        "✅ Connected to crowdgate_test_db"
    );
}

// ========================================
// VERIFY AUDIT SCHEMA
// ========================================

async function verifyAuditSchema(
    client: PoolClient
): Promise<void> {

    const result = await client.query<{
        column_name: string;
        is_nullable: string;
        data_type: string;
    }>(
        `
        SELECT
            column_name,
            is_nullable,
            data_type
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'scan_logs'
        `
    );

    const columns = new Map(
        result.rows.map(
            (row) => [row.column_name, row]
        )
    );

    const requiredColumns = [
        "id",
        "ticket_id",
        "event_id",
        "gate_id",
        "staff_id",
        "result",
        "scanned_at",
        "failure_reason"
    ];

    for (const name of requiredColumns) {
        if (!columns.has(name)) {
            throw new Error(
                `Missing audit column: ${name}`
            );
        }
    }

    // The original scan schema requires a
    // nullable ticket reference.

    if (
        columns.get("ticket_id")?.is_nullable !==
        "YES"
    ) {
        throw new Error(
            "scan_logs.ticket_id must be nullable"
        );
    }

    // Verify important audit column types.

    if (
        columns.get("result")?.data_type !==
        "character varying"
    ) {
        throw new Error(
            "Unexpected scan_logs.result type"
        );
    }

    if (
        columns.get("scanned_at")?.data_type !==
        "timestamp with time zone"
    ) {
        throw new Error(
            "Unexpected scan_logs.scanned_at type"
        );
    }

    if (
        columns.get("failure_reason")?.data_type !==
        "text"
    ) {
        throw new Error(
            "Unexpected failure_reason type"
        );
    }

    // The legacy columns must not exist.

    if (
        columns.has("decision") ||
        columns.has("reason")
    ) {
        throw new Error(
            "Legacy audit columns exist; reconciliation requires manual review"
        );
    }

    // Verify the important audit constraints.

    const constraintResult = await client.query<{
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
          AND rel.relname = 'scan_logs'
        `
    );

    const constraints = new Set(
        constraintResult.rows.map(
            (row) => row.conname
        )
    );

    const requiredConstraints = [
        "fk_scan_ticket",
        "fk_scan_gate",
        "chk_scan_result"
    ];

    for (const name of requiredConstraints) {
        if (!constraints.has(name)) {
            throw new Error(
                `Missing audit constraint: ${name}`
            );
        }
    }

    console.log(
        "✅ Required audit columns verified"
    );

    console.log(
        "✅ Nullable ticket reference verified"
    );

    console.log(
        "✅ Audit constraints verified"
    );

    console.log(
        "✅ Legacy audit columns absent"
    );
}

// ========================================
// VERIFY MIGRATION HISTORY
// ========================================

async function verifyHistory(
    client: PoolClient
): Promise<void> {

    const result = await client.query<{
        exists: boolean;
    }>(
        `
        SELECT
            to_regclass(
                'public.schema_migrations'
            ) IS NOT NULL AS exists
        `
    );

    if (!result.rows[0]?.exists) {
        throw new Error(
            "schema_migrations does not exist"
        );
    }

    // Ensure previous migrations were baselined.

    const history = await client.query<{
        filename: string;
        status: string;
    }>(
        `
        SELECT filename, status
        FROM public.schema_migrations
        WHERE filename IN (
            '001_initial_schema.sql',
            '002_ticket_encryption.sql',
            '004_performance_indexes.sql'
        )
        `
    );

    const recorded = new Map(
        history.rows.map(
            (row) => [
                row.filename,
                row.status
            ]
        )
    );

    for (const filename of [
        "001_initial_schema.sql",
        "002_ticket_encryption.sql",
        "004_performance_indexes.sql"
    ]) {
        if (
            recorded.get(filename) !==
            "BASELINED"
        ) {
            throw new Error(
                `Required baseline missing: ${filename}`
            );
        }
    }

    console.log(
        "✅ Previous migration baselines verified"
    );
}

// ========================================
// RECONCILE MIGRATION 003
// ========================================

async function reconcileMigration():
    Promise<void> {

    if (process.env.NODE_ENV !== "test") {
        throw new Error(
            "Reconciliation is restricted to test mode"
        );
    }

    const client = await pool.connect();

    let transactionStarted = false;

    try {

        // STEP 1: Verify database identity.

        await verifyDatabase(client);

        // STEP 2: Read original migration file.

        const fileContents =
            await readFile(MIGRATION_FILE);

        const checksum = createHash("sha256")
            .update(fileContents)
            .digest("hex");

        // STEP 3: Start transaction.

        await client.query("BEGIN");

        transactionStarted = true;

        // Use same advisory lock family as baseline.

        await client.query(
            "SELECT pg_advisory_xact_lock(2405, 1)"
        );

        // STEP 4: Verify history and schema.

        await verifyHistory(client);

        await verifyAuditSchema(client);

        // STEP 5: Record current audit count.

        const before = await client.query<{
            total: string;
        }>(
            `
            SELECT COUNT(*)::TEXT AS total
            FROM public.scan_logs
            `
        );

        const auditCount =
            before.rows[0]?.total;

        console.log(
            `✅ Existing audit records: ${auditCount}`
        );

        // STEP 6: Check previous reconciliation.

        const existing = await client.query<{
            checksum: string;
            status: string;
        }>(
            `
            SELECT checksum, status

            FROM public.schema_migrations

            WHERE filename = $1
            `,
            [MIGRATION_FILENAME]
        );

        if (existing.rows.length > 0) {

            const record = existing.rows[0];

            if (
                record.checksum.trim() !== checksum ||
                record.status !== "SUPERSEDED"
            ) {
                throw new Error(
                    "Migration 003 history conflict"
                );
            }

            console.log(
                "✅ Migration 003 already superseded"
            );

        } else {

            // STEP 7: Record supersession.

            await client.query(
                `
                INSERT INTO public.schema_migrations (
                    filename,
                    checksum,
                    status
                )
                VALUES ($1, $2, 'SUPERSEDED')
                `,
                [
                    MIGRATION_FILENAME,
                    checksum
                ]
            );

            console.log(
                "✅ Migration 003 recorded as SUPERSEDED"
            );
        }

        // STEP 8: Verify audit count unchanged.

        const after = await client.query<{
            total: string;
        }>(
            `
            SELECT COUNT(*)::TEXT AS total
            FROM public.scan_logs
            `
        );

        if (
            after.rows[0]?.total !== auditCount
        ) {
            throw new Error(
                "Audit record count changed unexpectedly"
            );
        }

        // STEP 9: Commit metadata change.

        await client.query("COMMIT");

        transactionStarted = false;

        console.log(
            "✅ Audit migration reconciliation complete"
        );

        console.log(
            "✅ Existing audit records preserved"
        );

        console.log(
            "✅ No application schema changes"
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

    await reconcileMigration();

} catch (error) {

    console.error(
        "❌ Audit migration reconciliation failed:",
        error
    );

    process.exitCode = 1;

} finally {

    await pool.end();
}