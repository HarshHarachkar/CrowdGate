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

// All gate APIs require organizer access.
router.use(
    authenticate,
    authorize("ORGANIZER")
);

// Create Gate
router.post(
    "/:eventId/gates",
    createGateController
);

// List Gates
router.get(
    "/:eventId/gates",
    listGatesController
);

// Rename Gate
router.patch(
    "/:eventId/gates/:gateId",
    renameGateController
);

// Enable / Disable Gate
router.patch(
    "/:eventId/gates/:gateId/status",
    gateStatusController
);

export default router;