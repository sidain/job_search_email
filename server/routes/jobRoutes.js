const { spawn } = require('child_process');
const Job = require('../models/Job');
const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');

const { archiveOldEmailScanLogs } = require('../utils/logArchiving');


let isScanning = false;
let scanStartTime = null;
let lastScanDuration = null;
let currentLogFile = null;
let lastStatusCheckTime = null;


// Helper to generate formatted date-timestamp string: YYYY_MM_DD_SS
function getFormattedTimestamp() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const second = String(now.getSeconds()).padStart(2, '0');
    return `${year}_${month}_${day}_${second}`;
}

function resolveLogFilePath(logPath) {
    if (!logPath) return null;
    if (fs.existsSync(logPath)) return logPath;

    const rootDir = path.join(__dirname, '../../');
    const archivedPath = path.join(rootDir, 'archives/logs/email_scan', path.basename(logPath));
    if (fs.existsSync(archivedPath)) return archivedPath;

    return null;
}



// GET all active jobs
router.get('/', async (req, res) => {
    try {
        const currentDate = new Date();
        const oneMonthAgo = new Date();
        oneMonthAgo.setMonth(currentDate.getMonth() - 1);

        const jobs = await Job.find({
            deleted: { $ne: true },
            last_updated: {
                $gte: oneMonthAgo,
                $lte: currentDate,
            },
        }).sort({ last_updated: -1 });

        const appliedDocs = await Job.find({
            status: 'Applied',
        }, 'title company');

        const appliedCompanies = new Set();
        const appliedRoles = new Set();

        appliedDocs.forEach((doc) => {
            const titleKey = doc.title ? doc.title.trim().toLowerCase() : '';
            const companyKey = doc.company ? doc.company.trim().toLowerCase() : '';

            if (companyKey) {
                appliedCompanies.add(companyKey);
            }
            if (titleKey && companyKey) {
                appliedRoles.add(`${titleKey}|||${companyKey}`);
            }
        });

        // Count duplicates across the returned `jobs` based on title + company
        const duplicateCounts = new Map();
        jobs.forEach((job) => {
            const titleKey = job.title ? job.title.trim().toLowerCase() : '';
            const companyKey = job.company ? job.company.trim().toLowerCase() : '';
            const key = `${titleKey}|||${companyKey}`;
            duplicateCounts.set(key, (duplicateCounts.get(key) || 0) + 1);
        });

        // Attach applied company & role flags to each job
        const jobsWithFlag = jobs.map((job) => {
            const titleNormalized = job.title ? job.title.trim().toLowerCase() : '';
            const companyNormalized = job.company ? job.company.trim().toLowerCase() : '';
            const roleKey = `${titleNormalized}|||${companyNormalized}`;

            const hasAppliedCompanyBefore =
                Boolean(companyNormalized) &&
                appliedCompanies.has(companyNormalized) &&
                job.status !== 'Applied';

            const hasAppliedRoleBefore =
                Boolean(titleNormalized && companyNormalized) &&
                appliedRoles.has(roleKey) &&
                job.status !== 'Applied';

            const dupCount = duplicateCounts.get(roleKey) || 1;

            return {
                ...job.toObject(),
                appliedBefore: hasAppliedRoleBefore,
                appliedRoleBefore: hasAppliedRoleBefore,
                appliedCompanyBefore: hasAppliedCompanyBefore,
                duplicateCount: dupCount,
            };
        });

        res.json(jobsWithFlag);
    } catch (error) {
        console.error('Error fetching jobs:', error);
        res.status(500).json({ message: 'Error fetching jobs', error });
    }
});

// GET most recent  logs
router.get('/logs', async (req, res) => {
    try {
        const rootDir = path.join(__dirname, '../../');
        const logsDir = path.join(rootDir, 'logs');
        const logs = fs.readdirSync(logsDir);

        // need to grab the log that has summary in its filename, grab its contents and return it as well
        const logSummary = logs.find(log => log.includes('summary'));
        const logSummaryPath = path.join(logsDir, logSummary);
        const logSummaryContents = fs.readFileSync(logSummaryPath, 'utf8');

        res.json({
            logListings: logs,
            logSummary: logSummaryContents || null,
        });
    } catch (error) {
        console.error('Error fetching logs:', error);
        res.status(500).json({ message: 'Error fetching logs', error });
    }
});





