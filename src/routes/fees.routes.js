
import Student from "../models/Student.js";
import express from "express";
import mongoose from "mongoose";
import Fee from "../models/Fee.js";
import FeeTransaction from "../models/FeeTransaction.js";

const router = express.Router();

const ALLOWED_METHODS = [
  "Cash",
  "UPI",
  "Card",
  "Bank Transfer",
  "Other",
];

function makeReceiptNumber() {
  const date = new Date();

  const datePart = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("");

  const randomPart = Math.random()
    .toString(36)
    .slice(2, 8)
    .toUpperCase();

  return `RCPT-${datePart}-${randomPart}`;
}

function getPaymentStatus(amount, paid) {
  if (paid <= 0) return "Pending";
  if (paid >= amount) return "Paid";
  return "Partial";
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getLocalDayRange() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);

  const end = new Date(start);
  end.setDate(end.getDate() + 1);

  return { start, end };
}

function parsePaymentDate(value) {
  if (!value) return new Date();

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));

  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const date = new Date(year, month - 1, day, 12, 0, 0);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  return date;
}

function addSessionFilter(filter, query = {}) {
  const session = String(query.session || "").trim();

  if (session) {
    filter.session = session;
  }

  return filter;
}

function buildFeeFilter(query = {}) {
  const filter = {};

  const search = String(query.search || "").trim();
  const className = String(query.className || "").trim();
  const status = String(query.status || "").trim();

  if (className) {
    filter.className = className;
  }

  if (["Paid", "Partial", "Pending"].includes(status)) {
    filter.status = status;
  }

  addSessionFilter(filter, query);

  if (query.from || query.to) {
    filter.createdAt = {};

    if (query.from) {
      const from = new Date(query.from);

      if (Number.isNaN(from.getTime())) {
        throw new Error("Invalid from date.");
      }

      from.setHours(0, 0, 0, 0);
      filter.createdAt.$gte = from;
    }

    if (query.to) {
      const to = new Date(query.to);

      if (Number.isNaN(to.getTime())) {
        throw new Error("Invalid to date.");
      }

      to.setHours(23, 59, 59, 999);
      filter.createdAt.$lte = to;
    }
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");

    filter.$or = [
      { receipt: regex },
      { student: regex },
      { admissionNo: regex },
      { className: regex },
    ];
  }

  return filter;
}

function buildTransactionFilter(query = {}) {
  const filter = {};

  const search = String(query.search || "").trim();
  const className = String(query.className || "").trim();
  const paymentMethod = String(query.paymentMethod || "").trim();

  if (className) {
    filter.className = className;
  }

  if (ALLOWED_METHODS.includes(paymentMethod)) {
    filter.paymentMethod = paymentMethod;
  }

  addSessionFilter(filter, query);

  if (query.from || query.to) {
    filter.paymentDate = {};

    if (query.from) {
      const from = new Date(query.from);

      if (Number.isNaN(from.getTime())) {
        throw new Error("Invalid from date.");
      }

      from.setHours(0, 0, 0, 0);
      filter.paymentDate.$gte = from;
    }

    if (query.to) {
      const to = new Date(query.to);

      if (Number.isNaN(to.getTime())) {
        throw new Error("Invalid to date.");
      }

      to.setHours(23, 59, 59, 999);
      filter.paymentDate.$lte = to;
    }
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");

    filter.$or = [
      { receipt: regex },
      { student: regex },
      { admissionNo: regex },
      { className: regex },
    ];
  }

  return filter;
}

function csvCell(value) {
  const text = String(value ?? "");
  return `"${text.replace(/"/g, '""')}"`;
}

function getPagination(query = {}) {
  const page = Math.max(
    1,
    Number.parseInt(query.page, 10) || 1
  );

  const limit = Math.min(
    100,
    Math.max(1, Number.parseInt(query.limit, 10) || 20)
  );

  return { page, limit };
}

