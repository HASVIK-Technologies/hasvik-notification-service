> Historical migration notes. For current version see NOTIFICATION-DELIVERY.md.

# Notification MongoDB migration v0.2.0

Requires published Shared Services 0.2.0 with the previously supplied mongo folder. Back up local changes. Delete src/mongo before extracting this overlay at project root. Merge tsconfig.json if locally customized. Run npm install @hasvik-technologies/shared-services@0.2.0 --save-exact (refreshes lockfile), npm run build, npm run start:dev. Existing .env remains unchanged.

NotificationStatus remains local, including RETRY_PENDING. Schemas and indexes unchanged except imports. Model registration uses injected default connection. Automatic connection, model init and shutdown retained for standalone Nest process. No build or runtime tests executed here. Vercel lifecycle/cron limitations are unchanged.
