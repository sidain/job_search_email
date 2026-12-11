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
        const currentDate= new Date();
        const oneMonthAgo = new Date();
        oneMonthAgo.setMonth(currentDate.getMonth() - 1);

        const jobs = await Job.find({ 
            deleted: { $ne: true },

            last_updated: { 
                $gte: oneMonthAgo,
                $lte: currentDate
            },
        }).sort({ last_updated: -1 });


        const appliedDocs = await Job.find({ 
            status: 'Applied', 
        }, 'company');

        // const appliedCompanies = Job.find({ status: 'Applied' });
        const appliedCompanies = new Set(
            appliedDocs.map(doc => doc.company ? doc.company.trim().toLowerCase() : '').filter(Boolean)
        );

        // Count duplicates across the returned `jobs` based on title + company
        const duplicateCounts = new Map();
        jobs.forEach(job => {
            const titleKey = job.title ? job.title.trim().toLowerCase() : '';
            const companyKey = job.company ? job.company.trim().toLowerCase() : '';
            const key = `${titleKey}|||${companyKey}`;
            duplicateCounts.set(key, (duplicateCounts.get(key) || 0) + 1);
        });

        // 3. Map over the jobs and attach the computed 'appliedBefore' flag
        const jobsWithFlag = jobs.map(job => {
            const titleNormalized = job.title ? job.title.trim().toLowerCase() : '';
            const companyNormalized = job.company ? job.company.trim().toLowerCase() : '';
            const hasAppliedBefore = appliedCompanies.has(companyNormalized) && job.status !== 'Applied';
            const dupCount = duplicateCounts.get(`${titleNormalized}|||${companyNormalized}`) || 1;

            return {
                ...job.toObject(),
                appliedBefore: hasAppliedBefore,
                duplicateCount: dupCount,
            };
        });


        res.json(jobsWithFlag);

    } catch (error) {
        console.error('Error fetching jobs:', error);
        res.status(500).json({ message: 'Error fetching jobs', error });
    }
});


