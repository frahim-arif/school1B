
import mongoose from "mongoose";

import Student from "../models/Student.js";
import TransportRoute from "../models/TransportRoute.js";
import TransportVehicle from "../models/TransportVehicle.js";
import TransportStaff from "../models/TransportStaff.js";
import TransportAssignment from "../models/TransportAssignment.js";
import TransportAttendance from "../models/TransportAttendance.js";
import TransportFee from "../models/TransportFee.js";
import TransportMaintenance from "../models/TransportMaintenance.js";
import TransportSetting from "../models/TransportSetting.js";

// --------------------------------------------------
// Common helpers
// --------------------------------------------------

const sendError = (res, error, message = "Something went wrong") => {
  console.error("Transportation API:", error);

  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "Duplicate record already exists",
      fields: error.keyValue || {},
    });
  }

  if (error.name === "ValidationError") {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }

  if (error.name === "CastError") {
    return res.status(400).json({
      success: false,
      message: "Invalid ID or data format",
    });
  }

  return res.status(500).json({
    success: false,
    message,
  });
};

const validId = (id) => mongoose.Types.ObjectId.isValid(id);

const getDateKey = (value) => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return null;

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const calculateFeeStatus = (feeAmount, paidAmount) => {
  if (paidAmount <= 0) return "Pending";
  if (paidAmount >= feeAmount) return "Paid";
  return "Partial";
};

const getPagination = (req) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
};

const listRecords = async (Model, req, res, populate = []) => {
  try {
    const { page, limit, skip } = getPagination(req);
    const filter = {};

    if (req.query.status) filter.status = req.query.status;

    const search = String(req.query.search || "").trim();

    let query = Model.find(filter);

    if (search) {
      const searchableFields = {
        TransportRoute: ["routeName", "routeCode", "startPoint", "destination"],
        TransportVehicle: ["vehicleNumber", "vehicleType", "vehicleModel"],
        TransportStaff: ["name", "phone", "licenseNumber"],
        TransportAssignment: ["studentName", "admissionNo", "studentClass", "routeName", "vehicleNumber"],
        TransportMaintenance: ["vehicleNumber", "recordType", "serviceType", "serviceProvider"],
      }[Model.modelName] || [];

      if (searchableFields.length) {
        filter.$or = searchableFields.map((field) => ({
          [field]: { $regex: search, $options: "i" },
        }));
        query = Model.find(filter);
      }
    }

    for (const field of populate) {
      query = query.populate(field);
    }

    const [records, total] = await Promise.all([
      query.sort({ createdAt: -1 }).skip(skip).limit(limit),
      Model.countDocuments(filter),
    ]);

    return res.json({
      success: true,
      data: records,
      pagination: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    return sendError(res, error);
  }
};

const createRecord = async (Model, req, res) => {
  try {
    const record = await Model.create(req.body);

    return res.status(201).json({
      success: true,
      message: "Record created successfully",
      data: record,
    });
  } catch (error) {
    return sendError(res, error, "Unable to create record");
  }
};

const updateRecord = async (Model, req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid record ID",
      });
    }

    const record = await Model.findByIdAndUpdate(
      req.params.id,
      req.body,
      {
        returnDocument: "after",
        runValidators: true,
      }
    );

    if (!record) {
      return res.status(404).json({
        success: false,
        message: "Record not found",
      });
    }

    return res.json({
      success: true,
      message: "Record updated successfully",
      data: record,
    });
  } catch (error) {
    return sendError(res, error, "Unable to update record");
  }
};

const deleteRecord = async (Model, req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid record ID",
      });
    }

    const record = await Model.findByIdAndDelete(req.params.id);

    if (!record) {
      return res.status(404).json({
        success: false,
        message: "Record not found",
      });
    }

    return res.json({
      success: true,
      message: "Record deleted successfully",
    });
  } catch (error) {
    return sendError(res, error, "Unable to delete record");
  }
};

// --------------------------------------------------
// Routes
// --------------------------------------------------

export const getRoutes = (req, res) =>
  listRecords(TransportRoute, req, res);

export const createRoute = (req, res) =>
  createRecord(TransportRoute, req, res);

export const updateRoute = (req, res) =>
  updateRecord(TransportRoute, req, res);

export const deleteRoute = async (req, res) => {
  try {
    const used = await TransportAssignment.exists({
      route: req.params.id,
      status: "Active",
    });

    if (used) {
      return res.status(409).json({
        success: false,
        message: "This route has active student assignments. Deactivate it instead.",
      });
    }

    return deleteRecord(TransportRoute, req, res);
  } catch (error) {
    return sendError(res, error);
  }
};

