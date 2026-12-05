import { readFile } from "node:fs/promises";

import { pool } from "./database.js";

const EXPECTED_DATABASE = "crowdgate_test_db";

const HISTORY_SQL = new URL(
    "../../database/migration_history.sql",
    import.meta.url
);

async function initializeMigrationHistory(): Promise<void> {

    if (process.env.NODE_ENV !== "test") {
        throw new Error(
            "Migration history initialization requires NODE_ENV=test"
        );
    }

    const client = await pool.connect();

    let transactionStarted = false;

    try {

        // ========================================
        // STEP 1: VERIFY DATABASE
        // ========================================

        const identity = await client.query<{
            database_name: string;
        }>(
            "SELECT current_database() AS database_name"
        );

        const databaseName =
            identity.rows[0]?.database_name;

        if (databaseName !== EXPECTED_DATABASE) {
            throw new Error(
                `DATABASE SAFETY ERROR: Expected ${EXPECTED_DATABASE}, received ${databaseName}`
            );
        }

        console.log(
            `✅ Test database verified: ${databaseName}`
        );

        // ========================================
        // STEP 2: READ MIGRATION HISTORY SQL
        // ========================================

       const sql = (
    await readFile(HISTORY_SQL, "utf8")
).replace(/^\uFEFF/, "");

        if (
            !sql.includes(
                "CREATE TABLE IF NOT EXISTS public.schema_migrations"
            )
        ) {
            throw new Error(
                "Migration history SQL does not contain the expected CREATE TABLE statement"
            );
        }

        console.log(
            "✅ Migration history SQL file verified"
        );

        // ========================================
        // STEP 3: BEGIN TRANSACTION
        // ========================================

        await client.query("BEGIN");

        transactionStarted = true;

        // ========================================
        // STEP 4: CREATE MIGRATION HISTORY
        // ========================================

        await client.query(sql);

        // ========================================
        // STEP 5: COMMIT
        // ========================================

        await client.query("COMMIT");

        transactionStarted = false;

        // ========================================
        // STEP 6: VERIFY TABLE EXISTS
        // ========================================

        const verification = await client.query<{
            exists: boolean;
        }>(
            `
            SELECT
                to_regclass(
                    'public.schema_migrations'
                ) IS NOT NULL AS exists
            `
        );

        if (!verification.rows[0]?.exists) {
            throw new Error(
                "Migration history table was not created"
            );
        }

        console.log(
            "✅ Migration history table initialized"
        );

        console.log(
            "✅ PostgreSQL table existence verified"
        );

        console.log(
            "✅ Existing application data preserved"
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

try {

    await initializeMigrationHistory();

} catch (error) {

    console.error(
        "❌ Migration history initialization failed:",
        error
    );

    process.exitCode = 1;

} finally {

    await pool.end();
}