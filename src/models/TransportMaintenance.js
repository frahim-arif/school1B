
import mongoose from "mongoose";

const transportMaintenanceSchema = new mongoose.Schema(
  {
    vehicle: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TransportVehicle",
      required: true,
    },
    vehicleNumber: {
      type: String,
      required: true,
      trim: true,
    },
    recordType: {
      type: String,
      enum: ["Fuel", "Maintenance"],
      required: true,
    },
    date: {
      type: Date,
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    quantity: {
      type: Number,
      default: 0,
      min: 0,
    },
    odometer: {
      type: Number,
      default: 0,
      min: 0,
    },
    serviceType: {
      type: String,
      default: "",
    },
    serviceProvider: {
      type: String,
      default: "",
    },
    nextServiceDate: {
      type: Date,
      default: null,
    },
    description: {
      type: String,
      default: "",
    },
    status: {
      type: String,
      enum: ["Completed", "Pending"],
      default: "Completed",
    },
  },
  { timestamps: true }
);

export default mongoose.model("TransportMaintenance", transportMaintenanceSchema);