// --------------------------------------------------
// Vehicles
// --------------------------------------------------

export const getVehicles = (req, res) =>
  listRecords(TransportVehicle, req, res, ["assignedRoute"]);

export const createVehicle = async (req, res) => {
  try {
    const data = { ...req.body };

    if (data.vehicleNumber) {
      data.vehicleNumber = String(data.vehicleNumber).trim().toUpperCase();
    }

    if (data.assignedRoute && !validId(data.assignedRoute)) {
      return res.status(400).json({
        success: false,
        message: "Invalid route ID",
      });
    }

    if (data.assignedRoute) {
      const route = await TransportRoute.findById(data.assignedRoute);

      if (!route || route.status !== "Active") {
        return res.status(400).json({
          success: false,
          message: "Selected route is unavailable",
        });
      }
    }

    return createRecord(TransportVehicle, { ...req, body: data }, res);
  } catch (error) {
    return sendError(res, error);
  }
};

export const updateVehicle = async (req, res) => {
  try {
    const data = { ...req.body };

    if (data.vehicleNumber) {
      data.vehicleNumber = String(data.vehicleNumber).trim().toUpperCase();
    }

    if (data.assignedRoute) {
      if (!validId(data.assignedRoute)) {
        return res.status(400).json({
          success: false,
          message: "Invalid route ID",
        });
      }

      const route = await TransportRoute.findById(data.assignedRoute);

      if (!route || route.status !== "Active") {
        return res.status(400).json({
          success: false,
          message: "Selected route is unavailable",
        });
      }
    }

    return updateRecord(TransportVehicle, { ...req, body: data }, res);
  } catch (error) {
    return sendError(res, error);
  }
};

export const deleteVehicle = async (req, res) => {
  try {
    const used = await TransportAssignment.exists({
      vehicle: req.params.id,
      status: "Active",
    });

    if (used) {
      return res.status(409).json({
        success: false,
        message: "This vehicle has active student assignments. Deactivate it instead.",
      });
    }

    return deleteRecord(TransportVehicle, req, res);
  } catch (error) {
    return sendError(res, error);
  }
};

// --------------------------------------------------
// Drivers and Attendants
// --------------------------------------------------

export const getStaff = (req, res) =>
  listRecords(TransportStaff, req, res, ["assignedVehicle"]);

export const createStaff = (req, res) =>
  createRecord(TransportStaff, req, res);

export const updateStaff = (req, res) =>
  updateRecord(TransportStaff, req, res);

export const deleteStaff = (req, res) =>
  deleteRecord(TransportStaff, req, res);

// --------------------------------------------------
// Student search for transport assignment
// --------------------------------------------------

export const searchTransportStudents = async (req, res) => {
  try {
    const search = String(req.query.search || "").trim();

    if (search.length < 2) {
      return res.json({
        success: true,
        data: [],
      });
    }

    const students = await Student.find({
      status: "Active",
      $or: [
        { admissionNo: { $regex: search, $options: "i" } },
        { firstName: { $regex: search, $options: "i" } },
        { lastName: { $regex: search, $options: "i" } },
        { phone: { $regex: search, $options: "i" } },
      ],
    })
      .select("admissionNo firstName lastName className section session phone")
      .limit(20)
      .sort({ firstName: 1 });

    return res.json({
      success: true,
      data: students,
    });
  } catch (error) {
    return sendError(res, error);
  }
};

// --------------------------------------------------
// Student Assignments
// --------------------------------------------------

export const getAssignments = async (req, res) => {
  return listRecords(
    TransportAssignment,
    req,
    res,
    ["student", "route", "vehicle"]
  );
};

