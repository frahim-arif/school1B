
import mongoose from "mongoose";

import Income from "../models/Income.js";
import Expense from "../models/Expense.js";
import FinanceSetting from "../models/FinanceSetting.js";
import FeeTransaction from "../models/FeeTransaction.js";
import PayrollRecord from "../models/PayrollRecord.js";

const METHODS = [
  "Cash",
  "UPI",
  "Card",
  "Bank Transfer",
  "Cheque",
  "Other",
];

const money = (value) =>
  Math.round(Number(value || 0) * 100) / 100;

const makeReceipt = (prefix) =>
  `${prefix}-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

// --------------------------------------------------
// DATE VALIDATION
// --------------------------------------------------

const isValidDateInput = (value) => {
  if (!value) return false;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
};

const getDateFilter = (query) => {
  const { from, to } = query;

  if (from && !isValidDateInput(from)) {
    return {
      error: "Invalid From Date. Use YYYY-MM-DD format.",
    };
  }

  if (to && !isValidDateInput(to)) {
    return {
      error: "Invalid To Date. Use YYYY-MM-DD format.",
    };
  }

  if (from && to && from > to) {
    return {
      error: "From Date cannot be after To Date.",
    };
  }

  const filter = {};

  if (from) {
    filter.$gte = new Date(`${from}T00:00:00.000+05:30`);
  }

  if (to) {
    filter.$lte = new Date(`${to}T23:59:59.999+05:30`);
  }

  return { filter };
};

// --------------------------------------------------
// PAYMENT METHOD VALIDATION
// --------------------------------------------------

const getEnabledPaymentMethods = async () => {
  const settings = await FinanceSetting.findOne().lean();

  if (
    settings &&
    Array.isArray(settings.paymentMethods) &&
    settings.paymentMethods.length
  ) {
    return settings.paymentMethods.filter((method) =>
      METHODS.includes(method)
    );
  }

  return ["Cash", "UPI", "Bank Transfer", "Card"];
};

const validatePaymentMethod = async (paymentMethod) => {
  const enabledMethods = await getEnabledPaymentMethods();

  return enabledMethods.includes(paymentMethod);
};

// --------------------------------------------------
// COMMON ENTRY VALIDATION
// --------------------------------------------------

const getEntryPayload = (body) => {
  const title = String(body.title || "").trim();
  const category = String(body.category || "").trim();
  const amount = Number(body.amount);
  const date = new Date(body.date);
  const paymentMethod = body.paymentMethod || "Cash";

  if (!title) {
    return { error: "Title is required." };
  }

  if (!category) {
    return { error: "Category is required." };
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    return {
      error: "Amount must be greater than zero.",
    };
  }

  if (
    !body.date ||
    Number.isNaN(date.getTime())
  ) {
    return {
      error: "A valid date is required.",
    };
  }

  if (!METHODS.includes(paymentMethod)) {
    return {
      error: "Invalid payment method.",
    };
  }

  return {
    data: {
      title,
      category,
      amount: money(amount),
      date,
      paymentMethod,
      reference: String(body.reference || "").trim(),
      description: String(body.description || "").trim(),
      ...(body.receivedFrom !== undefined && {
        receivedFrom: String(body.receivedFrom).trim(),
      }),
      ...(body.paidTo !== undefined && {
        paidTo: String(body.paidTo).trim(),
      }),
    },
  };
};

// --------------------------------------------------
// CREATE ENTRY
// --------------------------------------------------

const createEntry = (Model, partyField, prefix) => async (req, res) => {
  try {
    const validated = getEntryPayload(req.body);

    if (validated.error) {
      return res.status(400).json({
        success: false,
        message: validated.error,
      });
    }

    const allowed = await validatePaymentMethod(
      validated.data.paymentMethod
    );

    if (!allowed) {
      return res.status(400).json({
        success: false,
        message: "This payment method is disabled in Finance Settings.",
      });
    }

    const settings = await FinanceSetting.findOne().lean();
    const receiptPrefix = settings?.receiptPrefix || prefix;

    const record = await Model.create({
      ...validated.data,
      receipt: makeReceipt(receiptPrefix),
      [partyField]: String(req.body[partyField] || "").trim(),
      createdBy: req.user?._id || null,
    });

    return res.status(201).json({
      success: true,
      message: "Record created successfully.",
      record,
    });
  } catch (error) {
    console.error("CREATE FINANCE ENTRY:", error);

    return res.status(500).json({
      success: false,
      message: "Record create nahi ho saka.",
    });
  }
};

// --------------------------------------------------
// LIST INCOME / EXPENSE
// --------------------------------------------------

const listEntries = (Model) => async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number(req.query.limit) || 100)
    );

    const search = String(req.query.search || "").trim();
    const filter = {};

    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: "i" } },
        { category: { $regex: search, $options: "i" } },
        { receipt: { $regex: search, $options: "i" } },
        { reference: { $regex: search, $options: "i" } },
      ];
    }

    if (req.query.category) {
      filter.category = req.query.category;
    }

    const dateResult = getDateFilter(req.query);

    if (dateResult.error) {
      return res.status(400).json({
        success: false,
        message: dateResult.error,
      });
    }

    if (Object.keys(dateResult.filter).length) {
      filter.date = dateResult.filter;
    }

    const [records, total, totalAmount] = await Promise.all([
      Model.find(filter)
        .populate("createdBy", "name email")
        .sort({ date: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      Model.countDocuments(filter),

      Model.aggregate([
        { $match: filter },
        {
          $group: {
            _id: null,
            amount: { $sum: "$amount" },
          },
        },
      ]),
    ]);

    return res.json({
      success: true,
      records,
      count: total,
      page,
      pages: Math.ceil(total / limit),
      totalAmount: money(totalAmount[0]?.amount || 0),
    });
  } catch (error) {
    console.error("LIST FINANCE ENTRIES:", error);

    return res.status(500).json({
      success: false,
      message: "Records load nahi ho sake.",
    });
  }
};

// --------------------------------------------------
// UPDATE ENTRY
// --------------------------------------------------

const updateEntry = (Model, partyField) => async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid record ID.",
      });
    }

    const validated = getEntryPayload(req.body);

    if (validated.error) {
      return res.status(400).json({
        success: false,
        message: validated.error,
      });
    }

    const allowed = await validatePaymentMethod(
      validated.data.paymentMethod
    );

    if (!allowed) {
      return res.status(400).json({
        success: false,
        message: "This payment method is disabled in Finance Settings.",
      });
    }

    const update = {
      ...validated.data,
      [partyField]: String(req.body[partyField] || "").trim(),
    };

    const record = await Model.findByIdAndUpdate(
      req.params.id,
      { $set: update },
      {
        returnDocument: "after",
        runValidators: true,
      }
    );

    if (!record) {
      return res.status(404).json({
        success: false,
        message: "Record not found.",
      });
    }

    return res.json({
      success: true,
      message: "Record updated successfully.",
      record,
    });
  } catch (error) {
    console.error("UPDATE FINANCE ENTRY:", error);

    return res.status(500).json({
      success: false,
      message: "Record update nahi ho saka.",
    });
  }
};

// --------------------------------------------------
// DELETE ENTRY
// --------------------------------------------------

const deleteEntry = (Model) => async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid record ID.",
      });
    }

    const record = await Model.findByIdAndDelete(req.params.id);

    if (!record) {
      return res.status(404).json({
        success: false,
        message: "Record not found.",
      });
    }

    return res.json({
      success: true,
      message: "Record deleted successfully.",
    });
  } catch (error) {
    console.error("DELETE FINANCE ENTRY:", error);

    return res.status(500).json({
      success: false,
      message: "Record delete nahi ho saka.",
    });
  }
};

// --------------------------------------------------
// INCOME APIs
// --------------------------------------------------

export const getIncome = listEntries(Income);
export const createIncome = createEntry(
  Income,
  "receivedFrom",
  "FIN-IN"
);
export const updateIncome = updateEntry(
  Income,
  "receivedFrom"
);
export const deleteIncome = deleteEntry(Income);

// --------------------------------------------------
// EXPENSE APIs
// --------------------------------------------------

export const getExpenses = listEntries(Expense);
export const createExpense = createEntry(
  Expense,
  "paidTo",
  "FIN-EX"
);
export const updateExpense = updateEntry(
  Expense,
  "paidTo"
);
export const deleteExpense = deleteEntry(Expense);

// --------------------------------------------------
// FINANCE TRANSACTIONS
// --------------------------------------------------

export const getFinanceTransactions = async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number(req.query.limit) || 50)
    );

    const search = String(req.query.search || "").trim();
    const method = String(req.query.paymentMethod || "").trim();

    if (method && !METHODS.includes(method)) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment method.",
      });
    }

    const dateResult = getDateFilter(req.query);

    if (dateResult.error) {
      return res.status(400).json({
        success: false,
        message: dateResult.error,
      });
    }

    const dateQuery = dateResult.filter;

    const [fees, incomes, expenses, payroll] = await Promise.all([
      FeeTransaction.find({
        paymentDate: {
          $ne: null,
          ...dateQuery,
        },
        ...(method && { paymentMethod: method }),
      }).lean(),

      Income.find({
        ...(Object.keys(dateQuery).length && {
          date: dateQuery,
        }),
        ...(method && { paymentMethod: method }),
      }).lean(),

      Expense.find({
        ...(Object.keys(dateQuery).length && {
          date: dateQuery,
        }),
        ...(method && { paymentMethod: method }),
      }).lean(),

      PayrollRecord.find({
        status: "Paid",
        paymentDate: {
          $ne: null,
          ...dateQuery,
        },
        ...(method && { paymentMethod: method }),
      })
        .populate("staff", "firstName lastName staffId")
        .lean(),
    ]);

    const records = [
      ...fees.map((item) => ({
        _id: `fee-${item._id}`,
        sourceId: item._id,
        type: "Income",
        source: "Fee Collection",
        title: item.student || "Student Fee",
        category: "Fees",
        receipt: item.receipt,
        amount: money(item.amount),
        date: item.paymentDate,
        paymentMethod: item.paymentMethod,
        reference: item.receipt,
        admissionNo: item.admissionNo,
        className: item.className,
      })),

      ...incomes.map((item) => ({
        _id: `income-${item._id}`,
        sourceId: item._id,
        type: "Income",
        source: "Other Income",
        title: item.title,
        category: item.category,
        receipt: item.receipt,
        amount: money(item.amount),
        date: item.date,
        paymentMethod: item.paymentMethod,
        reference: item.reference,
      })),

      ...expenses.map((item) => ({
        _id: `expense-${item._id}`,
        sourceId: item._id,
        type: "Expense",
        source: "School Expense",
        title: item.title,
        category: item.category,
        receipt: item.receipt,
        amount: money(item.amount),
        date: item.date,
        paymentMethod: item.paymentMethod,
        reference: item.reference,
      })),

      ...payroll.map((item) => ({
        _id: `payroll-${item._id}`,
        sourceId: item._id,
        type: "Expense",
        source: "Payroll",
        title: item.staff
          ? `${item.staff.firstName || ""} ${item.staff.lastName || ""}`.trim()
          : "Staff Salary",
        category: "Salary",
        receipt:
          item.paymentReference ||
          `PAY-${item.year}-${item.month}`,
        amount: money(item.netSalary),
        date: item.paymentDate,
        paymentMethod: item.paymentMethod || "Other",
        reference: item.paymentReference || "",
      })),
    ];

    const filtered = records
      .filter((item) => {
        if (!search) return true;

        const text = [
          item.title,
          item.category,
          item.receipt,
          item.reference,
          item.source,
          item.className,
          item.admissionNo,
        ]
          .join(" ")
          .toLowerCase();

        return text.includes(search.toLowerCase());
      })
      .sort(
        (a, b) =>
          new Date(b.date || 0) - new Date(a.date || 0)
      );

    // Calculate summary before pagination.
    const totalIncome = money(
      filtered
        .filter((item) => item.type === "Income")
        .reduce((sum, item) => sum + item.amount, 0)
    );

    const totalExpense = money(
      filtered
        .filter((item) => item.type === "Expense")
        .reduce((sum, item) => sum + item.amount, 0)
    );

    const count = filtered.length;
    const pages = Math.ceil(count / limit);

    const paginatedRecords = filtered.slice(
      (page - 1) * limit,
      page * limit
    );

    return res.json({
      success: true,
      records: paginatedRecords,
      count,
      page,
      limit,
      pages,
      summary: {
        income: totalIncome,
        expenses: totalExpense,
        balance: money(totalIncome - totalExpense),
      },
    });
  } catch (error) {
    console.error("GET FINANCE TRANSACTIONS:", error);

    return res.status(500).json({
      success: false,
      message: "Finance transactions load nahi ho sake.",
    });
  }
};

// --------------------------------------------------
// FINANCE REPORTS
// --------------------------------------------------

export const getFinanceReports = async (req, res) => {
  try {
    const dateResult = getDateFilter(req.query);

    if (dateResult.error) {
      return res.status(400).json({
        success: false,
        message: dateResult.error,
      });
    }

    const dateFilter = dateResult.filter;

    const feeFilter = {
      paymentDate: {
        $ne: null,
        ...dateFilter,
      },
    };

    const entryFilter = Object.keys(dateFilter).length
      ? { date: dateFilter }
      : {};

    const payrollFilter = {
      status: "Paid",
      paymentDate: {
        $ne: null,
        ...dateFilter,
      },
    };

    const [
      feeResult,
      incomeResult,
      expenseResult,
      payrollResult,
    ] = await Promise.all([
      FeeTransaction.aggregate([
        { $match: feeFilter },
        {
          $group: {
            _id: null,
            total: { $sum: "$amount" },
            count: { $sum: 1 },
          },
        },
      ]),

      Income.aggregate([
        { $match: entryFilter },
        {
          $group: {
            _id: null,
            total: { $sum: "$amount" },
            count: { $sum: 1 },
          },
        },
      ]),

      Expense.aggregate([
        { $match: entryFilter },
        {
          $group: {
            _id: null,
            total: { $sum: "$amount" },
            count: { $sum: 1 },
          },
        },
      ]),

      PayrollRecord.aggregate([
        { $match: payrollFilter },
        {
          $group: {
            _id: null,
            total: { $sum: "$netSalary" },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const feeCollection = money(
      feeResult[0]?.total || 0
    );

    const otherIncome = money(
      incomeResult[0]?.total || 0
    );

    const otherExpenses = money(
      expenseResult[0]?.total || 0
    );

    const payrollExpenses = money(
      payrollResult[0]?.total || 0
    );

    const totalIncome = money(
      feeCollection + otherIncome
    );

    const totalExpenses = money(
      otherExpenses + payrollExpenses
    );

    return res.json({
      success: true,
      report: {
        feeCollection,
        otherIncome,
        totalIncome,
        otherExpenses,
        payrollExpenses,
        totalExpenses,
        netBalance: money(totalIncome - totalExpenses),

        feePayments: feeResult[0]?.count || 0,
        incomeRecords: incomeResult[0]?.count || 0,
        expenseRecords: expenseResult[0]?.count || 0,
        payrollPayments: payrollResult[0]?.count || 0,
      },
    });
  } catch (error) {
    console.error("GET FINANCE REPORTS:", error);

    return res.status(500).json({
      success: false,
      message: "Finance reports load nahi ho sake.",
    });
  }
};

// --------------------------------------------------
// FINANCE SETTINGS - GET
// --------------------------------------------------

export const getFinanceSettings = async (req, res) => {
  try {
    let settings = await FinanceSetting.findOne();

    if (!settings) {
      settings = await FinanceSetting.create({});
    }

    return res.json({
      success: true,
      settings,
    });
  } catch (error) {
    console.error("GET FINANCE SETTINGS:", error);

    return res.status(500).json({
      success: false,
      message: "Finance settings load nahi ho sakin.",
    });
  }
};

// --------------------------------------------------
// FINANCE SETTINGS - UPDATE
// --------------------------------------------------

export const updateFinanceSettings = async (req, res) => {
  try {
    const {
      schoolName,
      currency,
      receiptPrefix,
      paymentMethods,
    } = req.body;

    const update = {};

    if (schoolName !== undefined) {
      const value = String(schoolName).trim();

      if (!value) {
        return res.status(400).json({
          success: false,
          message: "School name cannot be empty.",
        });
      }

      update.schoolName = value;
    }

    if (currency !== undefined) {
      const value = String(currency).trim();

      if (value !== "INR") {
        return res.status(400).json({
          success: false,
          message: "Unsupported currency.",
        });
      }

      update.currency = value;
    }

    if (receiptPrefix !== undefined) {
      const value = String(receiptPrefix)
        .trim()
        .toUpperCase();

      if (!value || value.length > 12) {
        return res.status(400).json({
          success: false,
          message: "Receipt prefix must be 1 to 12 characters.",
        });
      }

      update.receiptPrefix = value;
    }

    if (paymentMethods !== undefined) {
      if (
        !Array.isArray(paymentMethods) ||
        paymentMethods.length === 0 ||
        paymentMethods.some(
          (item) => !METHODS.includes(item)
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Select at least one valid payment method.",
        });
      }

      update.paymentMethods = [
        ...new Set(paymentMethods),
      ];
    }

    if (Object.keys(update).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid settings were provided.",
      });
    }

    const settings = await FinanceSetting.findOneAndUpdate(
      {},
      { $set: update },
      {
        returnDocument: "after",
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    );

    return res.json({
      success: true,
      message: "Finance settings save ho gayi.",
      settings,
    });
  } catch (error) {
    console.error("UPDATE FINANCE SETTINGS:", error);

    return res.status(500).json({
      success: false,
      message: "Finance settings save nahi ho sakin.",
    });
  }
};
