import { Router } from "express";

import {
    registerController,
    loginController,
    getProfileController
} from "../controllers/auth.controller.js";

import {
    authenticate
} from "../middleware/authenticate.js";

import {
    authorize
} from "../middleware/authorize.js";

import {
    config
} from "../config/env.js";

const router = Router();

// ========================================
// PUBLIC ROUTES
// ========================================

// Register a new attendee account
router.post(
    "/register",
    registerController
);

// Login
router.post(
    "/login",
    loginController
);

// ========================================
// PROTECTED ROUTES
// ========================================

// Get authenticated user's profile
router.get(
    "/me",
    authenticate,
    getProfileController
);

// ========================================
// DEVELOPMENT / TEST ROUTES
// ========================================

// This temporary RBAC endpoint is available
// only in development and test environments.
//
// It is disabled in production.

if (config.nodeEnv !== "production") {

    router.get(
        "/organizer-test",

        authenticate,

        authorize("ORGANIZER"),

        (_req, res) => {

            res.status(200).json({
                success: true,
                message: "Organizer access granted"
            });
        }
    );
}

export default router;