export const createAssignment = async (req, res) => {
  try {
    const {
      admissionNo,
      route,
      vehicle,
      pickupPoint,
      dropPoint,
      monthlyFee,
      startDate,
    } = req.body;

    if (!admissionNo || !route || !vehicle || !pickupPoint || !dropPoint || !startDate) {
      return res.status(400).json({
        success: false,
        message: "Admission number, route, vehicle, pickup, drop and start date are required",
      });
    }

    if (!validId(route) || !validId(vehicle)) {
      return res.status(400).json({
        success: false,
        message: "Invalid route or vehicle ID",
      });
    }

    const student = await Student.findOne({
      admissionNo: String(admissionNo).trim(),
      status: "Active",
    });

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Active student not found",
      });
    }

    const [routeDoc, vehicleDoc, existing] = await Promise.all([
      TransportRoute.findById(route),
      TransportVehicle.findById(vehicle),
      TransportAssignment.findOne({
        student: student._id,
        session: student.session,
        status: "Active",
      }),
    ]);

    if (!routeDoc || routeDoc.status !== "Active") {
      return res.status(400).json({
        success: false,
        message: "Selected route is not active",
      });
    }

    if (!vehicleDoc || vehicleDoc.status !== "Active") {
      return res.status(400).json({
        success: false,
        message: "Selected vehicle is not active",
      });
    }

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "This student already has an active transport assignment",
      });
    }

    const assignedCount = await TransportAssignment.countDocuments({
      vehicle,
      status: "Active",
    });

    if (assignedCount >= vehicleDoc.seatingCapacity) {
      return res.status(409).json({
        success: false,
        message: "Vehicle seating capacity is full",
      });
    }

    const fee = Number(monthlyFee ?? routeDoc.monthlyFee);

    if (!Number.isFinite(fee) || fee < 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid monthly fee",
      });
    }

    const assignment = await TransportAssignment.create({
      student: student._id,
      admissionNo: student.admissionNo,
      studentName: `${student.firstName} ${student.lastName || ""}`.trim(),
      studentClass: student.className,
      section: student.section,
      session: student.session,
      route: routeDoc._id,
      routeName: routeDoc.routeName,
      vehicle: vehicleDoc._id,
      vehicleNumber: vehicleDoc.vehicleNumber,
      pickupPoint: String(pickupPoint).trim(),
      dropPoint: String(dropPoint).trim(),
      monthlyFee: fee,
      startDate,
      status: "Active",
    });

    return res.status(201).json({
      success: true,
      message: "Student assigned successfully",
      data: assignment,
    });
  } catch (error) {
    return sendError(res, error, "Unable to assign student");
  }
};

export const updateAssignment = async (req, res) => {
  try {
    const assignment = await TransportAssignment.findById(req.params.id);

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: "Assignment not found",
      });
    }

    const data = { ...req.body };

    if (data.monthlyFee !== undefined) {
      data.monthlyFee = Number(data.monthlyFee);

      if (!Number.isFinite(data.monthlyFee) || data.monthlyFee < 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid monthly fee",
        });
      }
    }

    if (data.route) {
      if (!validId(data.route)) {
        return res.status(400).json({
          success: false,
          message: "Invalid route ID",
        });
      }

      const routeDoc = await TransportRoute.findById(data.route);

      if (!routeDoc || routeDoc.status !== "Active") {
        return res.status(400).json({
          success: false,
          message: "Selected route is unavailable",
        });
      }

      data.routeName = routeDoc.routeName;
    }

    if (data.vehicle) {
      if (!validId(data.vehicle)) {
        return res.status(400).json({
          success: false,
          message: "Invalid vehicle ID",
        });
      }

      const vehicleDoc = await TransportVehicle.findById(data.vehicle);

      if (!vehicleDoc || vehicleDoc.status !== "Active") {
        return res.status(400).json({
          success: false,
          message: "Selected vehicle is unavailable",
        });
      }

      const assignedCount = await TransportAssignment.countDocuments({
        vehicle: data.vehicle,
        status: "Active",
        _id: { $ne: assignment._id },
      });

      if (assignedCount >= vehicleDoc.seatingCapacity) {
        return res.status(409).json({
          success: false,
          message: "Vehicle seating capacity is full",
        });
      }

      data.vehicleNumber = vehicleDoc.vehicleNumber;
    }

    Object.assign(assignment, data);

    await assignment.save();

    return res.json({
      success: true,
      message: "Assignment updated successfully",
      data: assignment,
    });
  } catch (error) {
    return sendError(res, error, "Unable to update assignment");
  }
};

export const deleteAssignment = async (req, res) => {
  try {
    const assignment = await TransportAssignment.findByIdAndDelete(req.params.id);

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: "Assignment not found",
      });
    }

    return res.json({
      success: true,
      message: "Assignment deleted successfully",
    });
  } catch (error) {
    return sendError(res, error);
  }
};

// --------------------------------------------------
// Transport Attendance
// --------------------------------------------------