// GET job stats
router.get('/stats', async (req, res) => {
    // const jobs = await Job.find({
    //     deleted: { $ne: true },
    //     last_updated: {
    //         $gte: oneMonthAgo,
    //         $lte: currentDate,
    //     },
    // }).sort({ last_updated: -1 });

    try{
        const currentDate = new Date();
        const oneMonthAgo = new Date();
        oneMonthAgo.setMonth(currentDate.getMonth() - 1);

        const [stats] = await Job.aggregate([
        {
            $facet: {
                byStatus: [
                    { $group: { _id: '$status', count: { $sum: 1 } } }
                ],
                statusList: [
                    { $group: { _id: '$status' } },
                    { $sort: { _id: 1 } }
                ],
                deletedCount: [
                    { $match: { deleted: true } },
                    { $count: 'total' }
                ],
                recentUpdates: [
                    { $match: { last_updated: { $gte: oneMonthAgo, $lte: currentDate } } },
                    { $count: 'total' }
                ],
                // count of  recently applied jobs (last 30 days)
                recentApplied: [
                    { $match: { status: 'Applied', last_updated: { $gte: oneMonthAgo, $lte: currentDate } } },
                    { $count: 'total' }
                ],
                // count of recently declined jobs (last 30 days)
                recentDeclined: [
                    { $match: { status: 'Declined', last_updated: { $gte: oneMonthAgo, $lte: currentDate } } },
                    { $count: 'total' }
                ],
                // count of recently saved jobs (last 30 days)
                recentSaved: [
                    { $match: { isSaved: true, last_updated: { $gte: oneMonthAgo, $lte: currentDate } } },
                    { $count: 'total' }
                ],
                //count of each unique platform
                byPlatform: [
                    { $group: { _id: '$platform', count: { $sum: 1 } } }
                ],
                //just a count of all companies unique companues
                uniqueCompanies: [
                    { $group: { _id: '$company' } },
                    { $count: 'total' }
                ],  
            }
        } ] );


        return res.json({
            // message: 'Scanner started',
            // pid: pythonProcess.pid,
            // logFile: logFilename,
            stats: stats,
            onemonth: oneMonthAgo,
        });


    }catch(error){
        console.error('Error fetching job stats:', error);
        res.status(500).json({ message: 'Error fetching job stats', error: error.message });
    }



});


// GET scanner status
router.get('/emailScan/status', async (req, res) => {
    let lastLine = null;

    const resolvedLogFile = resolveLogFilePath(currentLogFile);

    const now = Date.now();
    const durationSinceLastCheck = lastStatusCheckTime
        ? Number(((now - lastStatusCheckTime) / 1000).toFixed(2))
        : null;

    lastStatusCheckTime = now;

    if (resolvedLogFile) {
        try {
            const fileContent = fs.readFileSync(resolvedLogFile, 'utf8');
            const lines = fileContent
                .replace(/\r(?!\n)/g, '\n')
                .split(/\r?\n/)
                .map((line) => line.trim())
                .filter(Boolean);

            if (lines.length > 0) {
                lastLine = lines[lines.length - 1];
            }
        } catch (err) {
            console.error('Error reading log file for status:', err);
        }
    }

    if (currentLogFile && fs.existsSync(currentLogFile)) {
        try {
            const fileContent = fs.readFileSync(currentLogFile, 'utf8');
            const lines = fileContent
                .replace(/\r(?!\n)/g, '\n')
                .split(/\r?\n/)
                .map((line) => line.trim())
                .filter(Boolean);

            console.log('[status debug]', {
                currentLogFile,
                bytes: Buffer.byteLength(fileContent, 'utf8'),
                lineCount: lines.length,
                lastLine: lines[lines.length - 1] ?? null,
            });

            if (lines.length > 0) {
                lastLine = lines[lines.length - 1];
            }
        } catch (err) {
            console.error('Error reading log file for status:', err);
        }
    } else {
        console.log('[status debug] missing or null currentLogFile:', currentLogFile);
    }

    res.json({
        isScanning: isScanning,
        duration: durationSinceLastCheck,
        lastLogLine: lastLine,
        ver: '1.0.0',
    });
});


