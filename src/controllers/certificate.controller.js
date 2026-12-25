
import mongoose from "mongoose";

import Certificate from "../models/Certificate.js";
import CertificateTemplate from "../models/CertificateTemplate.js";
import CertificateSetting from "../models/CertificateSetting.js";
import Student from "../models/Student.js";
import Staff from "../models/Staff.js";

const allowedTypes = [
  "bonafide",
  "transfer",
  "character",
  "study",
  "birth",
  "achievement",
  "other",
];

const sendError = (res, status, message) => {
  return res.status(status).json({
    _status: false,
    _message: message,
    _data: null,
  });
};

// Generate certificate number without resetting existing counter
const generateCertificateNumber = async () => {
  let setting = await CertificateSetting.findOne();

  if (!setting) {
    try {
      setting = await CertificateSetting.create({
        certificatePrefix: "CERT",
        nextCertificateNumber: 1,
      });
    } catch (error) {
      if (error.code !== 11000) throw error;

      setting = await CertificateSetting.findOne();

      if (!setting) throw error;
    }
  }

  while (true) {
    const updatedSetting =
      await CertificateSetting.findOneAndUpdate(
        { _id: setting._id },
        { $inc: { nextCertificateNumber: 1 } },
        { returnDocument: "before" }
      );

    if (!updatedSetting) {
      throw new Error("Certificate settings not found");
    }

    const prefix = (
      updatedSetting.certificatePrefix || "CERT"
    ).trim();

    const number = updatedSetting.nextCertificateNumber;

    const certificateNumber =
      `${prefix}-${String(number).padStart(5, "0")}`;

    const exists = await Certificate.exists({
      certificateNumber,
    });

    if (!exists) {
      return certificateNumber;
    }
  }
};

// Find and validate certificate template
const getCertificateTemplate = async (
  templateId,
  certificateType,
  recipientType
) => {
  let template = null;

  if (templateId) {
    if (!mongoose.isValidObjectId(templateId)) {
      const error = new Error("Invalid template ID");
      error.statusCode = 400;
      throw error;
    }

    template = await CertificateTemplate.findOne({
      _id: templateId,
      isActive: true,
    });

    if (!template) {
      const error = new Error("Active certificate template not found");
      error.statusCode = 404;
      throw error;
    }
  } else {
    // Automatically select matching default template
    template = await CertificateTemplate.findOne({
      certificateType,
      recipientType: { $in: [recipientType, "both"] },
      isActive: true,
      isDefault: true,
    }).sort({
      recipientType: 1,
      createdAt: -1,
    });
  }

  if (template) {
    if (
      template.certificateType !== certificateType ||
      ![recipientType, "both"].includes(template.recipientType)
    ) {
      const error = new Error(
        "Template does not match certificate type or recipient"
      );
      error.statusCode = 400;
      throw error;
    }
  }

  return template;
};