export const getAttendance = async (req, res) => {
  try {
    const filter = {};

    if (req.query.date) {
      const dateKey = getDateKey(req.query.date);

      if (!dateKey) {
        return res.status(400).json({
          success: false,
          message: "Invalid attendance date",
        });
      }

      filter.dateKey = dateKey;
    }

    if (req.query.route && validId(req.query.route)) {
      filter.route = req.query.route;
    }

    const records = await TransportAttendance.find(filter)
      .populate("student", "admissionNo firstName lastName className section")
      .populate("assignment")
      .sort({ createdAt: -1 });

    return res.json({
      success: true,
      data: records,
    });
  } catch (error) {
    return sendError(res, error);
  }
};

export const saveAttendance = async (req, res) => {
  try {
    const { date, records } = req.body;

    const dateKey = getDateKey(date);

    if (!dateKey || !Array.isArray(records) || records.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Valid date and attendance records are required",
      });
    }

    if (records.length > 500) {
      return res.status(400).json({
        success: false,
        message: "Maximum 500 attendance records allowed per request",
      });
    }

    const results = [];

    for (const item of records) {
      if (!validId(item.assignmentId)) continue;

      if (!["Present", "Absent"].includes(item.status)) continue;

      const assignment = await TransportAssignment.findOne({
        _id: item.assignmentId,
        status: "Active",
      });

      if (!assignment) continue;

      const saved = await TransportAttendance.findOneAndUpdate(
        {
          assignment: assignment._id,
          dateKey,
        },
        {
          $set: {
            assignment: assignment._id,
            student: assignment.student,
            admissionNo: assignment.admissionNo,
            studentName: assignment.studentName,
            route: assignment.route,
            date: new Date(`${dateKey}T00:00:00`),
            dateKey,
            status: item.status,
            remarks: item.remarks || "",
            markedBy: req.user._id,
          },
        },
        {
          returnDocument: "after",
          upsert: true,
          runValidators: true,
          setDefaultsOnInsert: true,
        }
      );

      results.push(saved);
    }

    return res.json({
      success: true,
      message: "Attendance saved successfully",
      data: results,
    });
  } catch (error) {
    return sendError(res, error, "Unable to save attendance");
  }
};

// --------------------------------------------------
// Transport Fees
// --------------------------------------------------

export const getFees = async (req, res) => {
  try {
    const filter = {};

    if (req.query.month) filter.month = req.query.month;
    if (req.query.status) filter.status = req.query.status;

    const search = String(req.query.search || "").trim();

    if (search) {
      filter.$or = [
        { studentName: { $regex: search, $options: "i" } },
        { admissionNo: { $regex: search, $options: "i" } },
        { receiptNo: { $regex: search, $options: "i" } },
        { routeName: { $regex: search, $options: "i" } },
      ];
    }

    const records = await TransportFee.find(filter)
      .populate("student", "admissionNo firstName lastName className section")
      .populate("assignment")
      .sort({ createdAt: -1 });

    const summary = records.reduce(
      (acc, fee) => {
        acc.totalFee += fee.feeAmount;
        acc.collected += fee.paidAmount;
        acc.pending += Math.max(0, fee.feeAmount - fee.paidAmount);

        if (fee.status === "Paid") acc.paidCount += 1;
        if (fee.status === "Partial") acc.partialCount += 1;
        if (fee.status === "Pending") acc.pendingCount += 1;

        return acc;
      },
      {
        totalFee: 0,
        collected: 0,
        pending: 0,
        paidCount: 0,
        partialCount: 0,
        pendingCount: 0,
      }
    );

    return res.json({
      success: true,
      data: records,
      summary,
    });
  } catch (error) {
    return sendError(res, error);
  }
};

export const createFee = async (req, res) => {
  try {
    const { assignmentId, month, feeAmount, paidAmount = 0 } = req.body;

    if (!validId(assignmentId)) {
      return res.status(400).json({
        success: false,
        message: "Valid assignment ID is required",
      });
    }

    const assignment = await TransportAssignment.findById(assignmentId);

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: "Transport assignment not found",
      });
    }

    const amount = Number(feeAmount ?? assignment.monthlyFee);
    const paid = Number(paidAmount);

    if (
      !Number.isFinite(amount) ||
      !Number.isFinite(paid) ||
      amount < 0 ||
      paid < 0 ||
      paid > amount
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid fee or payment amount",
      });
    }

    const fee = await TransportFee.create({
      assignment: assignment._id,
      student: assignment.student,
      admissionNo: assignment.admissionNo,
      studentName: assignment.studentName,
      studentClass: assignment.studentClass,
      route: assignment.route,
      routeName: assignment.routeName,
      vehicleNumber: assignment.vehicleNumber,
      month,
      feeAmount: amount,
      paidAmount: paid,
      paymentDate: paid > 0 ? (req.body.paymentDate || new Date()) : null,
      paymentMode: req.body.paymentMode || "Cash",
      receiptNo: req.body.receiptNo || "",
      remarks: req.body.remarks || "",
      status: calculateFeeStatus(amount, paid),
    });

    return res.status(201).json({
      success: true,
      message: "Transport fee created successfully",
      data: fee,
    });
  } catch (error) {
    return sendError(res, error, "Unable to create transport fee");
  }
};

