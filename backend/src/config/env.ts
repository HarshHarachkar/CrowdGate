import "dotenv/config";

// ========================================
// ENVIRONMENT TYPES
// ========================================

type Environment =
    | "development"
    | "test"
    | "production";

export interface AppConfig {
    nodeEnv: Environment;
    port: number;

    database: {
        host: string;
        port: number;
        name: string;
        user: string;
        password: string;
    };
}

// ========================================
// REQUIRED ENVIRONMENT VARIABLE
// ========================================

function requireEnv(
    env: NodeJS.ProcessEnv,
    name: string
): string {

    const value = env[name];

    if (!value || value.trim().length === 0) {
        throw new Error(
            `Missing required environment variable: ${name}`
        );
    }

    return value;
}

// ========================================
// PORT VALIDATION
// ========================================

function parsePort(
    value: string,
    name: string
): number {

    if (!/^\d+$/.test(value)) {
        throw new Error(
            `${name} must be a valid integer`
        );
    }

    const port = Number(value);

    if (
        !Number.isInteger(port) ||
        port < 1 ||
        port > 65535
    ) {
        throw new Error(
            `${name} must be between 1 and 65535`
        );
    }

    return port;
}

// ========================================
// LOAD AND VALIDATE CONFIGURATION
// ========================================

export function loadConfig(
    env: NodeJS.ProcessEnv
): AppConfig {

    // ------------------------------------
    // 1. VALIDATE NODE ENVIRONMENT
    // ------------------------------------

    const nodeEnv = env.NODE_ENV ?? "development";

    if (
        nodeEnv !== "development" &&
        nodeEnv !== "test" &&
        nodeEnv !== "production"
    ) {
        throw new Error(
            "NODE_ENV must be development, test, or production"
        );
    }

    // ------------------------------------
    // 2. DATABASE CONFIGURATION
    // ------------------------------------

    const databaseName = requireEnv(
        env,
        "DB_NAME"
    );

    const databaseHost = requireEnv(
        env,
        "DB_HOST"
    );

    // ------------------------------------
    // 3. MIGRATION SANDBOX MODE
    // ------------------------------------

    const sandboxFlag =
        env.CROWDGATE_MIGRATION_SANDBOX;

    if (
        sandboxFlag !== undefined &&
        sandboxFlag !== "enabled"
    ) {
        throw new Error(
            "Invalid CROWDGATE_MIGRATION_SANDBOX value"
        );
    }

    const sandboxEnabled =
        sandboxFlag === "enabled";

    if (sandboxEnabled) {

        // Sandbox requires test environment.

        if (nodeEnv !== "test") {
            throw new Error(
                "Migration sandbox requires NODE_ENV=test"
            );
        }

        // Never allow sandbox mode to connect
        // to development or normal test databases.

        if (
            databaseName !==
            "crowdgate_migration_sandbox"
        ) {
            throw new Error(
                "Migration sandbox must use crowdgate_migration_sandbox"
            );
        }

        // Restrict disposable migration
        // experiments to local PostgreSQL.

        const allowedHosts = [
            "localhost",
            "127.0.0.1",
            "::1"
        ];

        if (!allowedHosts.includes(databaseHost)) {
            throw new Error(
                "Migration sandbox requires local PostgreSQL"
            );
        }
    }

    // ------------------------------------
    // 4. NORMAL TEST DATABASE SAFETY
    // ------------------------------------

    if (
        nodeEnv === "test" &&
        !sandboxEnabled &&
        databaseName !== "crowdgate_test_db"
    ) {
        throw new Error(
            "Test mode must use crowdgate_test_db"
        );
    }
// ========================================
// PRODUCTION DATABASE SAFETY
// ========================================

// Preserve the original error message
// expected by the existing test suite.

if (
    nodeEnv === "production" &&
    databaseName === "crowdgate_test_db"
) {
    throw new Error(
        "Production cannot use crowdgate_test_db"
    );
}

// Prevent production from connecting
// to the migration sandbox.

if (
    nodeEnv === "production" &&
    databaseName === "crowdgate_migration_sandbox"
) {
    throw new Error(
        "Production cannot use crowdgate_migration_sandbox"
    );
}

// ========================================
// PROTECT LOCAL DEVELOPMENT DATABASE
// ========================================

if (
    nodeEnv === "production" &&
    databaseName === "crowdgate_db"
) {
    throw new Error(
        "Production cannot use crowdgate_db"
    );
}

    // ------------------------------------
    // 6. DEVELOPMENT DATABASE SAFETY
    // ------------------------------------

    if (
        nodeEnv === "development" &&
        (
            databaseName === "crowdgate_test_db" ||
            databaseName === "crowdgate_migration_sandbox"
        )
    ) {
        throw new Error(
            "Development cannot use test or sandbox databases"
        );
    }

    // ------------------------------------
    // 7. RETURN CONFIGURATION
    // ------------------------------------

    return {

        nodeEnv,

        port: parsePort(
            env.PORT ?? "3000",
            "PORT"
        ),

        database: {

            host: databaseHost,

            port: parsePort(
                requireEnv(env, "DB_PORT"),
                "DB_PORT"
            ),

            name: databaseName,

            user: requireEnv(
                env,
                "DB_USER"
            ),

            password: requireEnv(
                env,
                "DB_PASSWORD"
            )
        }
    };
}

// ========================================
// APPLICATION CONFIGURATION
// ========================================

export const config = loadConfig(process.env);