// trigger applied email scanner
router.post('/emailAppliedScan', async (req, res) => {
    try {
        if (isScanning) {
            return res.status(400).json({ message: 'Already scanning' });
        }

        isScanning = true;
        scanStartTime = Date.now();
        lastScanDuration = null;
        lastStatusCheckTime = null;

        const args = ['-u', 'scripts/job_applied_declined.py'];

        const { dryRun, noEnrich } = req.body;

        if (dryRun) args.push('--dry-run');
        if (noEnrich) args.push('--no-enrich');

        const rootDir = path.join(__dirname, '../../');
        const logsDir = path.join(rootDir, 'logs');

        if (!fs.existsSync(logsDir)) {
            fs.mkdirSync(logsDir, { recursive: true });
        }

        archiveOldEmailScanLogs(logsDir, rootDir);

        const timestampStr = getFormattedTimestamp();
        const logFilename = `${timestampStr}_email_applied_scan.log`;
        const logFilePath = path.join(logsDir, logFilename);
        const logStream = fs.createWriteStream(logFilePath, { flags: 'a' });

        currentLogFile = logFilePath;

        const pythonProcess = spawn('python3', args, {
            cwd: rootDir,
        });

        let stdoutData = '';
        let stderrData = '';

        pythonProcess.on('error', (err) => {
            console.error('Failed to start Python subprocess. Is Python installed and in your PATH?', err);
            logStream.write(`ERROR: Failed to start Python process: ${err.message}\n`);
            logStream.end();
        });

        pythonProcess.stdout.pipe(logStream);
        pythonProcess.stderr.pipe(logStream);

        pythonProcess.stdout.on('data', (data) => {
            stdoutData += data.toString();
        });

        pythonProcess.stderr.on('data', (data) => {
            stderrData += data.toString();
        });

        pythonProcess.on('close', (code) => {
            isScanning = false;
            lastScanDuration = Math.round((Date.now() - scanStartTime) / 1000);

            console.log(`Scanner finished with code ${code}. Log saved to ${logFilename}`);
            logStream.end();
        });

        return res.json({
            message: 'Scanner started',
            pid: pythonProcess.pid,
            logFile: logFilename,
        });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: 'Server error triggering applied scan', error: err.message });
    }
});


// trigger python email scanner
router.post('/emailJobScan1', async (req, res) => {
    try {
        if (isScanning) {
            return res.status(400).json({ message: 'Already scanning' });
        }

        isScanning = true;
        scanStartTime = Date.now();
        lastScanDuration = null;
        lastStatusCheckTime = null;

        const { dryRun, noEnrich } = req.body;
        const args = ['-u', 'scripts/ats_job_ingester.py'];

        if (dryRun) args.push('--dry-run');
        if (noEnrich) args.push('--no-enrich');

        const rootDir = path.join(__dirname, '../../');
        const logsDir = path.join(rootDir, 'logs');

        if (!fs.existsSync(logsDir)) {
            fs.mkdirSync(logsDir, { recursive: true });
        }

        archiveOldEmailScanLogs(logsDir, rootDir);

        const timestampStr = getFormattedTimestamp();
        const logFilename = `${timestampStr}_email_scan.log`;
        const logFilePath = path.join(logsDir, logFilename);
        const logStream = fs.createWriteStream(logFilePath, { flags: 'a' });

        currentLogFile = logFilePath;

        const pythonProcess = spawn('python3', args, {
            cwd: rootDir,
        });

        let stdoutData = '';
        let stderrData = '';

        pythonProcess.on('error', (err) => {
            console.error('Failed to start Python subprocess. Is Python installed and in your PATH?', err);
            logStream.write(`ERROR: Failed to start Python process: ${err.message}\n`);
            logStream.end();
        });

        pythonProcess.stdout.pipe(logStream);
        pythonProcess.stderr.pipe(logStream);

        pythonProcess.stdout.on('data', (data) => {
            stdoutData += data.toString();
        });

        pythonProcess.stderr.on('data', (data) => {
            stderrData += data.toString();
        });

        pythonProcess.on('close', (code) => {
            isScanning = false;
            lastScanDuration = Math.round((Date.now() - scanStartTime) / 1000);

            console.log(`Scanner finished with code ${code}. Log saved to ${logFilename}`);
            logStream.end();
        });

        return res.json({
            message: 'Scanner started',
            pid: pythonProcess.pid,
            logFile: logFilename,
        });
    } catch (error) {
        console.error('Server error triggering scan:', error);
        return res.status(500).json({ message: 'Server error triggering scan', error: error.message });
    }
});


