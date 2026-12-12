
import mongoose from 'mongoose';

const globalForMongoose = globalThis;

if (!globalForMongoose.mongoose) {
        globalForMongoose.mongoose = {
                conn: null,
                promise: null,
        };
}

export async function connectDB() {
        const MONGODB_URI = process.env.MONGODB_URI?.trim();

        if (!MONGODB_URI) {
                throw new Error('MONGODB_URI is not defined');
        }

        const cached = globalForMongoose.mongoose;

        // Reuse existing connection
        if (cached.conn && mongoose.connection.readyState === 1) {
                return cached.conn;
        }

        // Reuse ongoing connection attempt
        if (cached.promise) {
                cached.conn = await cached.promise;
                return cached.conn;
        }

        // Reuse already established connection
        if (mongoose.connection.readyState === 1) {
                cached.conn = mongoose;
                return cached.conn;
        }

        // Create a new connection
        cached.promise = mongoose.connect(MONGODB_URI, {
                bufferCommands: false,

                // Connection settings
                serverSelectionTimeoutMS: 10000,
                connectTimeoutMS: 10000,
                socketTimeoutMS: 45000,

                // M0 connection pool optimization
                maxPoolSize: 5,
                minPoolSize: 0,
                maxIdleTimeMS: 30000,
                maxConnecting: 2,
                waitQueueTimeoutMS: 5000,

                family: 4,
        })
        .then((mongooseInstance) => mongooseInstance)
        .catch((error) => {
                cached.conn = null;
                cached.promise = null;

                console.error('MongoDB connection failed:', error);

                throw error;
        });

        cached.conn = await cached.promise;

        return cached.conn;
}
