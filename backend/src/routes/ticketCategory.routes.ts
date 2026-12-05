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

// ========================================
// CREATE TICKET CATEGORY
// ========================================

router.post(
    "/:eventId/ticket-categories",
    authenticate,
    authorize("ORGANIZER"),
    createCategoryController
);

// ========================================
// LIST TICKET CATEGORIES
// ========================================

router.get(
    "/:eventId/ticket-categories",
    authenticate,
    authorize("ORGANIZER"),
    listCategoriesController
);

export default router;