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

router.use(
    authenticate,
    authorize("ORGANIZER")
);

// Create gate permission
router.post(
    "/:eventId/gate-permissions",
    createGatePermissionController
);

// List gate permissions
router.get(
    "/:eventId/gate-permissions",
    listGatePermissionsController
);

export default router;