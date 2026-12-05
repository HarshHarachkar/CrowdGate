import app from "./app.js";

import {
    pool
} from "./database/database.js";

import {
    config
} from "./config/env.js";

import type {
    Server
} from "node:http";

// ========================================
// SERVER STATE
// ========================================

let server: Server | undefined;

let shuttingDown = false;

// ========================================
// START SERVER
// ========================================

async function startServer(): Promise<void> {

    try {

        // STEP 1: Check PostgreSQL connection

        await pool.query("SELECT 1");

        console.log(
            "PostgreSQL connection established"
        );

        // STEP 2: Start Express

        server = app.listen(config.port, () => {

            console.log(
                `CrowdGate server running on http://localhost:${config.port}`
            );

            console.log(
                `Environment: ${config.nodeEnv}`
            );

        });

        server.on("error", (error) => {

            console.error(
                "HTTP server error:",
                error.message
            );

            void shutdown("HTTP_ERROR", true);

        });

    } catch (error) {

        console.error(
            "CrowdGate startup failed:",
            error instanceof Error
                ? error.message
                : "Unknown startup error"
        );

        try {
            await pool.end();
        } catch {
            // Preserve the startup failure.
        }

        process.exitCode = 1;
    }
}

// ========================================
// GRACEFUL SHUTDOWN
// ========================================

async function shutdown(
    signal: string,
    failed = false
): Promise<void> {

    if (shuttingDown) {
        return;
    }

    shuttingDown = true;

    console.log(
        `CrowdGate shutting down: ${signal}`
    );

    try {

        // Stop accepting new HTTP requests.

        if (server) {

            await new Promise<void>((resolve, reject) => {

                server!.close((error) => {

                    if (error) {
                        reject(error);
                        return;
                    }

                    resolve();
                });

            });

        }

        // Close PostgreSQL connections.

        await pool.end();

        console.log(
            "CrowdGate shutdown completed"
        );

        process.exitCode = failed ? 1 : 0;

    } catch (error) {

        console.error(
            "Shutdown failed:",
            error
        );

        process.exitCode = 1;

    }
}

// ========================================
// PROCESS SIGNALS
// ========================================

process.on("SIGINT", () => {
    void shutdown("SIGINT");
});

process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
});

// ========================================
// START APPLICATION
// ========================================

void startServer();