function paginationData(page, limit, totalRecords) {
  return {
    page,
    limit,
    totalRecords,
    totalPages: Math.ceil(totalRecords / limit),
  };
}

// --------------------------------------------------
// GET /api/fees/students/search
// --------------------------------------------------

router.get("/students/search", async (req, res) => {
  try {
    const search = String(
      req.query.search || req.query.name || ""
    ).trim();

    const className = String(req.query.className || "").trim();
    const section = String(req.query.section || "").trim();
    const rollNo = String(req.query.rollNo || "").trim();

    const filter = { status: "Active" };

    if (className) {
      filter.className = new RegExp(
        escapeRegex(className),
        "i"
      );
    }

    if (section) {
      filter.section = new RegExp(
        escapeRegex(section),
        "i"
      );
    }

    if (rollNo) {
      if (!/^\d+$/.test(rollNo)) {
        return res.status(400).json({
          success: false,
          message: "Invalid roll number.",
        });
      }

      filter.rollNo = Number(rollNo);
    }

    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");

      filter.$or = [
        { firstName: regex },
        { houseName: regex },
        { lastName: regex },
        { admissionNo: regex },
      ];

      if (/^\d+$/.test(search)) {
        filter.$or.push({
          rollNo: Number(search),
        });
      }
    }

    if (!search && !className && !section && !rollNo) {
      return res.json({
        success: true,
        count: 0,
        students: [],
      });
    }

    const students = await Student.find(filter)
      .select(
        "_id admissionNo rollNo firstName houseName lastName className section session phone status"
      )
      .sort({
        className: 1,
        section: 1,
        rollNo: 1,
      })
      .limit(30)
      .lean();

    const result = students.map((item) => {
      const fullName = [
        item.firstName,
        item.houseName,
        item.lastName,
      ]
        .filter(Boolean)
        .join(" ");

      return {
        ...item,
        name: fullName,
        student: fullName,
      };
    });

    return res.json({
      success: true,
      count: result.length,
      students: result,
    });
  } catch (error) {
    console.error("Student fee search error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to search students.",
    });
  }
});

// --------------------------------------------------
// GET /api/fees
// Optional: ?search=AMA-2026-001&session=2026-2027
// --------------------------------------------------

router.get("/", async (req, res) => {
  try {
    const filter = {};

    const search = String(req.query.search || "").trim();

    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");

      filter.$or = [
        { receipt: regex },
        { student: regex },
        { admissionNo: regex },
        { className: regex },
      ];
    }

    addSessionFilter(filter, req.query);

    const fees = await Fee.find(filter)
      .sort({ createdAt: -1 })
      .lean();

    return res.json({
      success: true,
      count: fees.length,
      fees: fees.map((fee) => ({
        ...fee,
        class: fee.className,
      })),
    });
  } catch (error) {
    console.error("Get fees error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch fee records.",
    });
  }
});

// --------------------------------------------------
// GET /api/fees/summary
// --------------------------------------------------

router.get("/summary", async (req, res) => {
  try {
    const { start, end } = getLocalDayRange();

    const feeFilter = {};
    const transactionFilter = {};

    addSessionFilter(feeFilter, req.query);
    addSessionFilter(transactionFilter, req.query);

    const [totals, today] = await Promise.all([
      Fee.aggregate([
        { $match: feeFilter },
        {
          $group: {
            _id: null,
            totalAmount: { $sum: "$amount" },
            totalPaid: { $sum: "$paid" },
            totalDue: { $sum: "$due" },
          },
        },
      ]),

      FeeTransaction.aggregate([
        {
          $match: {
            ...transactionFilter,
            paymentDate: {
              $gte: start,
              $lt: end,
            },
          },
        },
        {
          $group: {
            _id: null,
            total: { $sum: "$amount" },
          },
        },
      ]),
    ]);

    const result = totals[0] || {
      totalAmount: 0,
      totalPaid: 0,
      totalDue: 0,
    };

    return res.json({
      success: true,
      summary: {
        totalAmount: result.totalAmount,
        collected: result.totalPaid,
        pending: result.totalDue,
        todayCollection: today[0]?.total || 0,
      },
    });
  } catch (error) {
    console.error("Fee summary error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to calculate fee summary.",
    });
  }
});

