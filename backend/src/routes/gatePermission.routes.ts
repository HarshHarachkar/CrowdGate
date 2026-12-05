import { Router } from "express";

import {
    createGatePermissionController,
    listGatePermissionsController
} from "../controllers/gatePermission.controller.js";

import {
    authenticate
} from "../middleware/authenticate.js";

import {
    authorize
} from "../middleware/authorize.js";

const router = Router();

// ========================================
// CREATE GATE PERMISSION
// ========================================

router.post(
    "/:eventId/gate-permissions",
    authenticate,
    authorize("ORGANIZER"),
    createGatePermissionController
);

// ========================================
// LIST GATE PERMISSIONS
// ========================================

router.get(
    "/:eventId/gate-permissions",
    authenticate,
    authorize("ORGANIZER"),
    listGatePermissionsController
);

export default router;