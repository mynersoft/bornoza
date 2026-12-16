import { connectDB } from "./db.js";

/**
 * Re-exports Bornoza's shared cached Mongoose connection helper (globalThis.mongoose,
 * serverless-safe pool settings, and process.env.MONGODB_URI validation) so API routes
 * can import `{ connectDB } from "@/lib/connectDB"` without opening a second pool.
 */
export { connectDB };
export default connectDB;