// --------------------------------------------------
// GET /api/fees/history
// --------------------------------------------------

router.get("/history", async (req, res) => {
  try {
    const filter = buildFeeFilter(req.query);
    const { page, limit } = getPagination(req.query);

    const [fees, count] = await Promise.all([
      Fee.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      Fee.countDocuments(filter),
    ]);

    return res.json({
      success: true,
      count,
      fees: fees.map((fee) => ({
        ...fee,
        class: fee.className,
      })),
      pagination: paginationData(page, limit, count),
    });
  } catch (error) {
    console.error("Fee history error:", error);

    return res.status(400).json({
      success: false,
      message: error.message || "Unable to fetch fee history.",
    });
  }
});

// --------------------------------------------------
// GET /api/fees/transactions
// --------------------------------------------------

router.get("/transactions", async (req, res) => {
  try {
    const filter = buildTransactionFilter(req.query);
    const { page, limit } = getPagination(req.query);

    const [transactions, count] = await Promise.all([
      FeeTransaction.find(filter)
        .sort({
          paymentDate: -1,
          createdAt: -1,
        })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      FeeTransaction.countDocuments(filter),
    ]);

    return res.json({
      success: true,
      count,
      transactions,
      pagination: paginationData(page, limit, count),
    });
  } catch (error) {
    console.error("Fee transactions error:", error);

    return res.status(400).json({
      success: false,
      message: error.message || "Unable to fetch payment history.",
    });
  }
});

// --------------------------------------------------
// GET /api/fees/reports
// --------------------------------------------------

