
import mongoose from "mongoose";

const certificateSchema = new mongoose.Schema(
  {
    certificateNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    certificateType: {
      type: String,
      required: true,
      enum: [
        "bonafide",
        "transfer",
        "character",
        "study",
        "birth",
        "achievement",
        "other",
      ],
    },

    recipientType: {
      type: String,
      enum: ["student", "staff"],
      default: "student",
      required: true,
    },

    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      default: null,
    },

    staff: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Staff",
      default: null,
    },

    recipientName: {
      type: String,
      required: true,
      trim: true,
    },

    admissionNumber: {
      type: String,
      default: "",
      trim: true,
    },

    staffId: {
      type: String,
      default: "",
      trim: true,
    },

    designation: {
      type: String,
      default: "",
      trim: true,
    },

    className: {
      type: String,
      default: "",
      trim: true,
    },

    session: {
      type: String,
      default: "",
      trim: true,
    },

    issueDate: {
      type: Date,
      default: Date.now,
    },

    purpose: {
      type: String,
      default: "",
      trim: true,
    },

    remarks: {
      type: String,
      default: "",
      trim: true,
    },

    templateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CertificateTemplate",
      default: null,
    },

    templateName: {
      type: String,
      default: "Default",
      trim: true,
    },

    templateSnapshot: {
      title: {
        type: String,
        default: "",
      },
      body: {
        type: String,
        default: "",
      },
      headerText: {
        type: String,
        default: "",
      },
      footerText: {
        type: String,
        default: "",
      },
      signatureName: {
        type: String,
        default: "",
      },
      signatureDesignation: {
        type: String,
        default: "Principal",
      },
    },

    status: {
      type: String,
      enum: ["issued", "revoked"],
      default: "issued",
    },

    issuedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    revokedAt: {
      type: Date,
      default: null,
    },

    revokedReason: {
      type: String,
      default: "",
      trim: true,
    },
  },
  { timestamps: true }
);

certificateSchema.index({
  recipientName: 1,
  certificateType: 1,
});

const Certificate = mongoose.model("Certificate", certificateSchema);

export default Certificate;