// Create / issue certificate
export const create = async (req, res) => {
  try {
    const {
      certificateType,
      recipientType = "student",
      student,
      staff,
      issueDate,
      purpose,
      remarks,
      templateId,
    } = req.body;

    if (!allowedTypes.includes(certificateType)) {
      return sendError(
        res,
        400,
        "Please select a valid certificate type"
      );
    }

    if (!["student", "staff"].includes(recipientType)) {
      return sendError(res, 400, "Invalid recipient type");
    }

    // Validate recipient reference
    if (recipientType === "student") {
      if (!student || !mongoose.isValidObjectId(student)) {
        return sendError(
          res,
          400,
          "Please select a valid student"
        );
      }

      if (staff) {
        return sendError(
          res,
          400,
          "Staff ID is not allowed for a student certificate"
        );
      }
    }

    if (recipientType === "staff") {
      if (!staff || !mongoose.isValidObjectId(staff)) {
        return sendError(
          res,
          400,
          "Please select a valid staff member"
        );
      }

      if (student) {
        return sendError(
          res,
          400,
          "Student ID is not allowed for a staff certificate"
        );
      }
    }

    // Get actual recipient details from database
    let recipientName = "";
    let admissionNumber = "";
    let className = "";
    let session = "";
    let staffId = "";
    let designation = "";

    if (recipientType === "student") {
      const studentData = await Student.findOne({
        _id: student,
        status: "Active",
      }).select(
        "firstName lastName admissionNo className section session status"
      );

      if (!studentData) {
        return sendError(
          res,
          404,
          "Active student not found. Please check student status."
        );
      }

      recipientName = [
        studentData.firstName,
        studentData.lastName,
      ]
        .filter(Boolean)
        .join(" ")
        .trim();

      admissionNumber = studentData.admissionNo || "";

      className = [
        studentData.className,
        studentData.section
          ? `Section ${studentData.section}`
          : "",
      ]
        .filter(Boolean)
        .join(" - ");

      session = studentData.session || "";
    }

    if (recipientType === "staff") {
      const staffData = await Staff.findOne({
        _id: staff,
        status: "Active",
      }).select(
        "firstName lastName staffId designation status"
      );

      if (!staffData) {
        return sendError(
          res,
          404,
          "Active staff member not found. Please check staff status."
        );
      }

      recipientName = [
        staffData.firstName,
        staffData.lastName,
      ]
        .filter(Boolean)
        .join(" ")
        .trim();

      staffId = staffData.staffId || "";
      designation = staffData.designation || "";
    }

    if (!recipientName) {
      return sendError(
        res,
        400,
        "Recipient name could not be found"
      );
    }

    // Validate date
    const validDate = issueDate
      ? new Date(issueDate)
      : new Date();

    if (Number.isNaN(validDate.getTime())) {
      return sendError(res, 400, "Invalid issue date");
    }

    // Validate purpose and remarks
    if (
      purpose !== undefined &&
      typeof purpose !== "string"
    ) {
      return sendError(res, 400, "Invalid purpose");
    }

    if (
      remarks !== undefined &&
      typeof remarks !== "string"
    ) {
      return sendError(res, 400, "Invalid remarks");
    }

    // Find selected or default template
    const template = await getCertificateTemplate(
      templateId,
      certificateType,
      recipientType
    );

    const templateSnapshot = {
      title: template?.title || "",
      body: template?.body || "",
      headerText: template?.headerText || "",
      footerText: template?.footerText || "",
      signatureName: template?.signatureName || "",
      signatureDesignation:
        template?.signatureDesignation || "Principal",
    };

    const templateName = template?.name || "Default";

    // Retry on the rare possibility of a duplicate number race
    let certificate = null;

    for (let attempt = 0; attempt < 5; attempt++) {
      const certificateNumber =
        await generateCertificateNumber();

      try {
        certificate = await Certificate.create({
          certificateNumber,
          certificateType,
          recipientType,

          student:
            recipientType === "student" ? student : null,

          staff:
            recipientType === "staff" ? staff : null,

          recipientName,
          admissionNumber,
          staffId,
          designation,
          className,
          session,

          issueDate: validDate,
          purpose: (purpose || "").trim(),
          remarks: (remarks || "").trim(),

          templateId: template?._id || null,
          templateName,
          templateSnapshot,

          issuedBy: req.user?._id || null,
          status: "issued",
        });

        break;
      } catch (error) {
        if (error.code === 11000 && attempt < 4) {
          continue;
        }

        throw error;
      }
    }

    if (!certificate) {
      throw new Error("Could not generate a unique certificate number");
    }

    return res.status(201).json({
      _status: true,
      _message: "Certificate issued successfully",
      _data: certificate,
    });
  } catch (error) {
    console.error("Certificate create error:", error);

    return res.status(error.statusCode || 500).json({
      _status: false,
      _message:
        error.statusCode
          ? error.message
          : "Failed to issue certificate",
      _data: null,
    });
  }
};