router.get("/reports", async (req, res) => {
  try {
    const feeFilter = buildFeeFilter(req.query);
    const transactionFilter = buildTransactionFilter(req.query);

    const [
      feeTotals,
      statusCounts,
      classWise,
      paymentMethods,
      transactionCount,
    ] = await Promise.all([
      Fee.aggregate([
        { $match: feeFilter },
        {
          $group: {
            _id: null,
            totalFee: { $sum: "$amount" },
            collected: { $sum: "$paid" },
            due: { $sum: "$due" },
            students: { $sum: 1 },
          },
        },
      ]),

      Fee.aggregate([
        { $match: feeFilter },
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
          },
        },
      ]),

      Fee.aggregate([
        { $match: feeFilter },
        {
          $group: {
            _id: "$className",
            totalFee: { $sum: "$amount" },
            collected: { $sum: "$paid" },
            due: { $sum: "$due" },
            students: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),

      FeeTransaction.aggregate([
        { $match: transactionFilter },
        {
          $group: {
            _id: "$paymentMethod",
            total: { $sum: "$amount" },
            transactions: { $sum: 1 },
          },
        },
        { $sort: { total: -1 } },
      ]),

      FeeTransaction.countDocuments(transactionFilter),
    ]);

    const summary = feeTotals[0] || {
      totalFee: 0,
      collected: 0,
      due: 0,
      students: 0,
    };

    return res.json({
      success: true,

      summary: {
        ...summary,
        transactions: transactionCount,

        collectionRate: summary.totalFee
          ? Number(
              (
                (summary.collected / summary.totalFee) *
                100
              ).toFixed(2)
            )
          : 0,

        statusCounts: Object.fromEntries(
          statusCounts.map((item) => [
            item._id,
            item.count,
          ])
        ),
      },

      classWise: classWise.map((item) => ({
        className: item._id || "Unassigned",
        totalFee: item.totalFee,
        collected: item.collected,
        due: item.due,
        students: item.students,
      })),

      paymentMethods: paymentMethods.map((item) => ({
        method: item._id,
        total: item.total,
        transactions: item.transactions,
      })),
    });
  } catch (error) {
    console.error("Fee reports error:", error);

    return res.status(400).json({
      success: false,
      message: error.message || "Unable to generate fee reports.",
    });
  }
});

// --------------------------------------------------
// GET /api/fees/reports/export
// --------------------------------------------------

router.get("/reports/export", async (req, res) => {
  try {
    const filter = buildTransactionFilter(req.query);

    const transactions = await FeeTransaction.find(filter)
      .sort({ paymentDate: -1 })
      .lean();

    const columns = [
      "Receipt",
      "Admission No",
      "Student",
      "Class",
      "Section",
      "Roll No",
      "Session",
      "Amount",
      "Payment Method",
      "Payment Date",
      "Collected By",
      "Remarks",
    ];

    const rows = transactions.map((item) => [
      item.receipt,
      item.admissionNo,
      item.student,
      item.className,
      item.section,
      item.rollNo,
      item.session,
      item.amount,
      item.paymentMethod,
      item.paymentDate
        ? new Date(item.paymentDate).toISOString()
        : "",
      item.collectedBy,
      item.remarks,
    ]);

    const csv = [
      columns.map(csvCell).join(","),
      ...rows.map((row) =>
        row.map(csvCell).join(",")
      ),
    ].join("\r\n");

    res.setHeader(
      "Content-Type",
      "text/csv; charset=utf-8"
    );

    res.setHeader(
      "Content-Disposition",
      'attachment; filename="fee-transactions.csv"'
    );

    return res.send("\uFEFF" + csv);
  } catch (error) {
    console.error("Fee export error:", error);

    return res.status(400).json({
      success: false,
      message: error.message || "Unable to export fee report.",
    });
  }
});

// --------------------------------------------------
// GET /api/fees/:id/transactions
// --------------------------------------------------

router.get("/:id/transactions", async (req, res) => {
  try {
    const { id } = req.params;

    const fee = mongoose.isValidObjectId(id)
      ? await Fee.findById(id).lean()
      : await Fee.findOne({ receipt: id }).lean();

    if (!fee) {
      return res.status(404).json({
        success: false,
        message: "Fee record not found.",
      });
    }

    const transactions = await FeeTransaction.find({
      feeId: fee._id,
    })
      .sort({
        paymentDate: -1,
        createdAt: -1,
      })
      .lean();

    return res.json({
      success: true,
      receipt: fee.receipt,
      feeId: fee._id,
      session: fee.session || "",
      transactions,
    });
  } catch (error) {
    console.error("Fee transaction detail error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch payment transactions.",
    });
  }
});

// --------------------------------------------------
// GET /api/fees/:id
// --------------------------------------------------

router.get("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    const fee = mongoose.isValidObjectId(id)
      ? await Fee.findById(id).lean()
      : await Fee.findOne({ receipt: id }).lean();

    if (!fee) {
      return res.status(404).json({
        success: false,
        message: "Fee record not found.",
      });
    }

    return res.json({
      success: true,
      fee: {
        ...fee,
        class: fee.className,
      },
    });
  } catch (error) {
    console.error("Get fee detail error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch fee details.",
    });
  }
});

// --------------------------------------------------
// POST /api/fees
// Create one fee record for student + class + session
// --------------------------------------------------

