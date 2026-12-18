# ADAR Backend Implementation TODO

## Phase 1: Backend Setup & Auth (Completed)

- [x] Update package.json with new dependencies (express, jsonwebtoken, cors) and "start" script.
- [x] Install new dependencies via npm install.
- [x] Create server.js: Set up Express app, connect DB, add middleware (CORS, JSON, auth), mount backup routes.
- [x] Create middlewares/auth.js: Implement site-specific API key authentication (checks registered sites), with global API key and JWT fallback.
- [x] Create controller/backupController.js: Controllers for backup operations (create, list, delete, auto trigger).
- [x] Create routes/backupRoutes.js: Define routes for backups, protected by auth middleware.
- [x] Test Phase 1: Server starts without ESM error, manual backups work, auto backup trigger added for testing.

## Fixed ESM Import Error in db.js

- [x] Converted backend/connections/db.js from CommonJS to ESM syntax (updated import/export for mongoose and connectDB function).
- [x] Tested with Postman: Server starts without import error and connects to MongoDB successfully.

## Automatic Daily Backup System

- [x] Add node-cron dependency to package.json and install.
- [x] Create services/autoBackup.js: runAutoBackup function to zip backend/test_site, upload to Cloudinary, log URLs.
- [x] Create services/scheduler.js: Cron job to run backup daily at 00:00.
- [x] Integrate scheduler into server.js to start on server launch.
- [x] Add POST /api/backups/auto endpoint for manual testing with Postman.
- [ ] Test automatic backup: Use Postman to POST /api/backups/auto and verify ZIP creation, Cloudinary upload, and logging.

## Client Management System

- [x] Create models/Client.js: Mongoose schema for Client with name, domain, baseUrl, apiKeyHash, status, lastSync, timestamps.
- [x] Create utils/generateApiKey.js: Function to generate random 32-char hex API key using crypto.
- [x] Create controller/clientController.js: Functions for createClient, getClients, callClientApi, revokeClientKey.
- [x] Create routes/clientRoutes.js: Routes for POST /create, GET /, POST /call, PUT /revoke/:clientId.
- [x] Update server.js: Import clientRoutes and mount at /api/clients.
- [ ] Test client endpoints: Verify creation, fetching, API calling, and revocation work correctly.

## Future Phases
- Phase 2: Add LogService, RestoreService, AutoHealService, etc.
- Phase 3: AI/ML Anomaly Detection.
- Phase 4: Client Plugin Outline.
- Phase 5: Admin Dashboard.

Last Updated: Added client management system.
