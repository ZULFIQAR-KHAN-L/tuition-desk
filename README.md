# Tuition Desk

A lightweight student enrollment, attendance, and monthly-fees dashboard using Supabase. It is a static website: no Node.js build step is required.

## Connect Supabase

1. In Supabase, open **Project Settings → API Keys** (or **API**, depending on the dashboard layout).
2. Copy the **Project URL** and the **publishable key** (or the legacy `anon` key).
3. Open Tuition Desk, paste those values into the connection form, and sign in with the staff user you created.
4. The signed-in account must have a row in `public.staff`. The Supabase policies control access to student data.

The browser app stores these public connection settings in that browser's local storage. **Never use a Supabase `secret` or `service_role` key in this app or in GitHub.**

Use the lamp-shaped **Appearance** control to switch between Warm light, Midnight amber, and Electric blue. The selected theme is saved in the current browser.

## Run locally

Double-click `start-local.bat`, or run this from the project folder:

```powershell
python -m http.server 8000
```

Then open `http://localhost:8000`. Stop the local server with Ctrl+C.

## Publish with GitHub Pages

Push this folder to a GitHub repository, then in GitHub open **Settings → Pages**, choose **Deploy from a branch**, select the `main` branch and `/ (root)`, and save. Once published, copy the website URL into Supabase **Authentication → URL Configuration** as the Site URL and add it to the Redirect URLs list.

## Database tables expected

The app uses the schema created in Supabase for `staff`, `students`, `subjects`, `class_subject_fees`, `student_subjects`, `attendance`, and `fee_payments`. All records are accessed after staff sign-in; row-level security should remain enabled.

## Notes

- Monetary amounts currently display as localized numbers without a currency symbol. Tell us your preferred currency code (for example `INR`, `LKR`, or `PKR`) and we can add it.
- Attendance is one present/absent mark per student per day, matching the database's unique student/date constraint.
- Fees are monthly; per-student subject fees can differ from the suggested grade/subject rate.
