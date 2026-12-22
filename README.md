# Ramble

Astro website for https://rolandsramble.ca.

Use Node.js 24 and run `npm ci`, then `npm run build` and `npm start`.
Open http://localhost:4321. Rebuild after editing posts. Use `npm run dev`
only for trusted local development, since Vite can serve project sources.
Run `npm test` for the production access checks against the sample posts.

## Ramblers

Visitors can apply at /signup/ with a username, contact email, optional note
and password. Pending applicants can check status by signing in at /login/.
They receive no session until approved. The site sends no email. Applicant
addresses are self-reported and unverified.

## Administration

To appoint the first admin, use an existing trusted member account. Replace
`roland` with the actual username. If you need to create a new account first,
use the add command below. Use the same OS user as the running server or set
the same absolute RAMBLE_DATA directory for both processes.

```sh
npm run rambler -- admin roland
```

Open /admin/ after signing in. Approve creates a Rambler using the password
the applicant chose. Decline deletes the application and allows reapplication.
Both decisions delete the email and note from the active database. Protect
backups as they may contain pending application data.

Choose a role beside another member and select Save role. Admins can read
private posts, edit all posts and manage membership. Website admins cannot
change their own role. Changes are effective on the next request. The local
CLI can override any role, so keep at least one admin account.

## Local account management

```sh
npm run rambler -- add roland
npm run rambler -- reset roland
npm run rambler -- remove roland
```

Add and reset print a generated password once. Save it in a password manager
and share it privately with the member. Reset and removal end existing sessions.
Sessions last seven days. Sign in at /login/ with the username and password.

## Hosting

Run the Node server behind HTTPS at rolandsramble.ca. Configure the proxy
to set Host and X-Forwarded-Host to rolandsramble.ca and X-Forwarded-Proto to
https, replacing client-supplied values. Disable caching of dynamic responses.
Keep the Node port internal. Only dist/client assets may be served directly.
Keep source, dist/server, and the database private. Use persistent storage for
RAMBLE_DATA (default ~/.local/share/ramble). Back up the SQLite database.
The server limits login attempts to 30 and signup attempts to 10 per minute
across each process.

## Authors

Grant or revoke editing rights on an existing Rambler account with
`npm run rambler -- promote roland` or `npm run rambler -- demote roland`.
Use the actual username. Changes take effect on the next request.

Sign in and choose **Author** to open /author/. Authors can edit every post.
Choose **New post**, enter the title and Markdown text, and use **Preview**
to check formatting. Preview does not save. Select visibility and click
**Save post**. Drafts are only available in the author dashboard.
Private posts are visible to all signed-in members. Public posts appear
in the journal and RSS. Saving a published post as a draft unpublishes it.
Titles determine new URLs. Later title edits preserve the existing URL.

Browser saves are stored in the articles table of members.sqlite. Include
this database in backups. Edits override matching Markdown files across
rebuilds. Keep the original filename stable to avoid creating a second post.
If two authors edit at once, the second save shows a conflict. Copy the
unsaved changes before reloading. Raw HTML in post text is escaped.

## Adding Markdown files

Copy a Markdown file in `src/posts/` and give it a unique lowercase,
hyphenated filename. For example, `first-walk.md` becomes `/posts/first-walk/`.
Replace the title, description, topic, date (YYYY-MM-DD) and body.
Put artwork in `public/` and reference it as `image: /filename.jpg`.
Omit image to use the valley illustration.

Set `draft: true` between the opening and closing lines of three dashes
to exclude a post from generated pages and RSS. Remove that line when ready.
Dates control sorting only. Future dates do not delay publication.
Set `private: true` in the same block to limit a post to signed-in Ramblers.
Omitting this flag makes a published post public. RSS always excludes private posts.
Files in public/ are accessible to everyone, including images used by private posts.
All six starter posts are sample copy. Review them before launch.

## Hero images

In the author editor, choose a built-in illustration or upload a JPEG, PNG
or WebP up to 20 MB. Aim for 1400 × 900 pixels (14:9). Use Fill frame with
zoom and position sliders to crop, or Fit entire image to keep all edges
with cream padding. Review the framing before clicking Preview or Save post.
Only the framed image is submitted. Reselect the original to adjust the
crop after previewing or saving.

The server stores the 1400 × 900 WebP in the heroes table in members.sqlite.
The image follows the post's visibility. Replacing the upload or saving a
built-in cover retires the old image URL. Allow 8 MiB request bodies at the
reverse proxy for editor submissions.
# ramble
