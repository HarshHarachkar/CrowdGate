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

const router = Router();

// Public Routes

router.post("/register", registerController);

router.post("/login", loginController);

// Protected Route

router.get(
    "/me",
    authenticate,
    getProfileController
);

// Temporary RBAC Test Route

router.get(
    "/organizer-test",
    authenticate,
    authorize("ORGANIZER"),
    (_req, res) => {
        res.json({
            success: true,
            message: "Organizer access granted"
        });
    }
);

export default router;