// Get certificates with search, filters and pagination
export const view = async (req, res) => {
  try {
    const page = Math.max(
      1,
      parseInt(req.query.page, 10) || 1
    );

    const limit = Math.min(
      100,
      Math.max(1, parseInt(req.query.limit, 10) || 10)
    );

    const {
      search,
      certificateType,
      recipientType,
      status,
      session,
    } = req.query;

    const filter = {};

    if (certificateType) {
      if (!allowedTypes.includes(certificateType)) {
        return sendError(res, 400, "Invalid certificate type");
      }
      filter.certificateType = certificateType;
    }

    if (recipientType) {
      if (!["student", "staff"].includes(recipientType)) {
        return sendError(res, 400, "Invalid recipient type");
      }
      filter.recipientType = recipientType;
    }

    if (status) {
      if (!["issued", "revoked"].includes(status)) {
        return sendError(res, 400, "Invalid certificate status");
      }
      filter.status = status;
    }

    if (session) {
      filter.session = session;
    }

    if (search && search.trim()) {
      const safeSearch = search
        .trim()
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      const regex = new RegExp(safeSearch, "i");

      filter.$or = [
        { certificateNumber: regex },
        { recipientName: regex },
        { admissionNumber: regex },
        { staffId: regex },
        { className: regex },
      ];
    }

    const [certificates, total] = await Promise.all([
      Certificate.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      Certificate.countDocuments(filter),
    ]);

    return res.status(200).json({
      _status: true,
      _message: "Certificates fetched successfully",
      _data: {
        certificates,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    console.error("Certificate view error:", error);

    return sendError(
      res,
      500,
      "Failed to fetch certificates"
    );
  }
};

// Get one certificate
export const viewSingle = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return sendError(res, 400, "Invalid certificate ID");
    }

    const certificate = await Certificate.findById(id).lean();

    if (!certificate) {
      return sendError(res, 404, "Certificate not found");
    }

    return res.status(200).json({
      _status: true,
      _message: "Certificate fetched successfully",
      _data: certificate,
    });
  } catch (error) {
    console.error("Certificate single view error:", error);

    return sendError(
      res,
      500,
      "Failed to fetch certificate"
    );
  }
};

// Public certificate verification
export const verify = async (req, res) => {
  try {
    const certificateNumber = String(
      req.params.certificateNumber || ""
    ).trim();

    if (!certificateNumber) {
      return sendError(
        res,
        400,
        "Certificate number is required"
      );
    }

    const certificate = await Certificate.findOne({
      certificateNumber,
    })
      .select(
        "certificateNumber certificateType recipientType recipientName admissionNumber staffId designation className session issueDate status revokedAt revokedReason"
      )
      .lean();

    if (!certificate) {
      return sendError(
        res,
        404,
        "Certificate not found"
      );
    }

    const isValid = certificate.status === "issued";

    return res.status(200).json({
      _status: true,
      _message: isValid
        ? "Certificate is valid"
        : "Certificate has been revoked",
      _data: {
        ...certificate,
        isValid,
      },
    });
  } catch (error) {
    console.error("Certificate verification error:", error);

    return sendError(
      res,
      500,
      "Certificate verification failed"
    );
  }
};

// Revoke an issued certificate
export const revoke = async (req, res) => {
  try {
    const { id } = req.params;
    const { revokedReason } = req.body;

    if (!mongoose.isValidObjectId(id)) {
      return sendError(res, 400, "Invalid certificate ID");
    }

    if (
      typeof revokedReason !== "string" ||
      !revokedReason.trim()
    ) {
      return sendError(
        res,
        400,
        "Revocation reason is required"
      );
    }

    const certificate = await Certificate.findOneAndUpdate(
      {
        _id: id,
        status: "issued",
      },
      {
        $set: {
          status: "revoked",
          revokedAt: new Date(),
          revokedReason: revokedReason.trim(),
        },
      },
      {
        returnDocument: "after",
        runValidators: true,
      }
    );

    if (!certificate) {
      return sendError(
        res,
        404,
        "Issued certificate not found or already revoked"
      );
    }

    return res.status(200).json({
      _status: true,
      _message: "Certificate revoked successfully",
      _data: certificate,
    });
  } catch (error) {
    console.error("Certificate revoke error:", error);

    return sendError(
      res,
      500,
      "Failed to revoke certificate"
    );
  }
};
