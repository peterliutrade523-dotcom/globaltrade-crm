# GlobalTrade CRM - Local-first build

## Run locally (Windows)
1. Install Node.js LTS if it is not installed.
2. Open this folder in Cursor.
3. Open Terminal and run `npm install` (only needed if dependencies are not present).
4. Run `npm run dev`.
5. Open the Vite Local URL shown in Terminal (usually http://localhost:5173).

## Local data protection
- Primary browser storage: IndexedDB.
- Compatibility mirror / migration source: localStorage.
- Use the top-right **数据备份** button to export a complete JSON backup.
- Use **恢复备份** to restore a previously exported JSON backup. Restore replaces the current local dataset; export a backup first.

## Important limitations of local mode
- Data remains on this computer and in this browser profile; it does not sync to another computer.
- Browser-local account switching and passwords are for local workflow demonstration only. They are not secure authentication and cannot enforce real multi-user isolation.
- To deploy for a team on a server, connect a backend database and server-side authorization (for example Supabase/Firebase) and migrate the local data.
- Keep regular external JSON backups. IndexedDB is more suitable for larger browser datasets than localStorage, but it is not a substitute for an independent backup.

## Existing business behavior
The existing customer fields, scoring dimensions, seven follow-up stages, seven lead sources, follow-up history, transfer workflow, and Excel workflow are retained in this local-first iteration. Exact company/email/phone/website matches are checked when manually saving a customer.