// trigger python email scanner
router.post('/emailScan', async (req, res) => {
    try {
        if (isScanning) {
            return res.status(400).json({ message: 'Already scanning' });
        }

        isScanning = true;
        scanStartTime = Date.now();
        lastScanDuration = null;
        lastStatusCheckTime = null;

        const { dryRun, noEnrich } = req.body;
        const args = ['-u', 'scripts/job_search_email.py'];

        if (dryRun) args.push('--dry-run');
        if (noEnrich) args.push('--no-enrich');

        const rootDir = path.join(__dirname, '../../');
        const logsDir = path.join(rootDir, 'logs');

        if (!fs.existsSync(logsDir)) {
            fs.mkdirSync(logsDir, { recursive: true });
        }

        archiveOldEmailScanLogs(logsDir, rootDir);

        const timestampStr = getFormattedTimestamp();
        const logFilename = `${timestampStr}_email_scan.log`;
        const logFilePath = path.join(logsDir, logFilename);
        const logStream = fs.createWriteStream(logFilePath, { flags: 'a' });

        currentLogFile = logFilePath;

        const pythonProcess = spawn('python3', args, {
            cwd: rootDir,
        });

        let stdoutData = '';
        let stderrData = '';

        pythonProcess.on('error', (err) => {
            console.error('Failed to start Python subprocess. Is Python installed and in your PATH?', err);
            logStream.write(`ERROR: Failed to start Python process: ${err.message}\n`);
            logStream.end();
        });

        pythonProcess.stdout.pipe(logStream);
        pythonProcess.stderr.pipe(logStream);

        pythonProcess.stdout.on('data', (data) => {
            stdoutData += data.toString();
        });

        pythonProcess.stderr.on('data', (data) => {
            stderrData += data.toString();
        });

        pythonProcess.on('close', (code) => {
            isScanning = false;
            lastScanDuration = Math.round((Date.now() - scanStartTime) / 1000);

            console.log(`Scanner finished with code ${code}. Log saved to ${logFilename}`);
            logStream.end();
        });

        return res.json({
            message: 'Scanner started',
            pid: pythonProcess.pid,
            logFile: logFilename,
        });
    } catch (error) {
        console.error('Server error triggering scan:', error);
        return res.status(500).json({ message: 'Server error triggering scan', error: error.message });
    }
});


// PATCH update job (supports single or batch update via ?batch=true)
router.patch('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { batch, company, title } = req.query;

        if (batch === 'true' && company && title) {
            const decodedCompany = decodeURIComponent(company);
            const decodedTitle = decodeURIComponent(title);

            const result = await Job.updateMany(
                {
                    company: { $regex: new RegExp(`^${decodedCompany}$`, 'i') },
                    title: { $regex: new RegExp(`^${decodedTitle}$`, 'i') },
                },
                { $set: req.body }
            );

            return res.json({
                message: 'Batch updated successfully',
                modifiedCount: result.modifiedCount,
            });
        }

        const updatedJob = await Job.findByIdAndUpdate(
            id,
            { $set: req.body },
            { new: true, runValidators: true }
        );

        if (!updatedJob) {
            return res.status(404).json({ message: 'Job not found' });
        }

        res.json({
            message: 'Job updated successfully',
            job: updatedJob,
            modifiedCount: 1,
        });
    } catch (error) {
        console.error('Error updating job:', error);
        res.status(500).json({ message: 'Error updating job', error: error.message });
    }
});


// DELETE (soft delete) single listing (?scope=single) or all matching company + title (?scope=series)
router.delete('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { scope = 'series', company, title } = req.query;

        if (scope === 'single') {
            const deletedJob = await Job.findByIdAndUpdate(
                id,
                { deleted: true },
                { new: true }
            );

            if (!deletedJob) {
                return res.status(404).json({ message: 'Job not found' });
            }

            return res.json({
                message: 'Job deleted successfully',
                modifiedCount: 1,
            });
        }

        if (!company || !title) {
            return res.status(400).json({ message: 'Company and title parameters are required for series delete' });
        }

        const decodedCompany = decodeURIComponent(company).trim();
        const decodedTitle = decodeURIComponent(title).trim();

        const result = await Job.updateMany(
            {
                company: { $regex: new RegExp(`^${decodedCompany}$`, 'i') },
                title: { $regex: new RegExp(`^${decodedTitle}$`, 'i') },
                status: { $ne: 'Applied' },
            },
            { deleted: true }
        );

        res.json({
            message: 'Jobs deleted successfully',
            modifiedCount: result.modifiedCount,
        });
    } catch (error) {
        res.status(500).json({ message: 'Error deleting jobs', error: error.message });
    }
});


// POST restore deleted job
router.post('/:id/undo', async (req, res) => {
    try {
        const { id } = req.params;
        const restoredJob = await Job.findByIdAndUpdate(
            id,
            { deleted: false },
            { returnDocument: 'after' }
        );

        if (!restoredJob) {
            return res.status(404).json({ message: 'Job not found' });
        }

        res.json({ message: 'Job restored successfully', job: restoredJob });
    } catch (error) {
        res.status(500).json({ message: 'Error restoring job', error });
    }
});

module.exports = router;