import pg from "pg";
import { readFileSync, existsSync } from "node:fs";
import { parseEnv } from "node:util";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

// ========================================
// CROWDGATE PRODUCTION SCHEMA INITIALIZATION
// ========================================

const production = parseEnv(
    readFileSync(".env.production.local", "utf8")
);

const testing = parseEnv(
    readFileSync(".env.neon-schema-test.local", "utf8")
);

const schemaFile = join(
    tmpdir(),
    "crowdgate_schema_candidate.sql"
);

const baselineFile = join(
    tmpdir(),
    "crowdgate_migration_baseline.sql"
);

const caFile = join(
    tmpdir(),
    "crowdgate-neon-trusted-ca.pem"
);

const psqlPath =
    "C:\\Program Files\\PostgreSQL\\19\\bin\\psql.exe";

// ========================================
// MAIN
// ========================================

async function main() {

    // Require explicit authorization.

    if (process.argv[2] !== "--apply-to-primary") {
        throw new Error(
            "Explicit --apply-to-primary flag required"
        );
    }

    // ====================================
    // 1. PRODUCTION SAFETY CHECKS
    // ====================================

    const host = production.DB_HOST;

    if (
        production.NODE_ENV !== "production" ||
        !host?.endsWith(".neon.tech") ||
        host.includes("-pooler") ||
        host === testing.DB_HOST ||
        production.DB_NAME !== "neondb"
    ) {
        throw new Error(
            "REFUSED: Invalid production database configuration"
        );
    }

    for (const file of [
        schemaFile,
        baselineFile,
        caFile,
        psqlPath
    ]) {
        if (!existsSync(file)) {
            throw new Error(
                "Missing required file: " + file
            );
        }
    }

    console.log("Production safety checks: PASS");

    // ====================================
    // 2. VERIFY EXPORTED SQL
    // ====================================

    const schema = readFileSync(schemaFile, "utf8");
    const baseline = readFileSync(baselineFile, "utf8");

    const actualTables = [
        ...schema.matchAll(
            /^CREATE TABLE public\.([a-z_]+)\s*\(/gm
        )
    ].map(match => match[1]).sort();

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
    ].sort();

    const migrationCount = (
        baseline.match(
            /^INSERT INTO public\.schema_migrations/gm
        ) || []
    ).length;

    if (
        actualTables.join(",") !== expectedTables.join(",") ||
        migrationCount !== 4 ||
        !baseline.includes("SUPERSEDED")
    ) {
        throw new Error(
            "Schema or migration baseline verification failed"
        );
    }

    console.log("Schema tables: 9");
    console.log("Migration records: 4");

    // ====================================
    // 3. VERIFY PRODUCTION IS EMPTY
    // ====================================

    const connection = {
        host,
        port: Number(production.DB_PORT || 5432),
        database: production.DB_NAME,
        user: production.DB_USER,
        password: production.DB_PASSWORD,
        ssl: {
            rejectUnauthorized: true
        },
        connectionTimeoutMillis: 10000
    };

    const client = new pg.Client(connection);

    try {
        await client.connect();

        const stream = client.connection.stream;

        if (
            stream.encrypted !== true ||
            stream.authorized !== true
        ) {
            throw new Error("TLS verification failed");
        }

        const result = await client.query(`
            SELECT
                current_database() AS database_name,
                (
                    SELECT COUNT(*)::integer
                    FROM pg_catalog.pg_tables
                    WHERE schemaname = 'public'
                ) AS table_count
        `);

        const database = result.rows[0];

        console.log(
            "Database:", database.database_name
        );

        console.log(
            "Existing tables:", database.table_count
        );

        if (
            database.database_name !== "neondb" ||
            database.table_count !== 0
        ) {
            throw new Error(
                "REFUSED: Production database is not empty"
            );
        }

        console.log("Production database verification: PASS");
        console.log("TLS verification: PASS");

    } finally {
        await client.end().catch(() => {});
    }

    // ====================================
    // 4. IMPORT SCHEMA TRANSACTIONALLY
    // ====================================

    console.log("");
    console.log("Starting production schema import...");

    const environment = {
        ...process.env,

        PGHOST: host,
        PGPORT: production.DB_PORT || "5432",
        PGDATABASE: production.DB_NAME,
        PGUSER: production.DB_USER,
        PGPASSWORD: production.DB_PASSWORD,

        PGSSLMODE: "verify-full",
        PGSSLROOTCERT: caFile,
        PGCONNECT_TIMEOUT: "10"
    };

    delete environment.PGHOSTADDR;
    delete environment.PGSERVICE;
    delete environment.PGSERVICEFILE;
    delete environment.PGOPTIONS;

    const execution = spawnSync(
        psqlPath,
        [
            "-X",
            "-w",
            "-v",
            "ON_ERROR_STOP=1",
            "--single-transaction",
            "-f",
            schemaFile,
            "-f",
            baselineFile
        ],
        {
            env: environment,
            stdio: "inherit"
        }
    );

    if (execution.error || execution.status !== 0) {
        throw new Error(
            "Production import failed. Review the SQL error."
        );
    }

    // ====================================
    // 5. VERIFY PRODUCTION IMPORT
    // ====================================

    const verificationClient = new pg.Client(connection);

    try {
        await verificationClient.connect();

        const result = await verificationClient.query(`
            SELECT
                (
                    SELECT COUNT(*)::integer
                    FROM pg_catalog.pg_tables
                    WHERE schemaname = 'public'
                ) AS tables,
                (
                    SELECT COUNT(*)::integer
                    FROM public.schema_migrations
                ) AS migrations,
                (
                    SELECT COUNT(*)::integer
                    FROM public.users
                ) AS users,
                (
                    SELECT COUNT(*)::integer
                    FROM public.events
                ) AS events,
                (
                    SELECT COUNT(*)::integer
                    FROM public.tickets
                ) AS tickets,
                (
                    SELECT COUNT(*)::integer
                    FROM public.scan_logs
                ) AS scan_logs
        `);

        const data = result.rows[0];

        console.log("");
        console.log("Production verification:", data);

        if (
            data.tables !== 9 ||
            data.migrations !== 4 ||
            data.users !== 0 ||
            data.events !== 0 ||
            data.tickets !== 0 ||
            data.scan_logs !== 0
        ) {
            throw new Error(
                "Production schema verification failed"
            );
        }

        const migrations = await verificationClient.query(
            "SELECT filename, status FROM public.schema_migrations"
        );

        const expectedStatuses = {
            "001_initial_schema.sql": "BASELINED",
            "002_ticket_encryption.sql": "BASELINED",
            "003_scan_audit_logging.sql": "SUPERSEDED",
            "004_performance_indexes.sql": "BASELINED"
        };

        for (const row of migrations.rows) {
            if (expectedStatuses[row.filename] !== row.status) {
                throw new Error(
                    "Unexpected migration history"
                );
            }
        }

    } finally {
        await verificationClient.end().catch(() => {});
    }

    console.log("");
    console.log("======================================");
    console.log("CROWDGATE PRODUCTION DATABASE READY");
    console.log("======================================");
    console.log("");
    console.log("SUCCESS: Production schema initialized");
}

main().catch(error => {
    console.error(
        "PRODUCTION IMPORT STOPPED:",
        error.message
    );

    process.exitCode = 1;
});