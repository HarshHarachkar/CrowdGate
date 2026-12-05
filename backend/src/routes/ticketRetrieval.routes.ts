import { Router } from "express";

import {
    myTicketsController,
    ticketQRController
} from "../controllers/ticketRetrieval.controller.js";

import {
    authenticate
} from "../middleware/authenticate.js";

import {
    authorize
} from "../middleware/authorize.js";

const router = Router();

// ========================================
// ATTENDEE: LIST OWN TICKETS
// ========================================

router.get(
    "/mine",
    authenticate,
    authorize("ATTENDEE"),
    myTicketsController
);

// ========================================
// ATTENDEE: RETRIEVE TICKET QR
// ========================================

router.get(
    "/:ticketId/qr",
    authenticate,
    authorize("ATTENDEE"),
    ticketQRController
);

export default router;