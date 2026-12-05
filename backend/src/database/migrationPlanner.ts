// ========================================
// CROWDGATE MIGRATION PLANNER
// ========================================

import { createHash } from "node:crypto";

import {
    readdir,
    readFile
} from "node:fs/promises";

import type { PoolClient } from "pg";

// ========================================
// TYPES
// ========================================

export type MigrationStatus =
    | "APPLIED"
    | "BASELINED"
    | "SUPERSEDED";

export interface MigrationFile {
    filename: string;
    checksum: string;
}

export interface MigrationHistoryRecord {
    filename: string;
    checksum: string;
    status: MigrationStatus;
}

export interface MigrationPlanItem {
    filename: string;
    checksum: string;

    action:
        | "SKIP"
        | "PENDING"
        | "SUPERSEDED";

    status?: MigrationStatus;
}

// ========================================
// CONFIGURATION
// ========================================

const MIGRATION_DIRECTORY = new URL(
    "../../database/migrations/",
    import.meta.url
);

const LEGACY_SUPERSEDED_MIGRATION =
    "003_scan_audit_logging.sql";

// ========================================
// DATABASE SAFETY
// ========================================

export async function verifyMigrationDatabase(
    client: PoolClient
): Promise<void> {

    // Migration planning/execution must
    // run only in test environment.

    if (process.env.NODE_ENV !== "test") {
        throw new Error(
            "Migration planning requires NODE_ENV=test"
        );
    }

    // ------------------------------------
    // DETERMINE AUTHORIZED DATABASE
    // ------------------------------------

    const sandboxFlag =
        process.env.CROWDGATE_MIGRATION_SANDBOX;

    if (
        sandboxFlag !== undefined &&
        sandboxFlag !== "enabled"
    ) {
        throw new Error(
            "Invalid migration sandbox flag"
        );
    }

    const sandboxEnabled =
        sandboxFlag === "enabled";

    const expectedDatabase = sandboxEnabled
        ? "crowdgate_migration_sandbox"
        : "crowdgate_test_db";

    // ------------------------------------
    // VERIFY ACTUAL CONNECTION
    // ------------------------------------

    const result = await client.query<{
        database_name: string;
    }>(
        `
        SELECT current_database()
        AS database_name
        `
    );

    const databaseName =
        result.rows[0]?.database_name;

    if (databaseName !== expectedDatabase) {
        throw new Error(
            `DATABASE SAFETY ERROR: Expected ${expectedDatabase}, received ${databaseName}`
        );
    }
}

// ========================================
// READ MIGRATION FILES
// ========================================

export async function readMigrationFiles():
    Promise<MigrationFile[]> {

    const filenames = await readdir(
        MIGRATION_DIRECTORY
    );

    const sqlFiles = filenames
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

        const checksum = createHash("sha256")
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
// READ MIGRATION HISTORY
// ========================================

export async function readMigrationHistory(
    client: PoolClient
): Promise<MigrationHistoryRecord[]> {

    const tableResult = await client.query<{
        exists: boolean;
    }>(
        `
        SELECT
            to_regclass(
                'public.schema_migrations'
            ) IS NOT NULL AS exists
        `
    );

    if (!tableResult.rows[0]?.exists) {
        throw new Error(
            "schema_migrations table does not exist"
        );
    }

    const result =
        await client.query<MigrationHistoryRecord>(
            `
            SELECT
                filename,
                checksum,
                status

            FROM public.schema_migrations

            ORDER BY filename
            `
        );

    return result.rows;
}

// ========================================
// GENERATE MIGRATION PLAN
// ========================================

export function createMigrationPlan(
    files: MigrationFile[],
    history: MigrationHistoryRecord[]
): MigrationPlanItem[] {

    const historyMap = new Map(
        history.map(
            (record) => [
                record.filename,
                record
            ]
        )
    );

    const fileNames = new Set(
        files.map(
            (file) => file.filename
        )
    );

    // ====================================
    // CHECK FOR MISSING MIGRATION FILES
    // ====================================

    for (const record of history) {

        if (!fileNames.has(record.filename)) {
            throw new Error(
                `Recorded migration file is missing: ${record.filename}`
            );
        }
    }

    // ====================================
    // BUILD MIGRATION PLAN
    // ====================================

    const plan: MigrationPlanItem[] = [];

    for (const file of files) {

        const existing =
            historyMap.get(file.filename);

        if (existing) {

            // Check historical checksum.

            if (
                existing.checksum.trim() !==
                file.checksum
            ) {
                throw new Error(
                    `MIGRATION CHECKSUM MISMATCH: ${file.filename}`
                );
            }

            // ------------------------------------
            // SUPERSEDED MIGRATION
            // ------------------------------------

            if (
                existing.status === "SUPERSEDED"
            ) {
                plan.push({
                    filename: file.filename,
                    checksum: file.checksum,
                    action: "SUPERSEDED",
                    status: existing.status
                });

                continue;
            }

            // ------------------------------------
            // PREVIOUSLY APPLIED OR BASELINED
            // ------------------------------------

            if (
                existing.status === "APPLIED" ||
                existing.status === "BASELINED"
            ) {
                plan.push({
                    filename: file.filename,
                    checksum: file.checksum,
                    action: "SKIP",
                    status: existing.status
                });

                continue;
            }

            throw new Error(
                `Unknown migration status: ${existing.status}`
            );
        }

        // ====================================
        // LEGACY MIGRATION 003
        // ====================================

        if (
            file.filename ===
            LEGACY_SUPERSEDED_MIGRATION
        ) {
            plan.push({
                filename: file.filename,
                checksum: file.checksum,
                action: "SUPERSEDED"
            });

            continue;
        }

        // ====================================
        // NEW MIGRATION
        // ====================================

        plan.push({
            filename: file.filename,
            checksum: file.checksum,
            action: "PENDING"
        });
    }

    return plan;
}