router.post("/", async (req, res) => {
  let createdFeeId = null;

  try {
    const {
      studentId,
      admissionNo,
      student,
      className,
      class: classValue,
      section = "",
      rollNo = null,
      session,
      amount,
      paid = 0,
      paymentMethod = "Cash",
      paymentDate,
      remarks = "",
      collectedBy = "",
    } = req.body;

    const total = Number(amount);
    const paidAmount = Number(paid);

    const finalClass = String(
      className || classValue || ""
    ).trim();

    const finalAdmissionNo = String(
      admissionNo || ""
    ).trim();

    const finalStudent = String(student || "").trim();
    const finalSection = String(section || "").trim();
    const finalSession = String(session || "").trim();

    const finalRollNo =
      rollNo === "" ||
      rollNo === null ||
      rollNo === undefined
        ? null
        : Number(rollNo);

    if (
      !finalAdmissionNo ||
      !finalStudent ||
      !finalClass ||
      !finalSession ||
      !Number.isFinite(total) ||
      total <= 0 ||
      !Number.isFinite(paidAmount) ||
      paidAmount < 0 ||
      paidAmount > total ||
      (
        finalRollNo !== null &&
        (
          !Number.isInteger(finalRollNo) ||
          finalRollNo < 0
        )
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Provide student name, admission number, class, session, valid total fee, roll number and payment between zero and total fee.",
      });
    }

    if (
      studentId &&
      !mongoose.isValidObjectId(studentId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid student ID.",
      });
    }

    if (!ALLOWED_METHODS.includes(paymentMethod)) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment method.",
      });
    }

    let finalPaymentDate = null;

    if (paidAmount > 0) {
      finalPaymentDate = parsePaymentDate(paymentDate);

      if (!finalPaymentDate) {
        return res.status(400).json({
          success: false,
          message: "Invalid payment date. Use YYYY-MM-DD.",
        });
      }
    }

    // Prevent duplicate fee records for the same
    // student, class and academic session.
    const existingFee = await Fee.findOne({
      admissionNo: finalAdmissionNo,
      className: finalClass,
      session: finalSession,
    }).lean();

    if (existingFee) {
      return res.status(409).json({
        success: false,
        message:
          "Fee record already exists for this student, class and session. Please collect payment as an installment.",
        fee: {
          ...existingFee,
          class: existingFee.className,
        },
      });
    }

    let fee;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        fee = await Fee.create({
          receipt: makeReceiptNumber(),

          studentId: studentId || null,
          admissionNo: finalAdmissionNo,
          student: finalStudent,
          className: finalClass,
          section: finalSection,
          rollNo: finalRollNo,
          session: finalSession,

          amount: total,
          paid: paidAmount,
          due: Number((total - paidAmount).toFixed(2)),

          paymentDate: finalPaymentDate,
          status: getPaymentStatus(total, paidAmount),

          paymentMethod,
          remarks: String(remarks || "").trim(),
          collectedBy: String(collectedBy || "").trim(),
        });

        createdFeeId = fee._id;
        break;
      } catch (error) {
        // Retry only for duplicate receipt number.
        if (
          error.code === 11000 &&
          error.keyPattern?.receipt &&
          attempt < 2
        ) {
          continue;
        }

        throw error;
      }
    }

    if (!fee) {
      throw new Error(
        "Unable to generate a unique receipt number."
      );
    }

    // Create first payment transaction if initial payment > 0.
    if (paidAmount > 0) {
      try {
        await FeeTransaction.create({
          feeId: fee._id,
          receipt: fee.receipt,

          studentId: fee.studentId,
          admissionNo: fee.admissionNo,
          student: fee.student,
          className: fee.className,
          section: fee.section,
          rollNo: fee.rollNo,
          session: fee.session,

          amount: paidAmount,
          paymentMethod,
          paymentDate: finalPaymentDate,
          collectedBy: fee.collectedBy,
          remarks: fee.remarks,
        });
      } catch (transactionError) {
        await Fee.deleteOne({ _id: fee._id });
        createdFeeId = null;
        throw transactionError;
      }
    }

    return res.status(201).json({
      success: true,
      message: "Fee record created successfully.",
      fee: {
        ...fee.toObject(),
        class: fee.className,
      },
    });
  } catch (error) {
    console.error("Create fee error:", error);

    if (createdFeeId) {
      try {
        await Fee.deleteOne({ _id: createdFeeId });
      } catch (cleanupError) {
        console.error("Fee cleanup error:", cleanupError);
      }
    }

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message:
          "A fee record already exists for this student, class and session, or receipt number conflict occurred.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to create fee record.",
    });
  }
});

// --------------------------------------------------
// PATCH /api/fees/:id/pay
// Add installment to existing fee record
// --------------------------------------------------

