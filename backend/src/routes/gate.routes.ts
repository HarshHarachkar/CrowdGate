import { Router } from "express";

import {
    createGateController,
    listGatesController,
    renameGateController,
    gateStatusController
} from "../controllers/gate.controller.js";

import {
    authenticate
} from "../middleware/authenticate.js";

import {
    authorize
} from "../middleware/authorize.js";

const router = Router();

// Create Gate
router.post(
    "/:eventId/gates",
    authenticate,
    authorize("ORGANIZER"),
    createGateController
);

// List Gates
router.get(
    "/:eventId/gates",
    authenticate,
    authorize("ORGANIZER"),
    listGatesController
);

// Rename Gate
router.patch(
    "/:eventId/gates/:gateId",
    authenticate,
    authorize("ORGANIZER"),
    renameGateController
);

// Enable / Disable Gate
router.patch(
    "/:eventId/gates/:gateId/status",
    authenticate,
    authorize("ORGANIZER"),
    gateStatusController
);

export default router;