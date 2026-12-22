# GymPro

[![CI](https://github.com/Neelparmar13/gympro/actions/workflows/ci.yml/badge.svg)](https://github.com/Neelparmar13/gympro/actions/workflows/ci.yml)

A gym management system for a single gym, with three roles (admin, trainer, member), online payments, and an ML + AI layer: churn prediction, crowd forecasting and member segments for the owner, a read-only chat assistant for each role, and AI calorie scanning from a meal photo for members.

**MERN** (MongoDB, Express, React, Node) **+ a Python ML microservice** (Flask, scikit-learn) **+ Gemini assistants** (tool calling and vision) · Razorpay payments · deployed on Vercel and Render.

## Live demo

| | |
|---|---|
| App | `https://gympro-ochre.vercel.app` |
| API health check | `https://gympro-api-c7t5.onrender.com/api/health` |

The backend runs on a free Render instance, so the first request after a quiet period can take 30 to 60 seconds while it wakes up.

<!--
Demo logins (add the ones that exist in your deployed database):
| Admin   | <email> / <password> |
| Trainer | <email> / <password> |
| Member  | <email> / <password> |
-->

## What it does

**Admin (gym owner)**
- Members, trainers, plans, manual payments (cash / UPI / card), PDF receipts, CSV attendance import
- Dashboard, expenses, profit and finance trend, downloadable Excel / PDF reports (finance, members, attendance)
- Enquiry-to-member funnel, announcements, expiry reminder emails
- **Churn risk** list with plain-English reasons, rupees at risk, a what-if simulator, and outreach tracking
- **Peak-hour crowd forecast** and **member segments** (K-means)
- **AI model lab**: shows how good the churn model really is (see below)
- **Ask your gym**: a chat assistant that answers questions from the gym's own data

**Trainer**
- Own members, a priority inbox of members who need attention, workout plans
- **Workout templates**: browse ready-made and your own templates (filter by goal, level, days per week, gym or home), give one to a member in a click, or copy and edit it
- Reviews AI-drafted lift suggestions and meal plans before members see them (approve, edit or reject)
- Progress panel per member: lift strength trend, weekly volume, visit calendar
- **Pulse for trainers**: a floating assistant that only sees the members assigned to that trainer (who needs attention, whose plan ends soon, what is waiting for approval)

**Member**
- Online plan renewal with Razorpay, payment history and receipts
- Workout plan and logging, personal-record celebration, progress charts, muscle map, weight forecast
- **Nova**, the AI coach: a weekly review worked out from your own visits and workout logs
- Meal plan with calorie and macro targets, and **Meal photo**: take a photo of your plate, AI recognises the food, you correct it and save it to today's log
- **Pulse**: an assistant that can only see that member's own data
- Profile page with streaks, visits, badges, membership card and trainer card; live gym crowd; own attendance and insights

All three roles have a floating assistant button on every page, saved chat history, and a sidebar that can be collapsed.

## The ML and AI part

| Feature | How it works |
|---|---|
| **Churn prediction** | Logistic regression on 7 behaviour features (visit recency, visits in the last 30 days, visit drop, days to expiry, renewal delay, memberships so far, unpaid latest). The score is explained in plain English from each feature's contribution (weight × standardised value). Node multiplies risk by renewal value to rank members by expected rupee loss. |
| **What-if** | Re-scores the same model with changed inputs ("what if they came 8 times a month?" / "what if the unpaid plan were paid?"). Nothing is saved. |
| **Model lab** | An admin page that evaluates the churn model instead of asking you to trust it: a comparison with a no-ML "days since last visit" rule, a random forest and gradient boosting (hold-out metrics and 5-fold cross-validation), ROC curve, confusion matrix, a precision/recall threshold slider, calibration, a label-noise stress test and the learned weights. |
| **Crowd forecast** | Compares a weekday-and-hour average baseline against a random forest on a **time-based** hold-out (the last 2 weeks) and uses whichever has the lower MAE. |
| **Member segments** | K-means on 5 usage features over the last 8 weeks. k is chosen from 3, 4, 5 by silhouette score, then each group gets a plain-English name and a suggested action. |
| **Lift recommender** | Per exercise, backtests a trend model against "repeat last session" and keeps the better one. A trainer approves each suggestion. |
| **Meal planner** | Mifflin-St Jeor BMR, activity level taken from real visit frequency, goal-based calories and protein, then a search over an Indian food database for the combination that best matches each meal's targets. A trainer approves the plan. |
| **Meal photo** | A Gemini vision call only *recognises* the foods on the plate. When a dish is in the food table, its calories and macros come from the table, not from the model. An unknown dish keeps the AI's estimate, is labelled "estimate" and its confidence is capped. The member edits everything before saving, and totals are always recomputed on the server. Photos are shrunk in the browser, checked for type and size, and limited per member. |
| **Assistants (Gemini)** | Three tool-calling agents, all read-only: **Ask your gym** for the admin (8 tools), **Pulse** for members (9 tools, scoped to the logged-in member) and **Pulse** for trainers (4 tools, scoped to that trainer's assigned members, with no phone, email or payment data). The user is always taken from the JWT, never from the request body, and tool output is treated as data, not instructions. A persisted daily call budget, answer cache, per-user rate limits and a usage meter protect the free-tier quota. |
| **Chat history** | Conversations are saved per user and role (the 50 most recent), grouped by date and searchable. Every read and write is filtered by the logged-in user and role, and message count and length are limited. |

> **About the churn model's training data:** a new gym has no churn history, so the model is trained on synthetic data generated from documented behaviour rules plus noise (`ml/synthetic_data.py`). On the held-out split, logistic regression reaches a ROC-AUC of about 0.78 (5-fold CV about 0.77), against about 0.69 for the no-ML rule, 0.76 for a random forest and 0.77 for gradient boosting. It is used because it scores best of those and its weights explain each prediction. These scores measure how well a model recovers the rules, **not** real-world accuracy. The pipeline, features and explanations are real; to use it for real decisions, retrain on actual renewal outcomes. The model lab shows this openly, including how fast the AUC falls as label noise increases.

## Architecture

```mermaid
flowchart LR
  U["Browser<br/>React + Vite on Vercel"] -->|"REST + JWT"| API["Express API<br/>Render"]
  API --> DB[("MongoDB Atlas")]
  API -->|"churn, what-if, forecast, segments"| ML["Flask ML service<br/>scikit-learn"]
  API -->|"tool calling, vision"| G["Gemini API"]
  API -->|"create order"| RZP["Razorpay"]
  RZP -->|"payment.captured webhook"| API
  API -->|"receipts, reminders"| MAIL["Brevo email API"]
  UP["UptimeRobot"] -->|"daily job"| API
```

### How an online renewal stays safe

```mermaid
sequenceDiagram
  participant M as Member (browser)
  participant A as API
  participant R as Razorpay
  M->>A: POST /renewals/order (plan)
  A->>A: refuse if frozen or already renewed
  A->>R: create order (notes: memberId, planId)
  A-->>M: orderId
  M->>R: pays in Razorpay checkout
  M->>A: POST /renewals/verify (orderId, paymentId, signature)
  R->>A: POST /webhooks/razorpay (payment.captured)
  Note over A: Whichever arrives first wins.<br/>The plan comes from the order itself,<br/>and a unique index allows one payment per order.
  A->>R: fetch order (must be paid)
  A-->>M: plan activated, receipt emailed
```

- The browser path and the webhook path share one idempotent function, so a repeated verify call or a webhook retry never creates a second membership.
- If the member closes the tab after paying, the webhook still activates the plan.
- Renewing early starts the new plan the day after the current one ends.

## Tech stack

| Layer | Tools |
|---|---|
| Client | React 18, Vite, React Router, Axios, Recharts, react-markdown |
| API | Node.js, Express, Mongoose, JWT, bcrypt, helmet, express-rate-limit, PDFKit, ExcelJS |
| ML service | Python, Flask, scikit-learn, NumPy, joblib, gunicorn |
| AI | Google Gemini API (function calling and image understanding) |
| Payments | Razorpay (orders, signature verification, webhooks) |
| Email | Brevo transactional email API |
| Data | MongoDB Atlas |
| Hosting | Vercel (client), Render (API and ML service) |
| Quality | Jest + Supertest, pytest, GitHub Actions |

## Project structure

```
gympro/
├── client/            React app (pages per role, shared components)
├── server/
│   ├── controllers/   request handlers
│   ├── services/      business logic (renewals, churn features, assistants, mailer, meal planner...)
│   ├── models/        20 Mongoose models
│   ├── routes/        Express routers
│   ├── middleware/    auth (protect, authorize) and error handling
│   ├── seed/          admin, plans and sample data scripts
│   └── tests/         Jest tests (10 suites)
├── ml/                Flask service: train.py, app.py, forecast.py, segments.py, lab.py, test_app.py
└── .github/workflows/ CI
```

## Run it locally

You need Node 20+, Python 3.10+ and a MongoDB Atlas (or local MongoDB) connection string.

**1. ML service** (port 8000)

```bash
cd ml
python -m venv venv
venv\Scripts\activate          # macOS / Linux: source venv/bin/activate
pip install -r requirements.txt
python train.py                # creates model.pkl, prints the metrics
python app.py
```

**2. API** (port 5000)

```bash
cd server
npm install
# create server/.env, see the table below (MONGO_URI and JWT_SECRET are the only required ones)
npm run seed                   # admin account + 4 plans
npm run dev
```

**3. Client** (port 5173)

```bash
cd client
npm install
npm run dev                    # /api is proxied to http://localhost:5000
```

Open `http://localhost:5173`. The admin login comes from `ADMIN_EMAIL` and `ADMIN_PASSWORD` (defaults `admin@gympro.com` / `Admin@123`). **Change the password on any public deployment.**

### Sample data (optional)

Run in this order, with the ML service running for the last two:

```bash
npm run seed:sample       # 30 members with memberships, payments, attendance (login: firstname@gmail.com / 123456)
npm run seed:templates    # ready-made workout templates
npm run seed:workouts     # ~10 weeks of workout logs
npm run seed:expenses     # ~6 months of expenses
npm run seed:weights      # weigh-ins for a few members
npm run seed:diet         # diet profiles and meal plans
npm run seed:outreach     # past win-back attempts for the churn page
npm run seed:newmembers   # 10 recently joined members
```

### Environment variables

**Server** (`server/.env`)

| Variable | Purpose | Default |
|---|---|---|
| `MONGO_URI` | MongoDB connection string | required |
| `JWT_SECRET` | Signs login tokens | required |
| `JWT_EXPIRES_IN` | Token lifetime | `7d` |
| `PORT` | API port | `5000` |
| `CLIENT_URL` | Allowed CORS origin, and the base of links in emails | `http://localhost:5173` |
| `ML_URL` | Where the Flask service runs | `http://127.0.0.1:8000` |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Razorpay API keys | needed for online payments |
| `RAZORPAY_WEBHOOK_SECRET` | Secret you set on the Razorpay webhook | needed for the webhook |
| `GEMINI_API_KEY` | Gemini API key | needed for the assistants |
| `GEMINI_MODEL` | Gemini model name | `gemini-3.1-flash-lite` |
| `GEMINI_DAILY_LIMIT` | Max Gemini calls per day | `200` |
| `AI_CACHE_MINUTES` | How long repeated questions are answered from cache | `10` |
| `BREVO_API_KEY`, `MAIL_FROM`, `MAIL_FROM_NAME` | Transactional email | needed to send email |
| `MAIL_ALLOW` | Comma-separated allow-list; while set, mail to anyone else is blocked (safe for seeded sample members) | unset = send to everyone |
| `JOBS_KEY` | Secret for `GET /api/jobs/daily?key=...` | needed for the daily job |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Used by `npm run seed` | `admin@gympro.com` / `Admin@123` |

**Client** (`client/.env`, deployment only): `VITE_API_URL=https://<your-api>.onrender.com/api`

**ML service**: `PORT` (default `8000`).

## Tests and CI

```bash
cd server && npm test                      # Jest: 101 tests
cd ml && python train.py && pytest -q      # pytest: 16 tests
```

What is covered:
- **Payments:** the renewal flow is idempotent, browser and webhook racing produces exactly one membership, early renewal starts after the current plan, frozen or already-renewed members are refused before payment, unpaid or foreign orders are rejected.
- **Webhook:** signature checks, event filtering, retry behaviour.
- **Auth and abuse protection:** input validation, rate limits, spoofed `X-Forwarded-For`, security headers.
- **Data logic:** churn feature engineering (including a check that its keys match `ml/features.py`), date and membership maths, meal planner, answer cache, persisted AI counters.
- **Meal photo:** food-table numbers beat the model's numbers, unknown dishes stay labelled as estimates, absurd values are clamped, non-food photos give no items, uploads are checked for type and size.
- **ML service:** health, prediction ordering and explanations, what-if monotonicity, forecast and segmentation behaviour.

Not covered by automated tests: the chat history endpoints, the trainer assistant and the React pages (checked by hand).

GitHub Actions (`.github/workflows/ci.yml`) runs the server tests, the ML tests, and a production build of the client on every push and pull request.

## Deployment

| Part | Where | Notes |
|---|---|---|
| Client | Vercel | Set `VITE_API_URL`. `vercel.json` rewrites all routes to `index.html`. |
| API | Render (web service, root `server`) | Start command `npm start`. Add the environment variables above. |
| ML service | Render (web service, root `ml`) | Build `pip install -r requirements.txt && python train.py`, start `gunicorn app:app`. Set `ML_URL` on the API to its URL. |
| Database | MongoDB Atlas | Allow Render's IPs (or `0.0.0.0/0` for a demo). |
| Razorpay webhook | Razorpay Dashboard → Webhooks | URL `https://<your-api>/api/webhooks/razorpay`, event `payment.captured`, secret = `RAZORPAY_WEBHOOK_SECRET`. Test and live mode have separate webhooks. |
| Daily job | UptimeRobot | Monitor `https://<your-api>/api/jobs/daily?key=<JOBS_KEY>` every 5 to 30 minutes. It also keeps the free instance awake, and each membership still gets only one expiry email. |

## Security

- Passwords hashed with bcrypt; JWT checked on every request, including a live `isActive` check
- Role-based access (`protect`, `authorize`) on every route group; the Model Lab is admin-only
- helmet security headers, per-IP rate limits on login, register and password reset (only failed logins count), honeypot and limit on the public enquiry form
- Password-reset tokens are random, stored only as a hash, expire, and the response never reveals whether an email exists
- Razorpay: HMAC signature verified with a timing-safe compare, plan and amount taken from Razorpay's own order, one payment per order enforced by a unique index
- AI assistants are read-only and scoped from the token: members see only their own data, trainers only their assigned members, and trainer answers contain no phone, email or payment amounts
- Chat history: every query is filtered by the logged-in user and role, so one user cannot open another's chat by guessing an id
- Meal photos: type and size checks, per-member limits, and the AI's output is validated and clamped before use
- No secrets in the repository (`.env` and the trained model are git-ignored)

## Known limitations

- Built for a **single gym**; there is no multi-tenant separation.
- The churn model is trained on synthetic data (see above). Its probabilities are also over-stated because the classes are balanced during training, so use them to **rank** members, not as exact percentages.
- Calorie estimates from a meal photo are approximate; the member is expected to review them.
- Member questions and meal photos are sent to Google's Gemini API. On the free tier, Google's terms allow using submitted content to improve its products (check the current terms), so a paid key is advisable before real members use it.
- The ML service is not password-protected, so anyone who knows its URL can call it. It holds no data, but a shared secret between the API and the ML service would be the next step.
- "Today" follows the server's clock (UTC on Render), so day boundaries (meal log, AI counters) change at 5:30 AM IST rather than midnight.
- Rate limits for the AI endpoints and the answer cache live in memory, so they reset on restart and would need Redis to scale beyond one instance. The daily AI counters are persisted.
- On the free Render tier the API and ML service sleep when idle.
- The client ships as a single ~1 MB JavaScript bundle; route-based code splitting would help first load.

## Author

**Neel Parmar** · M.Sc. IT, VNSGU Surat · [GitHub](https://github.com/Neelparmar13) · [LinkedIn](https://linkedin.com/in/neelparmar13)
