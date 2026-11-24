import { Router } from "express";

import {
    createCategoryController,
    listCategoriesController
} from "../controllers/ticketCategory.controller.js";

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

// Create Ticket Category
router.post(
    "/:eventId/ticket-categories",
    createCategoryController
);

// List Ticket Categories
router.get(
    "/:eventId/ticket-categories",
    listCategoriesController
);

export default router;