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

	if (cached.conn && state === 1) {
		return cached.conn;
	}

	// Reset cached state if an earlier connection dropped or disconnected
	if (state !== 1 && state !== 2) {
		cached.conn = null;
		cached.promise = null;
	}

	if (!cached.promise) {
		cached.promise = mongoose
			.connect(MONGODB_URI, {
				bufferCommands: false,
				serverSelectionTimeoutMS: 8000,
				connectTimeoutMS: 8000,
				socketTimeoutMS: 30000,
				maxPoolSize: 15,
				minPoolSize: 1,
				maxIdleTimeMS: 60000,
				family: 4,
			})
			.then((mongooseInstance) => mongooseInstance)
			.catch((error) => {
				cached.promise = null;
				cached.conn = null;
				console.error('🔴 MongoDB connection failed:', error);
				throw error;
			});
	}

	cached.conn = await cached.promise;

	return cached.conn;
}