import express from "express";

import {
  getStaff,
  getStaffById,
  createStaff,
  updateStaff,
  deactivateStaff,
} from "../controllers/staff.controller.js";

import { protect } from "../middleware/auth.middleware.js";
import { adminOnly } from "../middleware/adminOnly.js";

const router = express.Router();

// All staff routes require admin authentication
router.use(protect, adminOnly);

router.get("/", getStaff);
router.post("/", createStaff);
router.get("/:id", getStaffById);
router.patch("/:id", updateStaff);
router.delete("/:id", deactivateStaff);

export default router;