export const updateFee = async (req, res) => {
  try {
    const fee = await TransportFee.findById(req.params.id);

    if (!fee) {
      return res.status(404).json({
        success: false,
        message: "Fee record not found",
      });
    }

    const amount = Number(req.body.feeAmount ?? fee.feeAmount);
    const paid = Number(req.body.paidAmount ?? fee.paidAmount);

    if (
      !Number.isFinite(amount) ||
      !Number.isFinite(paid) ||
      amount < 0 ||
      paid < 0 ||
      paid > amount
    ) {
      return res.status(400).json({
        success: false,
        message: "Payment cannot exceed the fee amount",
      });
    }

    const allowedFields = [
      "feeAmount",
      "paidAmount",
      "paymentDate",
      "paymentMode",
      "receiptNo",
      "remarks",
      "month",
    ];

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        fee[field] = req.body[field];
      }
    }

    fee.feeAmount = amount;
    fee.paidAmount = paid;
    fee.status = calculateFeeStatus(amount, paid);

    if (paid > 0 && !fee.paymentDate) {
      fee.paymentDate = new Date();
    }

    await fee.save();

    return res.json({
      success: true,
      message: "Fee record updated successfully",
      data: fee,
    });
  } catch (error) {
    return sendError(res, error, "Unable to update fee");
  }
};

export const deleteFee = (req, res) =>
  deleteRecord(TransportFee, req, res);

// --------------------------------------------------
// Fuel and Maintenance
// --------------------------------------------------

export const getMaintenance = (req, res) =>
  listRecords(TransportMaintenance, req, res, ["vehicle"]);

export const createMaintenance = async (req, res) => {
  try {
    const data = { ...req.body };

    if (!validId(data.vehicle)) {
      return res.status(400).json({
        success: false,
        message: "Valid vehicle ID is required",
      });
    }

    const vehicle = await TransportVehicle.findById(data.vehicle);

    if (!vehicle) {
      return res.status(404).json({
        success: false,
        message: "Vehicle not found",
      });
    }

    data.vehicleNumber = vehicle.vehicleNumber;

    return createRecord(TransportMaintenance, { ...req, body: data }, res);
  } catch (error) {
    return sendError(res, error);
  }
};

export const updateMaintenance = async (req, res) =>
  updateRecord(TransportMaintenance, req, res);

export const deleteMaintenance = (req, res) =>
  deleteRecord(TransportMaintenance, req, res);

// --------------------------------------------------
// Transport Settings
// --------------------------------------------------

export const getSettings = async (req, res) => {
  try {
    let settings = await TransportSetting.findOne({ key: "transport" });

    if (!settings) {
      settings = await TransportSetting.create({
        key: "transport",
      });
    }

    return res.json({
      success: true,
      data: settings,
    });
  } catch (error) {
    return sendError(res, error);
  }
};

export const updateSettings = async (req, res) => {
  try {
    const allowedFields = [
      "schoolName",
      "session",
      "transportPhone",
      "emergencyPhone",
      "email",
      "currency",
      "pickupTime",
      "dropTime",
      "dueDay",
      "lateFee",
      "gracePeriod",
      "attendanceEnabled",
      "notificationsEnabled",
      "transportActive",
      "termsAndConditions",
    ];

    const data = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        data[field] = req.body[field];
      }
    }

    const settings = await TransportSetting.findOneAndUpdate(
      { key: "transport" },
      { $set: data, $setOnInsert: { key: "transport" } },
      {
        returnDocument: "after",
        upsert: true,
        runValidators: true,
      }
    );

    return res.json({
      success: true,
      message: "Transport settings saved successfully",
      data: settings,
    });
  } catch (error) {
    return sendError(res, error);
  }
};

// --------------------------------------------------
// Dashboard
// --------------------------------------------------

