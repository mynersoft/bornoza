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

        if (cached.conn && mongoose.connection.readyState === 1) {
                return cached.conn;
        }

        if (!cached.promise) {
                console.log('🟡 Connecting to MongoDB...');

                cached.promise = mongoose
                        .connect(MONGODB_URI, {
                                bufferCommands: false,
                                serverSelectionTimeoutMS: 10000,
                                socketTimeoutMS: 45000,
                                maxPoolSize: 5,
                        })
                        .then((mongooseInstance) => {
                                console.log('🟢 MongoDB connected');
                                return mongooseInstance;
                        })
                        .catch((error) => {
                                cached.promise = null;

                                console.error('🔴 MongoDB connection failed:', error);

                                throw error;
                        });
        }

        cached.conn = await cached.promise;

        return cached.conn;
}