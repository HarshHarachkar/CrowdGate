import pg from "pg";

import {
    readFileSync,
    existsSync
} from "node:fs";

import { parseEnv } from "node:util";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

// ========================================
// CROWDGATE NEON TEST SCHEMA IMPORT
// ========================================

// ========================================
// STEP 1: LOAD ENVIRONMENT CONFIGURATIONS
// ========================================

// Neon testing branch configuration

const testConfig = parseEnv(
    readFileSync(
        ".env.neon-schema-test.local",
        "utf8"
    )
);

// Main Neon production configuration

const productionConfig = parseEnv(
    readFileSync(
        ".env.production.local",
        "utf8"
    )
);

// ========================================
// STEP 2: DEFINE REQUIRED FILE PATHS
// ========================================

// Exported PostgreSQL schema

const schemaFile = join(
    tmpdir(),
    "crowdgate_schema_candidate.sql"
);

// Exported migration history

const baselineFile = join(
    tmpdir(),
    "crowdgate_migration_baseline.sql"
);

// PostgreSQL psql executable

const psqlPath =
    "C:\\Program Files\\PostgreSQL\\19\\bin\\psql.exe";

// Trusted CA certificate bundle

const caFile = join(
    tmpdir(),
    "crowdgate-neon-trusted-ca.pem"
);

// ========================================
// STEP 3: MAIN FUNCTION
// ========================================

