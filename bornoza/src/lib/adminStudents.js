import mongoose from "mongoose";
import { AppError } from "./errors.js";

export function assertStudentObjectId(id) {
  if (!id || !mongoose.Types.ObjectId.isValid(String(id))) {
    throw new AppError(400, "INVALID_ID", "Invalid student ID.");
  }
  return new mongoose.Types.ObjectId(String(id));
}
