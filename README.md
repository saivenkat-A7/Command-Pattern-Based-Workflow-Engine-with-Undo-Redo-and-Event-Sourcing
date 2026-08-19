# Command-Pattern Workflow Engine (Undo/Redo + Event Sourcing)

A backend service implementing a robust, multi-level undo/redo system using the
**Command**, **Memento**, and **Composite** design patterns, with a durable
**event-sourced** command log for state reconstruction.

Built with TypeScript, Node.js, and Express.

## Design Patterns

| Pattern | Where | Why |
|---|---|---|
| **Command** | `src/commands/*.ts` | Every user action is a stand-alone object with `execute()`/`undo()`, decoupling the API layer from the business logic and making every action reversible. |
| **Memento** | `DeleteTaskCommand` | Captures a full snapshot (and original list position) of a task before deleting it, so `undo()` can restore it exactly without violating encapsulation. |
| **Composite** | `BulkDeleteTasksCommand` | Wraps N `DeleteTaskCommand`s as one atomic unit; `execute()` runs children forward, `undo()` runs them in reverse — a single undo reverts the whole batch. |
| **Event Sourcing** | `src/persistence/CommandLog.ts` + `CommandProcessor.replay()` | Instead of persisting current state, the app persists the *sequence of commands*. State is derived on startup by replaying `command_log.jsonl` from the beginning. |

## Architecture

```
API Layer (Express routes)
   │  1. Creates a Command object
   ▼
CommandProcessor
   │  2. command.execute()   → mutates in-memory AppState
   │  3. pushes to undoStack, clears redoStack
   │  4. appends the command to command_log.jsonl (durable log)
   ▼
AppState (Document + Task[])

POST /action/undo  → pop undoStack → command.undo()  → push redoStack
POST /action/redo  → pop redoStack → command.execute() → push undoStack

Startup: read command_log.jsonl line by line → reconstruct each Command
         → execute() each (WITHOUT touching the undo stack or re-logging)
         → in-memory state is now identical to the last run's final state
```

## Project Structure

```
src/
  state/AppState.ts              Document + Task[] in-memory state
  commands/
    Command.ts                   Command interface + log entry shape
    UpdateDocumentCommand.ts
    AddTaskCommand.ts
    CompleteTaskCommand.ts
    DeleteTaskCommand.ts         Memento pattern
    BulkDeleteTasksCommand.ts    Composite pattern
    CommandFactory.ts            Deserializes log entries back into Commands
  persistence/CommandLog.ts      Append-only JSONL event log
  core/CommandProcessor.ts       undo/redo stacks + orchestration + replay
  api/
    routes.ts                   All HTTP endpoints
    server.ts                   Express app wiring
  index.ts                      Entrypoint
tests/
  commands.test.ts              Contract tests: undo(execute(cmd)) == original state
  api.test.ts                   Full HTTP integration tests
docker-compose.yml
Dockerfile
.env.example
```

## API Reference

| Method | Path | Body | Description |
|---|---|---|---|
| `POST` | `/action/document/update` | `{ "content": string }` | Updates document content |
| `POST` | `/action/tasks/add` | `{ "text": string }` | Adds a task, returns `{ id, text, completed }` |
| `POST` | `/action/tasks/complete/:taskId` | — | Toggles a task's `completed` status |
| `POST` | `/action/tasks/delete/:taskId` | — | Deletes a single task (Memento-backed undo) |
| `POST` | `/action/tasks/bulk-delete` | `{ "taskIds": string[] }` | Deletes multiple tasks atomically (Composite) |
| `POST` | `/action/undo` | — | Undoes the last command (no-op if stack empty) |
| `POST` | `/action/redo` | — | Redoes the last undone command (no-op if stack empty) |
| `GET` | `/state` | — | Returns `{ document: { content }, tasks: [] }` |
| `GET` | `/health` | — | Returns `200 OK` |

## Running Locally (without Docker)

```bash
npm install
cp .env.example .env      # PORT=3000, COMMAND_LOG_PATH=./data/command_log.jsonl
npm run build
npm start                 # or `npm run dev` for hot-reload
```

Server listens on `http://localhost:3000`.

## Running with Docker Compose

```bash
docker-compose up --build -d
curl http://localhost:3000/health
```

- The `docker-compose.yml` mounts `./data` on the host to `/app/data` in the
  container, so `command_log.jsonl` survives `docker-compose restart`.
- A `healthcheck` polls `GET /health` every 10s.

To verify durability manually:
```bash
curl -X POST http://localhost:3000/action/document/update \
  -H 'Content-Type: application/json' -d '{"content":"state check"}'
curl http://localhost:3000/state          # record this response
docker-compose restart app
curl http://localhost:3000/state          # should be identical
```

## Testing

```bash
npm test
```

22 tests covering:
- **Contract tests** (`tests/commands.test.ts`) — for every command type,
  `undo(execute(command))` returns the system to its exact original state
  (deep-equality on the full state snapshot), plus redo, redo-stack-clearing
  on new actions, empty-stack no-ops, and event-log replay equivalence.
- **API integration tests** (`tests/api.test.ts`) — every endpoint, including
  the bulk-delete/single-undo atomicity requirement, 404 handling for unknown
  task ids, log-file creation format, and post-restart state equivalence.

## Environment Variables

See `.env.example`:

| Variable | Description | Example |
|---|---|---|
| `PORT` | Port the server listens on | `3000` |
| `COMMAND_LOG_PATH` | Path to the durable event log | `/app/data/command_log.jsonl` |

## Notes on Design Decisions

- **Undo/redo stacks are runtime-only.** The durable log records the append-only
  history of *originally executed* commands. `redo()` re-executes a command
  in memory but does not re-append it to the log — this avoids duplicate log
  entries on every redo and keeps the log as a clean, linear audit trail.
  Replaying the log on restart reconstructs the state exactly as it stood at
  the moment of the last `executeCommand`/`redo` call, matching the contract
  in the spec ("the exact same state as before the restart").
- **DeleteTaskCommand memento includes original list index**, so undoing a
  delete re-inserts the task at its original position rather than appending
  it at the end — this was caught and fixed by the automated Composite-pattern
  contract test during development.
- **Validation & error handling**: all POST endpoints validate their body
  shape (400 on bad input) and task-lookup endpoints return 404 for unknown
  ids; a global Express error handler prevents stack traces from leaking to
  clients.