async function main() {

    // ====================================
    // 3.1: REQUIRE EXPLICIT PERMISSION
    // ====================================

    if (process.argv[2] !== "--apply-to-test-branch") {
        throw new Error(
            "Use --apply-to-test-branch to authorize the import"
        );
    }

    // ====================================
    // 3.2: VERIFY DATABASE SAFETY
    // ====================================

    const testHost = testConfig.DB_HOST;
    const productionHost = productionConfig.DB_HOST;

    // Both database hostnames must exist

    if (!testHost || !productionHost) {
        throw new Error(
            "Missing Neon database hostname"
        );
    }

    // Ensure testing host belongs to Neon

    if (!testHost.endsWith(".neon.tech")) {
        throw new Error(
            "REFUSED: Invalid Neon testing hostname"
        );
    }

    // Require direct database connection

    if (testHost.includes("-pooler")) {
        throw new Error(
            "REFUSED: Use a direct Neon connection"
        );
    }

    // Prevent importing into production

    if (testHost === productionHost) {
        throw new Error(
            "REFUSED: Testing endpoint matches production"
        );
    }

    // Check database name

    if (testConfig.DB_NAME !== "neondb") {
        throw new Error(
            "REFUSED: Unexpected testing database name"
        );
    }

    console.log("Database safety checks: PASS");

    // ====================================
    // 3.3: VERIFY REQUIRED FILES
    // ====================================

    const requiredFiles = [
        schemaFile,
        baselineFile,
        caFile,
        psqlPath
    ];

    for (const file of requiredFiles) {

        if (!existsSync(file)) {
            throw new Error(
                "Required file missing: " + file
            );
        }

    }

    console.log("Required files: PASS");

    // ====================================
    // 3.4: VERIFY SCHEMA EXPORT
    // ====================================

    const schemaSQL = readFileSync(
        schemaFile,
        "utf8"
    );

    const baselineSQL = readFileSync(
        baselineFile,
        "utf8"
    );

    // Extract table names from SQL export

    const exportedTables = [
        ...schemaSQL.matchAll(
            /^CREATE TABLE public\.([a-z_]+)\s*\(/gm
        )
    ].map(match => match[1]);

    // Expected CrowdGate tables

    const expectedTables = [
        "events",
        "gates",
        "scan_logs",
        "schema_migrations",
        "staff_assignments",
        "ticket_categories",
        "ticket_gate_permissions",
        "tickets",
        "users"
    ];

    // Compare actual and expected tables

    const actualTableNames = [...exportedTables]
        .sort()
        .join(",");

    const expectedTableNames = [...expectedTables]
        .sort()
        .join(",");

    if (actualTableNames !== expectedTableNames) {
        throw new Error(
            "Schema does not contain exactly nine expected tables"
        );
    }

    console.log(
        "Schema tables verified:",
        exportedTables.length
    );

    // ====================================
    // 3.5: VERIFY MIGRATION RECORDS
    // ====================================

    const migrationRecords = (
        baselineSQL.match(
            /^INSERT INTO public\.schema_migrations/gm
        ) || []
    ).length;

    if (migrationRecords !== 4) {
        throw new Error(
            "Expected exactly four migration records"
        );
    }

    console.log(
        "Migration records verified:",
        migrationRecords
    );

    // ====================================
    // 3.6: CONNECT TO TESTING DATABASE
    // ====================================

    const client = new pg.Client({

        host: testHost,

        port: Number(
            testConfig.DB_PORT || 5432
        ),

        database: testConfig.DB_NAME,

        user: testConfig.DB_USER,

        password: testConfig.DB_PASSWORD,

        ssl: {
            rejectUnauthorized: true
        },

        connectionTimeoutMillis: 10000

    });

    try {

        await client.connect();

        console.log(
            "Neon testing connection: SUCCESS"
        );

        // =================================
        // CHECK DATABASE AND TABLE COUNT
        // =================================

        const result = await client.query(`
            SELECT
                current_database() AS database_name,
                COUNT(*)::integer AS table_count
            FROM pg_catalog.pg_tables
            WHERE schemaname = 'public'
        `);

        const database = result.rows[0];

        console.log(
            "Database:",
            database.database_name
        );

        console.log(
            "Existing tables:",
            database.table_count
        );

        // Ensure database is correct

        if (database.database_name !== "neondb") {
            throw new Error(
                "REFUSED: Incorrect database"
            );
        }

        // Prevent importing into existing schema

        if (database.table_count !== 0) {
            throw new Error(
                "REFUSED: Testing database is not empty"
            );
        }

        // =================================
        // VERIFY NODE.JS TLS CONNECTION
        // =================================

        const stream = client.connection.stream;

        if (
            stream.encrypted !== true ||
            stream.authorized !== true
        ) {
            throw new Error(
                "TLS certificate verification failed"
            );
        }

        console.log(
            "Node.js TLS verification: PASS"
        );

    } finally {

        await client.end().catch(() => {});

    }

    // ========================================
    // STEP 4: PREPARE POSTGRESQL CONNECTION
    // ========================================

    console.log(
        "Preparing PostgreSQL schema import..."
    );

    const environment = {

        ...process.env,

        // Neon testing database credentials

        PGHOST: testHost,

        PGPORT:
            testConfig.DB_PORT || "5432",

        PGDATABASE:
            testConfig.DB_NAME,

        PGUSER:
            testConfig.DB_USER,

        PGPASSWORD:
            testConfig.DB_PASSWORD,

        // ====================================
        // SECURE SSL CONFIGURATION
        // ====================================

        // Require certificate and hostname verification

        PGSSLMODE: "verify-full",

        // Use the trusted CA bundle that
        // successfully passed your psql test

        PGSSLROOTCERT: caFile,

        // Connection timeout

        PGCONNECT_TIMEOUT: "10"

    };

    // Remove possible connection overrides

    delete environment.PGHOSTADDR;
    delete environment.PGSERVICE;
    delete environment.PGSERVICEFILE;
    delete environment.PGOPTIONS;

    // ========================================
    // STEP 5: IMPORT SCHEMA TRANSACTIONALLY
    // ========================================

    console.log(
        "Starting CrowdGate schema import..."
    );

    const execution = spawnSync(

        psqlPath,

        [
            // Ignore local psql startup configuration
            "-X",

            // Never prompt for a password
            "-w",

            // Stop immediately on SQL errors
            "-v",
            "ON_ERROR_STOP=1",

            // Import both files in one transaction
            "--single-transaction",

            // Database schema
            "-f",
            schemaFile,

            // Migration history
            "-f",
            baselineFile
        ],

        {
            env: environment,
            stdio: "inherit"
        }

    );

    // ========================================
    // STEP 6: CHECK IMPORT RESULT
    // ========================================

    if (execution.error) {
        throw new Error(
            "PostgreSQL execution failed: " +
            execution.error.message
        );
    }

    if (execution.status !== 0) {
        throw new Error(
            "Schema import failed. Check the PostgreSQL error above."
        );
    }

    // ========================================
    // SUCCESS
    // ========================================

    console.log("");
    console.log("======================================");
    console.log("CROWDGATE SCHEMA IMPORT SUCCESSFUL");
    console.log("======================================");
    console.log("");

    console.log(
        "SUCCESS: CrowdGate schema imported into testing branch"
    );

    console.log("Tables imported: 9");
    console.log("Migration records: 4");

    console.log(
        "Main production database was not targeted."
    );

}

// ========================================
// GLOBAL ERROR HANDLING
// ========================================

main().catch(error => {

    console.error("");
    console.error(
        "IMPORT STOPPED:",
        error.message
    );

    process.exitCode = 1;

});