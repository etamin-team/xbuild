# Repository Guidelines

## Project Structure & Module Organization

This repository contains a React frontend and an Express/Mongoose backend:

- `frontend/src/` — React 19 application, routes, shared components, Zustand stores, and feature modules.
- `frontend/src/features/` — domain-oriented page implementations such as projects, apartments, sales, dashboard, and CRM tasks.
- `frontend/src/components/` — reusable layout and UI primitives.
- `frontend/public/` and `frontend/src/assets/` — static images, fonts, workers, and other browser assets.
- `backend/src/` — API routes, Mongoose models, middleware, services, sockets, and configuration.
- `deploy/` — deployment scripts and operational documentation.

Keep new frontend work close to its domain; place reusable behavior in `components`, `hooks`, `utils`, or `features` rather than expanding large page files.

## Build, Test, and Development Commands

Run commands from the relevant package directory:

```bash
cd frontend && npm run dev       # Start Rsbuild dev server on port 3000
cd frontend && npm run build     # Create a production frontend build
cd frontend && npm run preview   # Preview the production build
cd backend && npm run dev        # Start the API with nodemon
cd backend && npm start          # Start the API with Node
```

There is currently no configured frontend test or lint script. Run `npm run build` before submitting frontend changes and manually verify affected routes.

## Coding Style & Naming Conventions

Use two-space indentation, semicolons, single quotes in JavaScript/JSX, and functional React components. Name components in PascalCase (`ProjectDetailPage.jsx`), hooks with `use` prefixes, and utilities in camelCase. Prefer existing Tailwind utilities and shared primitives (`Button`, `Input`, `Modal`, `PageWrapper`) before adding new patterns. Keep API and domain constants near their feature.

## Testing Guidelines

No automated test framework or coverage threshold is currently defined. For changes involving API behavior, exercise the relevant route and authenticated flow locally; for UI changes, verify desktop and mobile layouts and the affected loading, empty, error, and permission states.

## Commit & Pull Request Guidelines

Recent commits use concise Conventional Commit-style subjects, for example `feat(landing): ...` and `fix(landing): ...`. Use `feat`, `fix`, `refactor`, or `docs` with an optional scope. Pull requests should explain the user-visible change, list validation commands, link the related issue when applicable, and include screenshots for visual changes.

## Security & Configuration

Keep secrets in environment variables; do not commit credentials, production data, or generated uploads. Review tenant/role middleware when changing protected API routes, and preserve the frontend proxy paths for `/api`, `/socket.io`, and `/uploads`.
