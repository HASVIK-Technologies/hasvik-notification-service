> Historical migration notes. For current version see NOTIFICATION-DELIVERY.md.

# Shared migration
Install the shared tarball first: `npm install ../hasvik-shared-services/hasvik-technologies-shared-services-0.1.0.tgz` (adjust path). This regenerates package-lock.json. Alternatively publish 0.1.0 and run npm install with registry credentials. Restore your original .env privately; .env.example contains names only, not defaults. Run npm run build and npm test. Existing lockfile is pre-migration and must be refreshed.
