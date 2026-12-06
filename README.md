# WUfix Frontend Prototype

Responsive frontend prototype for **WUfix: Campus Maintenance and Service Request Management System**.

## Technology
- HTML5, CSS3, JavaScript ES modules (ES6+)
- Bootstrap 5.3
- Bootstrap Icons
- Mock data with a PHP/MySQL-ready API adapter

## Run locally
Because this project uses JavaScript ES modules, serve the folder through a local web server (do not open `index.html` directly).

For example, with VS Code install **Live Server**, right-click `index.html`, then choose **Open with Live Server**.

Or use Python:
```bash
python -m http.server 5500
```
Then open `http://localhost:5500`.

## Demo access
Choose a role on the login page:
- Student
- Staff
- Administrator
- Technician
- Management

No real password is required in demo mode.

## Main structure
```text
WUfix-frontend/
├── index.html
├── README.md
└── assets/
    ├── css/styles.css
    └── js/
        ├── app.js
        ├── api.js
        ├── auth.js
        ├── mock-data.js
        └── modules/
            ├── ui.js
            └── views.js
```

## PHP integration
All data access is centralized in `assets/js/api.js`. It currently uses in-memory mock data (`USE_MOCK_DATA = true`). When PHP endpoints are ready:
1. Set `USE_MOCK_DATA = false`.
2. Implement the documented `/api/*.php` endpoints.
3. Match the JSON field names used in `mock-data.js` and the views.
4. Implement secure PHP session authentication and authorization on every protected endpoint.
5. Validate all inputs and uploaded files server-side; enforce upload limits, MIME checks, safe filenames, and access controls.
6. For file uploads, send `FormData` and let the browser set the multipart boundary.

## Important prototype limitations
- This is a frontend prototype, not a production authentication system.
- Demo role switching is only for UI testing. Never trust a role supplied by the browser.
- CSV preview is client-side. For production, validate imported data again in PHP.
- The file inputs support camera capture where the browser/device permits it and gallery selection. Browser support varies.
- The demo data is in memory and resets when the page is refreshed.
- The current CSV parser is intentionally lightweight; use a robust CSV parser or server-side import for production. Profile photo updates are stored only in the current demo session and must be uploaded securely to PHP in production.
- The Management interface is read-only in navigation; PHP must enforce read-only permissions server-side.

## Latest UI refinements

- Profile photos are rendered as circular thumbnails in the shared sidebar and top navigation for every role. The selected photo remains in the current demo session.
- The **Take photo** action opens an in-app live camera preview using the browser MediaDevices API. Camera access requires browser permission and a secure context (HTTPS or localhost). If camera access is unavailable, the interface offers the device file picker as a fallback.
- Dashboard activity feeds can be filtered by request status; each activity entry opens its request details, and Refresh reloads the current activity data.
- Authenticated role workspaces and the authentication screens include responsive footer areas. Social links currently point to the general platform websites; replace them with Wallaga University / WUfix's verified official social profile URLs and set the official contact email before production.
- Typography uses responsive sizing on smaller screens to improve readability.

This remains a frontend demonstration with mock data. Profile photo persistence and notifications will need server-side storage and authenticated API handling when the PHP/MySQL backend is integrated.
