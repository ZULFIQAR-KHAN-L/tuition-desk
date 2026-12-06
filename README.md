# Tuition Desk

Tuition Desk is a staff-only website for one tuition centre. Staff can enroll students, set subjects and monthly rates, record attendance, and track fee payments. It uses Supabase to save records online so authorized staff can access them from different devices.

It does not currently have student/parent logins, grades, or online payment processing.

## Set up Supabase

### 1. Create the database tables

1. Sign in to your Supabase account and open the project for this tuition centre.
2. In the project, open **SQL Editor** and choose **New query**.
3. Open `supabase-schema.sql` from this folder, copy all its contents into the SQL Editor, and click **Run**.
4. The script creates any missing tables and replaces row-level security policies on these seven app tables with staff-only policies. It does not delete table rows. If Supabase reports an error, stop and resolve it before allowing new registrations.

### 2. Make sure your administrator account is approved

1. In Supabase, open **Authentication → Users** and find the account you will use as centre administrator. Create it there if needed.
2. Copy that user's **UID**.
3. Open **SQL Editor → New query** and run this, replacing the example text with the copied UID:

   ```sql
   insert into public.staff (user_id)
   values ('PASTE-THE-AUTH-USER-UID-HERE')
   on conflict (user_id) do nothing;
   ```

Every user in `public.staff` can access all records for this centre. Only approve trusted staff.

### 3. Allow website registration

1. In Supabase, make sure the **Email** sign-in provider is enabled and new user sign-ups are allowed.
2. If email confirmation is enabled, set your deployed website address as the Supabase **Site URL** and add it to **Redirect URLs** under Authentication URL settings.
3. Open the website. New staff can choose **Create an account** and register with email and password.
4. To approve a new account, find its user in **Authentication → Users**, copy its UID, and add it to `public.staff` using the SQL above.
5. After approval (and email confirmation, if enabled), the staff member can sign in. The website blocks access until the UID is added to `public.staff`.

The Project URL and Supabase **publishable** key are configured in `app.js`, so users only see the email/password form. A publishable key is intended for browser use; database access must be protected by the row-level security policies in the schema. Never put a Supabase `secret` or `service_role` key in this website.

## Run locally

Double-click `start-local.bat`, or run this in PowerShell from the project folder:

```powershell
python -m http.server 8000
```

Open `http://localhost:8000`. Keep the server running while using the site. Stop it with Ctrl+C.

## Publish the website

You can publish this static website using GitHub Pages:

1. Upload the project files to a GitHub repository.
2. In GitHub, open **Settings → Pages**, choose **Deploy from a branch**, select the `main` branch and `/ (root)`, then save.
3. In Supabase, open **Authentication → URL Configuration** and set the deployed website URL as the **Site URL**. Add the same URL under **Redirect URLs**.
4. Open the published site and sign in or register.

The database remains private to signed-in staff. The website itself is public, but unauthenticated visitors cannot read or change records under the supplied row-level security policies.

## Data handled

- Student details and subject enrollments
- Subject/class monthly fee rates
- Daily present/absent attendance
- Monthly fee payment records

Student/parent accounts, grades, announcements, and online payments are not included in this version.
