# Taskfolio

A personal task manager you can follow from a click in the browser to a row in SQLite. Add a title and optional notes, move a task through **To do**, **In progress**, and **Done**, and search your list while a status filter is active.

## Run on Windows

Install Node.js 24 LTS with npm, or use Node.js 22.13 or later in the 22.x series. These versions include the SQLite module this project uses. Express is the only direct package dependency. [Node.js downloads](https://nodejs.org/en/download) · [Built-in SQLite documentation](https://nodejs.org/download/release/latest-jod/docs/api/sqlite.html)

1. Right-click the project ZIP in File Explorer and choose **Extract All**.
2. Open the extracted `task-manager` folder containing `package.json`. Right-click the folder background and choose **Open in Terminal**. Use PowerShell.
3. Run these commands, one line at a time.

```powershell
node --version
npm.cmd ci
npm.cmd start
```

4. Open **http://127.0.0.1:3000** in your browser. Leave that terminal open while you use the app. Press **Ctrl+C** in it to stop the server. Run `npm.cmd start` to start again.

`npm.cmd ci` installs the exact versions in `package-lock.json` and needs an internet connection the first time. Using `npm.cmd` works with PowerShell's default script settings. SQLite creates `data/tasks.sqlite` on first run. Tasks survive refreshes and restarts. The server listens on your own computer and the database stays there.

**Try one task.** Create “Learn fetch” with the note “Read a JSON response”. Click **Edit**, choose **In progress**, and save. Click **In progress** and search for “JSON” to find it by its note. Restart the server and check that the task is still there. Use **Delete** when you finish.

## Follow a task through the stack

1. In `public/index.html`, the task form gives each input an ID. The browser handles required fields and maximum lengths.
2. In `public/app.js`, the submit listener reads the inputs. `event.preventDefault()` keeps the page open. `JSON.stringify(task)` turns the object into text, and `await fetch(...)` sends it to Express.
3. In `src/app.js`, `express.json()` reads the request body. The POST route checks the fields again because other programs can call the API directly. Its prepared SQL statement binds each value to a `?` and writes the row.
4. SQLite assigns an ID. Express returns the saved object with HTTP status `201`. The browser requests the list again and renders the titles and notes using `textContent`.

To watch this happen, open your browser's developer tools, choose **Network**, select **Fetch/XHR**, and add a task. Open the POST request to compare its **Payload** and **Response**.

| File | What to look for |
| --- | --- |
| `server.js` | Creates the data folder, opens SQLite, and starts listening for HTTP requests |
| `src/database.js` | Defines the tasks table and allowed status values |
| `src/app.js` | Serves the frontend, validates input, and handles API routes and SQL |
| `public/index.html`, `public/styles.css` | Accessible controls and responsive layout |
| `public/app.js` | Event listeners, asynchronous requests, and rendering |
| `test/tasks.test.js` | HTTP tests using temporary databases |
| `package.json`, `package-lock.json` | Start commands and dependency versions |

## REST API

Each task has an integer `id`, a `title` (1–120 characters after trimming), `notes` (up to 1,000 characters), and a `status` of `todo`, `doing`, or `done`. Send JSON for POST and PUT. Omitted notes default to an empty string and omitted status defaults to `todo`.

| Method | Path | Successful response |
| --- | --- | --- |
| GET | `/api/tasks` | 200, array of tasks, newest first |
| GET | `/api/tasks?status=doing&q=sqlite` | 200, matching tasks. Both parameters are optional. Search matches a literal substring in the title or notes and ignores ASCII letter case. |
| GET | `/api/tasks/:id` | 200, one task |
| POST | `/api/tasks` | 201, the created task and its location |
| PUT | `/api/tasks/:id` | 200, the task after replacing its editable fields |
| DELETE | `/api/tasks/:id` | 204, empty body |

In paths, replace `:id` with the task's numeric ID. Errors contain an `error` message. Invalid input returns 400, missing tasks return 404, oversized bodies return 413, and unsupported content types return 415.

With the server running, open a second PowerShell window and try this complete round trip. The final line deletes the example task that the first request created.

```powershell
$tasksUrl = 'http://127.0.0.1:3000/api/tasks'
$body = @{ title = 'Learn SQLite'; notes = 'Read one row' } | ConvertTo-Json
$task = Invoke-RestMethod -Method Post -Uri $tasksUrl -ContentType 'application/json' -Body $body
$task
$itemUrl = "$tasksUrl/$($task.id)"
Invoke-RestMethod -Uri $itemUrl
$edit = @{ title = $task.title; notes = $task.notes; status = 'done' } | ConvertTo-Json
Invoke-RestMethod -Method Put -Uri $itemUrl -ContentType 'application/json' -Body $edit
Invoke-RestMethod -Uri "${tasksUrl}?status=done&q=sqlite"
Invoke-RestMethod -Method Delete -Uri $itemUrl
```

## Test and develop

Run `npm.cmd test` in the project folder. Four automated tests cover CRUD, combined search and filtering, invalid input, and persistence after reopening a database. They create their own databases, so you can run them while using the app.

Run `npm.cmd run dev` to restart the server automatically as you edit backend JavaScript. Refresh the browser after changing frontend files.

If Windows cannot find Node, install it and reopen PowerShell. If Node reports an unknown `node:sqlite` module, check `node --version` against the prerequisites. Some Node releases print an experimental SQLite warning at startup. If port 3000 is busy, use another port in that terminal.

```powershell
$env:PORT = '3001'
npm.cmd start
```

Open **http://127.0.0.1:3001** for that run. If npm reports a missing `package.json`, open the folder that contains that file and retry.

## GitHub workflow for deepak2noob

Use Git for Windows. If you are continuing work from an existing GitHub copy, clone it first. A clone includes the history and configures the upload destination automatically.

```powershell
git clone https://github.com/deepak2noob/taskfolio-task-manager.git
cd taskfolio-task-manager
npm.cmd ci
```

After editing files, run `npm.cmd test`, then save and upload your changes.

```powershell
git add .
git diff --cached --stat
git commit -m "Update task manager"
git push
```

**First upload from a ZIP to a new repository.** Sign in as `deepak2noob`, create an empty repository, and choose the visibility you want. The following example uses a fresh repository named `taskfolio-practice`. Leave GitHub's README, license, and .gitignore options empty because the local project supplies its own files. [Create a GitHub repository](https://github.com/new)

Run these commands from the extracted folder containing `package.json`.

```powershell
git init -b main
git add .
git diff --cached --stat
git commit -m "Build Taskfolio task manager"
git remote add origin https://github.com/deepak2noob/taskfolio-practice.git
git push -u origin main
```

`git add` selects files for the next snapshot. `git commit` saves that snapshot locally. `git push` sends it to GitHub. Complete Git's browser sign-in as `deepak2noob` if prompted. If Git asks for an author identity, set `git config user.name "deepak2noob"` and `git config user.email "YOUR_VERIFIED_OR_GITHUB_NOREPLY_EMAIL"` in this folder with your own GitHub email, then retry the commit.

The included `.gitignore` excludes your database, installed packages, local environment files, and logs. GitHub stores the source code. To use the app, start the Node server on your computer.