export const getDashboard = async (req, res) => {
  try {
    const [
      vehicles,
      routes,
      students,
      staff,
      feeSummary,
      pendingFees,
      recentAttendance,
      maintenanceExpenses,
    ] = await Promise.all([
      TransportVehicle.countDocuments({ status: "Active" }),
      TransportRoute.countDocuments({ status: "Active" }),
      TransportAssignment.countDocuments({ status: "Active" }),
      TransportStaff.countDocuments({ status: "Active" }),

      TransportFee.aggregate([
        {
          $group: {
            _id: null,
            totalFee: { $sum: "$feeAmount" },
            collected: { $sum: "$paidAmount" },
          },
        },
      ]),

      TransportFee.aggregate([
        {
          $project: {
            pending: { $subtract: ["$feeAmount", "$paidAmount"] },
          },
        },
        {
          $group: {
            _id: null,
            total: { $sum: "$pending" },
          },
        },
      ]),

      TransportAttendance.countDocuments({
        dateKey: getDateKey(new Date()),
        status: "Present",
      }),

      TransportMaintenance.aggregate([
        {
          $group: {
            _id: null,
            total: { $sum: "$amount" },
          },
        },
      ]),
    ]);

    const fees = feeSummary[0] || {
      totalFee: 0,
      collected: 0,
    };

    return res.json({
      success: true,
      data: {
        vehicles,
        routes,
        students,
        staff,
        feeCollection: fees.collected,
        totalFee: fees.totalFee,
        pendingFees: pendingFees[0]?.total || 0,
        todayPresent: recentAttendance,
        maintenanceExpenses: maintenanceExpenses[0]?.total || 0,
      },
    });
  } catch (error) {
    return sendError(res, error, "Unable to load transport dashboard");
  }
};

// --------------------------------------------------
// Transport Reports
// --------------------------------------------------

export const getReports = async (req, res) => {
  try {
    const { from, to, route, type } = req.query;

    const dateFilter = {};

    if (from || to) {
      dateFilter.createdAt = {};

      if (from) dateFilter.createdAt.$gte = new Date(from);
      if (to) {
        const end = new Date(to);
        end.setHours(23, 59, 59, 999);
        dateFilter.createdAt.$lte = end;
      }
    }

    if (type === "attendance") {
      const filter = {};

      if (from || to) {
        filter.date = {};

        if (from) filter.date.$gte = new Date(from);
        if (to) {
          const end = new Date(to);
          end.setHours(23, 59, 59, 999);
          filter.date.$lte = end;
        }
      }

      if (route && validId(route)) filter.route = route;

      const records = await TransportAttendance.find(filter)
        .populate("student", "admissionNo firstName lastName className section")
        .populate("route", "routeName routeCode")
        .sort({ date: -1 });

      const present = records.filter((item) => item.status === "Present").length;
      const absent = records.filter((item) => item.status === "Absent").length;

      return res.json({
        success: true,
        data: records,
        summary: {
          total: records.length,
          present,
          absent,
        },
      });
    }

    if (type === "fees") {
      const filter = { ...dateFilter };

      if (route && validId(route)) filter.route = route;

      const records = await TransportFee.find(filter).sort({ month: -1 });

      const summary = records.reduce(
        (acc, item) => {
          acc.totalFee += item.feeAmount;
          acc.collected += item.paidAmount;
          acc.pending += Math.max(0, item.feeAmount - item.paidAmount);
          return acc;
        },
        { totalFee: 0, collected: 0, pending: 0 }
      );

      return res.json({
        success: true,
        data: records,
        summary,
      });
    }

    if (type === "vehicle") {
      const records = await TransportVehicle.find({})
        .populate("assignedRoute", "routeName routeCode");

      return res.json({
        success: true,
        data: records,
      });
    }

    const assignments = await TransportAssignment.find({
      status: "Active",
    }).populate("route vehicle student");

    const routeSummary = {};

    for (const item of assignments) {
      const key = item.routeName || "Unassigned";

      if (!routeSummary[key]) {
        routeSummary[key] = {
          routeName: key,
          students: 0,
          monthlyFees: 0,
        };
      }

      routeSummary[key].students += 1;
      routeSummary[key].monthlyFees += item.monthlyFee;
    }

    return res.json({
      success: true,
      data: Object.values(routeSummary),
      summary: {
        totalStudents: assignments.length,
        estimatedMonthlyFees: assignments.reduce(
          (sum, item) => sum + item.monthlyFee,
          0
        ),
      },
    });
  } catch (error) {
    return sendError(res, error, "Unable to generate transport report");
  }
};
