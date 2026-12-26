import mongoose from "mongoose";

const discountSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    type: {
      type: String,
      enum: ["Percentage", "Fixed"],
      required: true,
    },

    value: {
      type: Number,
      required: true,
      min: 0.01,
    },

    appliesTo: {
      type: String,
      enum: [
        "All Classes",
        "Specific Class",
        "Class Range",
        "Student Specific",
      ],
      default: "All Classes",
    },

    className: {
      type: String,
      default: "",
      trim: true,
    },

    fromClass: {
      type: String,
      default: "",
      trim: true,
    },

    toClass: {
      type: String,
      default: "",
      trim: true,
    },

    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      default: null,
    },

    admissionNo: {
      type: String,
      default: "",
      trim: true,
    },

    validFrom: {
      type: Date,
      default: null,
    },

    validTill: {
      type: Date,
      default: null,
    },

    status: {
      type: String,
      enum: ["Active", "Inactive"],
      default: "Active",
      index: true,
    },

    remarks: {
      type: String,
      default: "",
      trim: true,
    },

    createdBy: {
      type: String,
      default: "",
      trim: true,
    },
  },
  { timestamps: true }
);

discountSchema.index({ status: 1, validTill: 1 });
discountSchema.index({ admissionNo: 1 });

export default mongoose.models.Discount ||
  mongoose.model("Discount", discountSchema);