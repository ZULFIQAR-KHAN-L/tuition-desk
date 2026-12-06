# Tuition Desk

Tuition Desk is a staff dashboard and a parent/guardian portal for one tuition centre. Staff can manage students, attendance, subjects, assessments, announcements, and fee status. Parents can see records only for children linked to their account.

## Set up Supabase

### 1. Update the database and access rules

1. Open the correct Supabase project and go to **SQL Editor → New query**.
2. Copy all of `supabase-schema.sql` into the editor and click **Run**.
3. This creates or updates the account, assessment, announcement, and monthly fee-status tables, installs the CNIC matching function, and applies staff/parent row-level security rules. It does not delete existing table rows. Run the entire script before publishing the updated frontend.

### 2. Make sure the staff administrator is approved

Staff accounts must be created in Supabase **Authentication → Users** and added to `public.staff`. To add an existing staff user, copy their Auth **UID** and run:

```sql
insert into public.staff (user_id)
values ('PASTE-STAFF-USER-UID-HERE')
on conflict (user_id) do nothing;
```

Only trusted staff should be added. Staff accounts can manage the centre's records and link parent accounts to students.

### 3. Configure parent registration

1. In Supabase, make sure the **Email** sign-in provider and new sign-ups are enabled.
2. Set the deployed website address as the Supabase **Site URL** and add it under **Redirect URLs** in **Authentication → URL Configuration**. This is needed for email confirmation links.
3. Parent/guardian sign-up asks for a CNIC. The database trigger creates a keyed HMAC in the restricted `private` schema, removes the raw value from Auth metadata, and links every student with the same guardian CNIC.
4. Staff enter a guardian CNIC during student enrollment, or edit an existing student to add one. Older records without a CNIC can still be linked manually from the **Staff → Family access** section.
5. A parent can sign in to see linked children's attendance, assessment results, published announcements, and monthly fee status. Row-level security prevents access to unlinked students.

Only keyed CNIC HMACs are stored in unexposed `private` tables; the HMAC key is generated once and must be retained for future matching. Raw CNICs are processed by database functions and removed from Auth metadata. Never add CNIC fields to public queries. The Project URL and Supabase **publishable** key are configured in `app.js`; keep row-level security enabled and never put a Supabase `secret` or `service_role` key in this website.

## Run locally

Double-click `start-local.bat`, or run this in PowerShell from the project folder:

```powershell
python -m http.server 8000
```

Open `http://localhost:8000`. Keep the server running while using the site. Stop it with Ctrl+C.

## Publish with GitHub Pages

1. Upload the project files to the repository, keeping `index.html`, `app.js`, `styles.css`, and the other project files together in the repository root.
2. In GitHub, open **Settings → Pages**, choose **Deploy from a branch**, select the `main` branch and `/ (root)`, then save.
3. Set the published URL in Supabase **Authentication → URL Configuration** as the **Site URL** and add it under **Redirect URLs**.
4. Wait for deployment, then open the Pages URL.

## Included records

- Student enrollment details
- Subjects, class rates, and student fees
- Daily attendance
- Assessment results and teacher notes
- In-app announcements for families
- Monthly fee status (staff can mark paid or unpaid)
- Fee payment history
- Parent/guardian access to linked children's records

Announcements are in-app only; email, SMS, and push delivery are not included. Online payment collection is not included; staff record real payments separately and can manually set a monthly paid/unpaid status.
GitHub Pages publishes from main / root.
