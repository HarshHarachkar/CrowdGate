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

router.use(
    authenticate,
    authorize("ATTENDEE")
);

router.get(
    "/mine",
    myTicketsController
);

router.get(
    "/:ticketId/qr",
    ticketQRController
);

export default router;