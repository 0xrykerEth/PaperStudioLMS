# PaperTree LMS

A white-label learning platform for coaching institutes and schools. Roles: **student, parent, teacher, principal**.
Stack: React (Vite) + Express + MongoDB. One codebase; each institute is its own deployment with its own database and branding.

```
client/   React app (Vite, React Router, TanStack Query)
server/   Express API (Mongoose, JWT in an httpOnly cookie)
```

## Run it locally

1. Install **Node 18+** and either **MongoDB Community Server** locally or a free **MongoDB Atlas** cluster.
2. In the project folder:
   ```bash
   npm install
   ```
3. Check `server/.env` (copied from `server/.env.example`). Set `MONGO_URI` to your database and change `JWT_SECRET`.
4. Load demo data, then start both apps:
   ```bash
   npm run seed
   npm run dev
   ```
5. Open http://localhost:5173 and sign in. Password for every demo account is `password123`:

   | Role | Email |
   |---|---|
   | Principal | principal@demo.school |
   | Teacher | mehta@demo.school |
   | Student | aarav@demo.school |
   | Parent | parent.aarav@demo.school |

## Starting a real institute (no demo data)

`npm run seed` fills the database with a demo school. For a real institute, start empty instead:

```bash
npm run setup
```

It asks for the principal's name, email and password, **deletes everything in the database in `MONGO_URI`**
(after you type the database name to confirm), and creates only the principal's account.
The principal then sets up, in this order: **Classes & subjects → Teachers → Students → Routine**.

## Hosting on your own computer (local network)

Runs the built app on one port so anyone on the same Wi-Fi / school network can use it.

1. In `server/.env` set:
   ```
   NODE_ENV=production
   COOKIE_SECURE=false        # needed because the network uses http://, not https://
   PORT=5000
   ```
   (Use a long random `JWT_SECRET` too.)
2. From the project folder: `npm run serve` (builds the React app, then starts the server).
3. On this computer open http://localhost:5000. On other devices open `http://<this computer's IP>:5000`
   (find the IP with `ipconfig` → "IPv4 Address", e.g. `http://192.168.1.20:5000`).
4. If Windows Firewall asks, allow Node.js on **Private networks**.

The computer must stay on and awake while people use it. Switch `NODE_ENV` back to `development`
when you go back to `npm run dev`.

## Hosting online (Render + MongoDB Atlas)

1. **Database:** in MongoDB Atlas → Security → Network Access → *Allow access from anywhere* (0.0.0.0/0),
   because Render's IP addresses change. Use a strong database-user password.
2. **Code on GitHub:** push this folder to a (private) GitHub repository. `.env` files are never committed.
3. **Render:** New → Blueprint → choose the repo. It reads `render.yaml`; fill in `MONGO_URI`
   (e.g. `…mongodb.net/papertree_sunrise`) and `INSTITUTE_NAME`. Render builds and gives you an `https://….onrender.com` link.
4. **First principal:** on your computer, temporarily point `server/.env` `MONGO_URI` at the same database,
   run `npm run setup`, then point it back.
5. **Own domain (optional):** Render → the service → Settings → Custom Domains (e.g. `sunrise.yourdomain.com`).

Free Render services sleep after 15 minutes without visitors and take about a minute to wake;
a paid instance stays on. Each new institute = deploy the blueprint again with its own database name and branding.

## Hosting on Vercel (alternative to Render)

`vercel.json` deploys the repo as one Vercel project with two services:
`client` (the Vite app, serves every page) and `server` (Express, receives `/api/...`). Same domain, so login cookies just work.

1. Import the GitHub repo at vercel.com/new (keep the root directory as the repo root).
2. Project → Settings → Environment Variables: `MONGO_URI`, `JWT_SECRET`, `INSTITUTE_TIMEZONE` (not `TZ`, which Vercel reserves),
   `INSTITUTE_NAME`, and optionally `INSTITUTE_TAGLINE`, `PRIMARY_COLOR`, `ACCENT_COLOR`, `LOGO_URL`.
3. Atlas → Network Access must allow Vercel (0.0.0.0/0 with a strong database password).
4. Test locally with `vercel dev` from the repo root.

Note: the login attempt limiter is kept in memory, so on Vercel each running instance counts separately.

## White-labelling a new institute

Everything that differs per institute is in `server/.env`:

```
MONGO_URI=mongodb+srv://.../papertree_sunrise   # one database per institute
INSTITUTE_NAME=Sunrise Academy
INSTITUTE_TAGLINE=Learning portal
PRIMARY_COLOR=#0a7d5a
ACCENT_COLOR=#13a374
LOGO_URL=https://.../logo.png
```

The client loads these from `GET /api/config` on startup, so the same build works for every institute.
In production (`NODE_ENV=production`) the Express server also serves `client/dist`, so each institute is a single deployment:

```bash
npm run build      # builds client/dist
npm start          # serves API + app on PORT
```

## Where things live

| What | Where |
|---|---|
| Database schemas | `server/src/models/` |
| Routine rules (periods, double-booking, who teaches whom) | `server/src/services/routine.js`, `server/src/routes/principal/routine.js` |
| How a teacher gets a class | The principal's **Routine**: putting a teacher in a class's timetable lets them see that class's students (`TeachingAssignment`, kept in sync by `services/routine.js`) |
| Attendance rules (whose periods, 7-day window) | `server/src/routes/teacherAttendance.js` |
| Online tests: scoring, timing, what students may see | `server/src/services/cbt.js`, `server/src/routes/studentTests.js` |
| Who can see whose data | `server/src/middleware/access.js` (every student-data route must use it) |
| Login / logout / me | `server/src/routes/auth.js` |
| Sidebar items per role | `client/src/navigation.js` |
| Routes per role | `client/src/App.jsx` |
| Student dashboard cards | `client/src/components/dashboard/` (all driven by props; parents see the same pages via `hooks/useViewedStudent.jsx`) |
| Student & parent portal data | `server/src/routes/students.js` (+ calculations in `services/studentPortal.js`) |

## Build phases
1. ~~Foundation: client/server split, models, login, roles, branding, seed data~~ ✅
2. ~~Principal: teachers (logins + subjects), classes & sections, subjects, students, weekly routine, teacher attendance. Teacher: my classes + their students, my routine~~ ✅
3. ~~Teacher: mark attendance for each of their periods (Present / Absent / Late / Leave, editable for 7 days)~~ ✅
4. ~~Assignments: teachers share links with title, assign date and due date for their own class + subject; students and parents see them~~ ✅
5. ~~Syllabus: teachers build chapters per class + subject with status, important topics, study links and embedded YouTube videos; students follow along~~ ✅
6. ~~Student & parent portal on real data: dashboard, schedule, attendance (month + by subject), assignments, syllabus~~ ✅
7. ~~Online tests (CBT): MCQ with one or more correct answers, open/close window + time limit, autosave, auto-submit, results after close, teacher results page~~ ✅
8. Principal: view any student's full record (attendance, assignments, syllabus)
9. Deployment script for new institutes
