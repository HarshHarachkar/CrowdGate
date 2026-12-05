import express from "express";

// Database
import { pool } from "./database/database.js";

// Routes
import authRoutes from "./routes/auth.routes.js";
import eventRoutes from "./routes/event.routes.js";
import gateRoutes from "./routes/gate.routes.js";
import staffAssignmentRoutes from "./routes/staffAssignment.routes.js";
import ticketCategoryRoutes from "./routes/ticketCategory.routes.js";
import gatePermissionRoutes from "./routes/gatePermission.routes.js";
import ticketRoutes from "./routes/ticket.routes.js";
import ticketRetrievalRoutes from "./routes/ticketRetrieval.routes.js";
import ticketVerificationRoutes from "./routes/ticketVerification.routes.js";
import swaggerUi from "swagger-ui-express";

import {
    openApiDocument
} from "./docs/openapi.js";
import {
    securityHeaders,
    corsMiddleware,
    apiLimiter,
    authLimiter
} from "./middleware/security.js";

import {
    config
} from "./config/env.js";

import {
    errorHandler
} from "./middleware/errorHandler.js";

import {
    notFound
} from "./middleware/notFound.js";

// Initialize Express
const app = express();

// ========================================
// SECURITY MIDDLEWARE
// ========================================

// Hide Express implementation details.
app.disable("x-powered-by");

// Apply HTTP security headers.
app.use(securityHeaders);

// Apply browser origin restrictions.
app.use(corsMiddleware);

// Rate-limit live API traffic.
//
// Integration tests use a separate isolated
// limiter test suite instead of sharing the
// live server's counters.
if (config.nodeEnv !== "test") {

    app.use("/api", apiLimiter);

    app.use("/api/auth", authLimiter);

}

// Parse request bodies.
app.use(express.json({ limit: "10kb" }));
// ========================================
// SWAGGER API DOCUMENTATION
// ========================================

// Swagger is available in development
// and test environments only.

if (config.nodeEnv !== "production") {

    // OpenAPI JSON specification
    app.get("/api/openapi.json", (_req, res) => {

        res.status(200).json(
            openApiDocument
        );
    });

    // Interactive Swagger UI
    app.use(
        "/api/docs",
        swaggerUi.serve,
        swaggerUi.setup(openApiDocument, {
            explorer: true,
            swaggerOptions: {
                persistAuthorization: false
            }
        })
    );
}

// Root endpoint
app.get("/", (_req, res) => {
    res.send("Welcome to CrowdGate Backend!");
});

// Health check
app.get("/api/health", (_req, res) => {
    res.json({
        success: true,
        message: "CrowdGate API is running"
    });
});

// ========================================
// TEMPORARY TEST DATABASE CHECK
// ========================================

if (process.env.NODE_ENV === "test") {
    app.get("/api/test/database", async (_req, res, next) => {
        try {
            const result = await pool.query<{
                database_name: string;
            }>(
                "SELECT current_database() AS database_name"
            );

            res.json({
                success: true,
                database: result.rows[0].database_name
            });

        } catch (error) {
            next(error);
        }
    });
}

// ========================================
// API ROUTES
// ========================================

// Authentication
app.use("/api/auth", authRoutes);

// Event management
app.use("/api/events", eventRoutes);

// Gate management
app.use("/api/events", gateRoutes);

// Staff assignments
app.use("/api/events", staffAssignmentRoutes);

// Ticket categories
app.use("/api/events", ticketCategoryRoutes);

// Gate permissions
app.use("/api/events", gatePermissionRoutes);

// Ticket issuance
app.use("/api/events", ticketRoutes);

// STAFF: QR ticket verification
app.use("/api/tickets", ticketVerificationRoutes);

// ATTENDEE: Personal tickets and QR retrieval
app.use("/api/tickets", ticketRetrievalRoutes);

// ========================================
// GLOBAL ERROR HANDLER
// ========================================

// ========================================
// UNKNOWN API ROUTES
// ========================================

app.use(notFound);

// ========================================
// GLOBAL ERROR HANDLER
// ========================================

app.use(errorHandler);

export default app;