// GET scanner status
router.get('/emailScan/status', async (req, res) => {
    let lastLine = null;

    const resolvedLogFile = resolveLogFilePath(currentLogFile);

    const  now = Date.now();
    const durationSinceLastCheck = lastStatusCheckTime
        ? Number(((now - lastStatusCheckTime) / 1000).toFixed(2)) // seconds since last check
        : null;

    lastStatusCheckTime = now;

    if (resolvedLogFile) {
        try {
            const fileContent = fs.readFileSync(resolvedLogFile, 'utf8');
            const lines = fileContent
                .replace(/\r(?!\n)/g, '\n')
                .split(/\r?\n/)
                .map(line => line.trim())
                .filter(Boolean);

            if (lines.length > 0) {
                lastLine = lines[lines.length - 1];
            }
        } catch (err) {
            console.error('Error reading log file for status:', err);
        }
    }


    // if (currentLogFile && fs.existsSync(currentLogFile)) {
    //     try {
    //         const fileContent = fs.readFileSync(currentLogFile, 'utf8');
    //         const lines = fileContent.split(/\r?\n/).filter(line => line.trim() !== '');
    //         if (lines.length > 0) {
    //             lastLine = lines[lines.length - 1];
    //         }
    //     } catch (err) {
    //         console.error('Error reading log file for status:', err);
    //     }
    // }

    if (currentLogFile && fs.existsSync(currentLogFile)) {
        try {
            const fileContent = fs.readFileSync(currentLogFile, 'utf8');
            // Normalize lone \r progress updates to newlines as well
            const lines = fileContent
                .replace(/\r(?!\n)/g, '\n')
                .split(/\r?\n/)
                .map(line => line.trim())
                .filter(Boolean);

            console.log('[status debug]', {
                currentLogFile,
                bytes: Buffer.byteLength(fileContent, 'utf8'),
                lineCount: lines.length,
                lastLine: lines[lines.length - 1] ?? null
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
        lastStatusCheckTime = null; // Fresh start for status delta timing

        const args = ['-u', 'scripts/job_applied_declined.py'];

        const { dryRun, noEnrich } = req.body;

        if (dryRun) args.push('--dry-run');
        if (noEnrich) args.push('--no-enrich');

        const rootDir = path.join(__dirname, '../../');
        const logsDir = path.join(rootDir, 'logs');
        const logFile = path.join(logsDir, 'job_applied_email.log');

        if (!fs.existsSync(logsDir)) {
            fs.mkdirSync(logsDir, { recursive: true });
        }

        archiveOldEmailScanLogs(logsDir, rootDir);

        const timestampStr = getFormattedTimestamp();
        const logFilename = `${timestampStr}_email_applied_scan.log`;
        const logFilePath = path.join(logsDir, logFilename);
        const logStream = fs.createWriteStream(logFilePath, { flags: 'a' });

        currentLogFile = logFilePath; // Store it so status can read it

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

        // Pipe Python stdout and stderr directly into our log file stream
        pythonProcess.stdout.pipe(logStream);
        pythonProcess.stderr.pipe(logStream);

        pythonProcess.stdout.on('data', data => { 
            stdoutData += data.toString(); 
        });

        pythonProcess.stderr.on('data', data => { 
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
            logFile: logFilename
        });
        
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: 'Server error triggering applied scan', error: err.message });
    };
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
        const args = ['-u','scripts/ats_job_ingester.py'];

        if (dryRun) args.push('--dry-run');
        if (noEnrich) args.push('--no-enrich');

        const rootDir = path.join(__dirname, '../../');
        const logsDir = path.join(rootDir, 'logs');

        if (!fs.existsSync(logsDir)) {
            fs.mkdirSync(logsDir, { recursive: true });
        }

        // Move older log files to archives/logs/<subfolder> before generating new log
        archiveOldEmailScanLogs(logsDir, rootDir);

        const timestampStr = getFormattedTimestamp();
        const logFilename = `${timestampStr}_email_scan.log`;
        const logFilePath = path.join(logsDir, logFilename);
        const logStream = fs.createWriteStream(logFilePath, { flags: 'a' });

        currentLogFile = logFilePath; // Store it so status can read it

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

        // Pipe Python stdout and stderr directly into our log file stream
        pythonProcess.stdout.pipe(logStream);
        pythonProcess.stderr.pipe(logStream);

        pythonProcess.stdout.on('data', data => { 
            stdoutData += data.toString(); 
        });

        pythonProcess.stderr.on('data', data => { 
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
            logFile: logFilename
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
        const args = ['-u','scripts/job_search_email.py'];

        if (dryRun) args.push('--dry-run');
        if (noEnrich) args.push('--no-enrich');

        const rootDir = path.join(__dirname, '../../');
        const logsDir = path.join(rootDir, 'logs');

        if (!fs.existsSync(logsDir)) {
            fs.mkdirSync(logsDir, { recursive: true });
        }

        // Move older log files to archives/logs/<subfolder> before generating new log
        archiveOldEmailScanLogs(logsDir, rootDir);

        const timestampStr = getFormattedTimestamp();
        const logFilename = `${timestampStr}_email_scan.log`;
        const logFilePath = path.join(logsDir, logFilename);
        const logStream = fs.createWriteStream(logFilePath, { flags: 'a' });

        currentLogFile = logFilePath; // Store it so status can read it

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

        // Pipe Python stdout and stderr directly into our log file stream
        pythonProcess.stdout.pipe(logStream);
        pythonProcess.stderr.pipe(logStream);

        pythonProcess.stdout.on('data', data => { 
            stdoutData += data.toString(); 
        });

        pythonProcess.stderr.on('data', data => { 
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
            logFile: logFilename
        });

    } catch (error) {
        console.error('Server error triggering scan:', error);
        return res.status(500).json({ message: 'Server error triggering scan', error: error.message });
    }
});


// PATCH update job (supports single or batch update via ?batch=true)
// PATCH update job by ID
// PATCH update job (supports single or batch update via ?batch=true)
// router.patch('/:id', async (req, res) => {
//     try {
//         const { id } = req.params;
//         const { batch, company, title } = req.query;

//         // If batch is requested, update all documents matching company and title
//         if (batch === 'true' && company && title) {
//             const decodedCompany = decodeURIComponent(company);
//             const decodedTitle = decodeURIComponent(title);

//             const result = await Job.updateMany(
//                 { 
//                     company: { $regex: new RegExp(`^${decodedCompany}$`, 'i') }, 
//                     title: { $regex: new RegExp(`^${decodedTitle}$`, 'i') } 
//                 }, 
//                 { $set: req.body }
//             );

//             return res.json({ 
//                 message: 'Batch updated successfully', 
//                 modifiedCount: result.modifiedCount 
//             });
//         }

//         // Standard single-item update
//         const updatedJob = await Job.findByIdAndUpdate(
//             id, 
//             { $set: req.body }, 
//             { new: true, runValidators: true }
//         );

//         if (!updatedJob) {
//             return res.status(404).json({ message: 'Job not found' });
//         }

//         res.json({ message: 'Job updated successfully', job: updatedJob });
//     } catch (error) {
//         console.error('Error updating job:', error);
//         res.status(500).json({ message: 'Error updating job', error: error.message });
//     }
// });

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


// DELETE (soft delete) all jobs with matching company and title
// router.delete('/:id', async (req, res) => {
//     try {
//         const { company, title } = req.query;

//         if (!company || !title) {
//             return res.status(400).json({ message: 'Company and title parameters are required' });
//         }

//         const result = await Job.updateMany(
//             { 
//                 company: decodeURIComponent(company), 
//                 title: decodeURIComponent(title) 
//             }, 
//             { deleted: true }
//         );

//         res.json({ 
//             message: 'Jobs deleted successfully', 
//             modifiedCount: result.modifiedCount 
//         });
//     } catch (error) {
//         res.status(500).json({ message: 'Error deleting jobs', error: error.message });
//     }
// });

// DELETE (soft delete) single listing (?scope=single) or all matching company + title (?scope=series)
// router.delete('/:id', async (req, res) => {
//     try {
//         const { id } = req.params;
//         const { scope = 'series', company, title } = req.query;

//         if (scope === 'single') {
//             const deletedJob = await Job.findByIdAndUpdate(
//                 id,
//                 { deleted: true },
//                 { new: true }
//             );

//             if (!deletedJob) {
//                 return res.status(404).json({ message: 'Job not found' });
//             }

//             return res.json({
//                 message: 'Job deleted successfully',
//                 modifiedCount: 1,
//             });
//         }

//         if (!company || !title) {
//             return res.status(400).json({ message: 'Company and title parameters are required for series delete' });
//         }

//         const result = await Job.updateMany(
//             {
//                 company: decodeURIComponent(company),
//                 title: decodeURIComponent(title),
//             },
//             { deleted: true }
//         );

//         res.json({
//             message: 'Jobs deleted successfully',
//             modifiedCount: result.modifiedCount,
//         });
//     } catch (error) {
//         res.status(500).json({ message: 'Error deleting jobs', error: error.message });
//     }
// });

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