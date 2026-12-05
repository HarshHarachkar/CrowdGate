import helmet from "helmet";
import cors from "cors";

import {
    rateLimit
} from "express-rate-limit";

import {
    config
} from "../config/env.js";

// ========================================
// HELMET SECURITY HEADERS
// ========================================

export const securityHeaders = helmet({

    // Avoid sending an HTTPS-only browser
    // policy during local HTTP development.

    strictTransportSecurity:
        config.nodeEnv === "production"

});

// ========================================
// CORS CONFIGURATION
// ========================================

const configuredOrigins =
    process.env.CORS_ORIGINS;

if (
    config.nodeEnv === "production" &&
    !configuredOrigins
) {
    throw new Error(
        "CORS_ORIGINS is required in production"
    );
}

export const allowedOrigins = (
    configuredOrigins ?? "http://localhost:5173"
)
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

export const corsMiddleware = cors({

    origin(origin, callback) {

        // Requests without an Origin header
        // include many native Android requests.

        if (!origin) {
            callback(null, false);
            return;
        }

        if (allowedOrigins.includes(origin)) {
            callback(null, origin);
            return;
        }

        // Do not grant browser CORS access.
        callback(null, false);
    },

    methods: [
        "GET",
        "POST",
        "PATCH",
        "PUT",
        "DELETE"
    ],

    allowedHeaders: [
        "Content-Type",
        "Authorization"
    ],

    credentials: false,

    maxAge: 600
});

// ========================================
// GENERAL API RATE LIMIT
// ========================================

export const apiLimiter = rateLimit({

    windowMs: 15 * 60 * 1000,

    limit: 300,

    standardHeaders: "draft-8",

    legacyHeaders: false,

    message: {
        success: false,
        message:
            "Too many requests. Please try again later."
    }

});

// ========================================
// AUTHENTICATION RATE LIMIT
// ========================================

export const authLimiter = rateLimit({

    windowMs: 15 * 60 * 1000,

    limit: 20,

    standardHeaders: "draft-8",

    legacyHeaders: false,

    message: {
        success: false,
        message:
            "Too many authentication requests. Please try again later."
    }

});