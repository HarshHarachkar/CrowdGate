import { Pool } from "pg";

import {
    config
} from "../config/env.js";

// ========================================
// CROWDGATE DATABASE CONFIGURATION
// ========================================

// Check whether the backend is running
// in the production environment.

const isProduction =
    config.nodeEnv === "production";

// ========================================
// POSTGRESQL CONNECTION POOL
// ========================================

export const pool = new Pool({

    // ====================================
    // DATABASE CREDENTIALS
    // ====================================

    // Database server hostname.
    // Local example: localhost
    // Production example: Neon hostname

    host: config.database.host,

    // PostgreSQL server port.

    port: config.database.port,

    // Database name.

    database: config.database.name,

    // PostgreSQL username.

    user: config.database.user,

    // PostgreSQL password.

    password: config.database.password,

    // ====================================
    // SSL / TLS SECURITY
    // ====================================

    // Production:
    // Enable encrypted TLS connections.
    //
    // Development and tests:
    // Continue using local PostgreSQL
    // without TLS in our current setup.

    ssl: isProduction
        ? {
            rejectUnauthorized: true
        }
        : false,

    // ====================================
    // CONNECTION POOL SETTINGS
    // ====================================

    // Maximum number of connections.
    //
    // Production uses a smaller pool to
    // conserve cloud database resources.

    max: isProduction ? 5 : 10,

    // Maximum time allowed to establish
    // a database connection.

    connectionTimeoutMillis: 10000,

    // Close idle database connections
    // after 30 seconds.

    idleTimeoutMillis: 30000

});

// ========================================
// DATABASE POOL ERROR HANDLING
// ========================================

pool.on("error", (error) => {

    console.error(
        "Unexpected PostgreSQL pool error:",
        error.message
    );

});