router.patch("/:id/pay", async (req, res) => {
  try {
    const { id } = req.params;

    const payment = Number(req.body.payment);
    const paymentMethod = req.body.paymentMethod || "Cash";

    const collectedBy = String(
      req.body.collectedBy || ""
    ).trim();

    const remarks = String(
      req.body.remarks || ""
    ).trim();

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid fee record ID.",
      });
    }

    if (!Number.isFinite(payment) || payment <= 0) {
      return res.status(400).json({
        success: false,
        message: "Payment must be greater than zero.",
      });
    }

    if (!ALLOWED_METHODS.includes(paymentMethod)) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment method.",
      });
    }

    const paymentDate = parsePaymentDate(
      req.body.paymentDate
    );

    if (!paymentDate) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment date. Use YYYY-MM-DD.",
      });
    }

    const originalFee = await Fee.findById(id).lean();

    if (!originalFee) {
      return res.status(404).json({
        success: false,
        message: "Fee record not found.",
      });
    }

    // Atomic balance update.
    // The due condition prevents overpayment.
    const fee = await Fee.findOneAndUpdate(
      {
        _id: id,
        due: { $gte: payment },
      },
      [
        {
          $set: {
            paid: {
              $add: [
                { $ifNull: ["$paid", 0] },
                payment,
              ],
            },

            due: {
              $subtract: ["$due", payment],
            },

            paymentDate: paymentDate,
            paymentMethod: paymentMethod,

            status: {
              $cond: [
                {
                  $gte: [
                    {
                      $add: [
                        { $ifNull: ["$paid", 0] },
                        payment,
                      ],
                    },
                    "$amount",
                  ],
                },
                "Paid",
                "Partial",
              ],
            },
          },
        },
      ],
      {
        returnDocument: "after",
      }
    );

    if (!fee) {
      const existing = await Fee.findById(id).lean();

      if (!existing) {
        return res.status(404).json({
          success: false,
          message: "Fee record not found.",
        });
      }

      return res.status(400).json({
        success: false,
        message: `Payment cannot exceed the remaining due of ${existing.due}.`,
        due: existing.due,
      });
    }

    // Save a separate transaction/receipt for this installment.
    try {
      const transaction = await FeeTransaction.create({
        feeId: fee._id,
        receipt: makeReceiptNumber(),

        studentId: fee.studentId,
        admissionNo: fee.admissionNo,
        student: fee.student,
        className: fee.className,
        section: fee.section || "",
        rollNo: fee.rollNo ?? null,
        session: fee.session || "",

        amount: payment,
        paymentMethod,
        paymentDate,

        collectedBy:
          collectedBy || fee.collectedBy || "",

        remarks,
      });

      return res.json({
        success: true,
        message: "Payment recorded successfully.",
        fee: {
          ...fee.toObject(),
          class: fee.className,
        },
        transaction,
      });
    } catch (transactionError) {
      console.error(
        "Payment transaction save error:",
        transactionError
      );

      // Roll back only if no later payment has changed
      // this fee record after this request.
      try {
        const rollback = await Fee.updateOne(
          {
            _id: fee._id,
            paid: fee.paid,
            due: fee.due,
            paymentDate,
            paymentMethod,
          },
          {
            $inc: {
              paid: -payment,
              due: payment,
            },

            $set: {
              status: originalFee.status,
              paymentDate:
                originalFee.paymentDate ?? null,
              paymentMethod:
                originalFee.paymentMethod || "Cash",
            },
          }
        );

        if (rollback.modifiedCount !== 1) {
          console.error(
            "Fee rollback skipped because the record changed:",
            fee._id
          );
        }
      } catch (rollbackError) {
        console.error(
          "Fee rollback error:",
          rollbackError
        );
      }

      return res.status(500).json({
        success: false,
        message:
          "Payment transaction could not be saved. Please verify the fee record before retrying.",
      });
    }
  } catch (error) {
    console.error("Collect payment error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to record payment.",
    });
  }
});

export default router;
