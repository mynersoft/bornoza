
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
        const state = mongoose.connection.readyState;

        // 1. Reuse active connection
        if (cached.conn && state === 1) {
                return cached.conn;
        }

        // 2. If connection was disconnected,
        // clear stale cache
        if (state === 0 || state === 3) {
                cached.conn = null;
                cached.promise = null;
        }

        // 3. Reuse ongoing connection attempt
        if (cached.promise) {
                cached.conn = await cached.promise;
                return cached.conn;
        }

        // 4. Create one new connection attempt
        cached.promise = mongoose.connect(MONGODB_URI, {
                bufferCommands: false,

                serverSelectionTimeoutMS: 10000,
                connectTimeoutMS: 10000,
                socketTimeoutMS: 45000,

                maxPoolSize: 3,
                minPoolSize: 0,
                maxConnecting: 2,
                maxIdleTimeMS: 30000,
                waitQueueTimeoutMS: 5000,

                family: 4,
        });

        try {
                cached.conn = await cached.promise;
                return cached.conn;
        } catch (error) {
                cached.conn = null;
                cached.promise = null;

                console.error(
                        'MongoDB connection failed:',
                        error.message
                );

                throw error;
        }
}
