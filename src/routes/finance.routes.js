import express from "express";
import { protect, adminOnly } from "../middleware/auth.middleware.js";

import {
  getIncome,
  createIncome,
  updateIncome,
  deleteIncome,
  getExpenses,
  createExpense,
  updateExpense,
  deleteExpense,
  getFinanceTransactions,
  getFinanceReports,
  getFinanceSettings,
  updateFinanceSettings,
} from "../controllers/finance.controller.js";

const router = express.Router();

// Finance APIs are restricted to active Admin and Super Admin.
router.use(protect, adminOnly);

// Income
router.get("/income", getIncome);
router.post("/income", createIncome);
router.put("/income/:id", updateIncome);
router.delete("/income/:id", deleteIncome);

// Expenses
router.get("/expenses", getExpenses);
router.post("/expenses", createExpense);
router.put("/expenses/:id", updateExpense);
router.delete("/expenses/:id", deleteExpense);

// Combined financial records
router.get("/transactions", getFinanceTransactions);

// Reports
router.get("/reports", getFinanceReports);

// Settings
router.get("/settings", getFinanceSettings);
router.put("/settings", updateFinanceSettings);

export default router;