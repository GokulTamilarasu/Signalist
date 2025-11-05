import mongoose from 'mongoose';

const MONGODB_URI = process.env.MONGODB_URI;
const MONGODB_SEED_URI = process.env.MONGODB_SEED_URI; // non-SRV seedlist fallback

declare global {
    var mongooseCache: {
        conn: typeof mongoose | null;
        promise: Promise<typeof mongoose> | null;
    }
}

let cached = global.mongooseCache;

if(!cached) {
    cached = global.mongooseCache = { conn: null, promise: null };
}

export const connectToDatabase = async () => {
    if(!MONGODB_URI && !MONGODB_SEED_URI) throw new Error('MONGODB_URI or MONGODB_SEED_URI must be set within .env');

    if(cached.conn) return cached.conn;

	const connectOnce = (uri: string) => mongoose.connect(uri, {
		bufferCommands: false,
		// Enforce IPv4 to avoid certain resolver/IPv6 issues
		family: 4,
		// Give clusters and containers more time to be reachable
		serverSelectionTimeoutMS: 30000,
		connectTimeoutMS: 30000,
	});

    const tryPrimaryThenFallback = async () => {
        const tried: string[] = [];
        // Try primary SRV
        if (MONGODB_URI) {
            tried.push('MONGODB_URI');
            try {
                return await connectOnce(MONGODB_URI);
            } catch (e: any) {
                const msg = String(e?.message || e);
                const isSrvError = msg.includes('querySrv') || msg.includes('ENOTFOUND') || msg.includes('EBADRESP');
                if (!isSrvError || !MONGODB_SEED_URI) throw e;
                // fall through to seed URI
                console.error('SRV lookup failed, attempting MONGODB_SEED_URI fallback...');
            }
        }
        // Try non-SRV seedlist
        if (MONGODB_SEED_URI) {
            tried.push('MONGODB_SEED_URI');
            return await connectOnce(MONGODB_SEED_URI);
        }
		throw new Error(`No valid MongoDB URI found. Tried: ${tried.join(', ')}`);
    }

	// Simple retry wrapper to handle cold starts or slow container boot
	const withRetry = async <T>(fn: () => Promise<T>, attempts = 5): Promise<T> => {
		let lastError: any;
		for (let attempt = 1; attempt <= attempts; attempt++) {
			try {
				return await fn();
			} catch (err) {
				lastError = err;
				const delayMs = Math.min(1000 * 2 ** (attempt - 1), 8000);
				console.warn(`Mongo connect attempt ${attempt} failed: ${String((err as Error)?.message || err)}. Retrying in ${delayMs}ms...`);
				await new Promise(res => setTimeout(res, delayMs));
			}
		}
		throw lastError;
	}

	if(!cached.promise) {
		cached.promise = withRetry(tryPrimaryThenFallback);
	}

    try {
        cached.conn = await cached.promise;
    } catch (err) {
        cached.promise = null;
        throw err;
    }

    console.log(`Connected to database ${process.env.NODE_ENV}`);

    return cached.conn;
}
