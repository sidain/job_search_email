const mongoose = require('mongoose');
require('dotenv').config({ path: '../.env' }); // Adjust path to your .env if needed

// Import your Job model (adjust path if necessary)
const Job = require('../models/Job');

const runMigration = async () => {
    try {
        const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017';
        const DB_NAME = process.env.MONGO_DB_NAME || 'job_listings_scanner';

        console.log(`Connecting to MongoDB at ${MONGO_URI} (${DB_NAME})...`);
        await mongoose.connect(MONGO_URI, { dbName: DB_NAME });
        console.log('Connected successfully.');

        // Update all documents missing the 'isSaved' field
        const result = await Job.updateMany(
            { isSaved: { $exists: false } },
            { $set: { isSaved: false } }
        );

        console.log(`Migration completed successfully!`);
        console.log(`Matched documents: ${result.matchedCount}`);
        console.log(`Modified documents: ${result.modifiedCount}`);

        await mongoose.disconnect();
        process.exit(0);
    } catch (error) {
        console.error('Migration failed:', error);
        await mongoose.disconnect();
        process.exit(1);
    }
};

runMigration();