import request from 'supertest';
import * as fs from 'fs';
import * as path from 'path';
import { buildApp } from '../src/api/server';

const TEST_LOG_PATH = path.join(__dirname, 'tmp', 'api_test_log.jsonl');

function freshApp() {
  if (fs.existsSync(TEST_LOG_PATH)) fs.unlinkSync(TEST_LOG_PATH);
  return buildApp(TEST_LOG_PATH).app;
}

afterAll(() => {
  if (fs.existsSync(TEST_LOG_PATH)) fs.unlinkSync(TEST_LOG_PATH);
});

describe('GET /health', () => {
  it('returns 200 OK', async () => {
    const app = freshApp();
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
  });
});

describe('GET /state', () => {
  it('returns the initial, empty state', async () => {
    const app = freshApp();
    const res = await request(app).get('/state');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ document: { content: '' }, tasks: [] });
  });
});

describe('POST /action/document/update', () => {
  it('updates document content', async () => {
    const app = freshApp();
    await request(app)
      .post('/action/document/update')
      .send({ content: 'new document content' });

    const res = await request(app).get('/state');
    expect(res.body.document.content).toBe('new document content');
  });
});

describe('POST /action/tasks/add', () => {
  it('adds a task and returns it with an id', async () => {
    const app = freshApp();
    const res = await request(app).post('/action/tasks/add').send({ text: 'My new task' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ text: 'My new task', completed: false });
    expect(res.body.id).toBeTruthy();

    const state = await request(app).get('/state');
    expect(state.body.tasks).toHaveLength(1);
  });
});

describe('POST /action/undo and /action/redo', () => {
  it('undo reverts a task addition', async () => {
    const app = freshApp();
    await request(app).post('/action/tasks/add').send({ text: 'task to undo' });
    await request(app).post('/action/undo');

    const res = await request(app).get('/state');
    expect(res.body.tasks).toEqual([]);
  });

  it('redo re-applies an undone task addition', async () => {
    const app = freshApp();
    await request(app).post('/action/tasks/add').send({ text: 'task to redo' });
    await request(app).post('/action/undo');
    await request(app).post('/action/redo');

    const res = await request(app).get('/state');
    expect(res.body.tasks).toHaveLength(1);
    expect(res.body.tasks[0].text).toBe('task to redo');
  });

  it('undo/redo on empty stacks does not error or alter state', async () => {
    const app = freshApp();
    const initial = await request(app).get('/state');

    const undoRes = await request(app).post('/action/undo');
    expect(undoRes.status).toBe(200);
    const afterUndo = await request(app).get('/state');
    expect(afterUndo.body).toEqual(initial.body);

    const redoRes = await request(app).post('/action/redo');
    expect(redoRes.status).toBe(200);
    const afterRedo = await request(app).get('/state');
    expect(afterRedo.body).toEqual(initial.body);
  });
});

describe('POST /action/tasks/bulk-delete', () => {
  it('removes multiple tasks in a single operation and undo restores all', async () => {
    const app = freshApp();
    const t1 = await request(app).post('/action/tasks/add').send({ text: 'T1' });
    const t2 = await request(app).post('/action/tasks/add').send({ text: 'T2' });
    await request(app).post('/action/tasks/add').send({ text: 'T3' });

    await request(app)
      .post('/action/tasks/bulk-delete')
      .send({ taskIds: [t1.body.id, t2.body.id] });

    let state = await request(app).get('/state');
    expect(state.body.tasks).toHaveLength(1);
    expect(state.body.tasks[0].text).toBe('T3');

    // Single undo restores both deleted tasks atomically
    await request(app).post('/action/undo');
    state = await request(app).get('/state');
    expect(state.body.tasks).toHaveLength(3);
  });
});

describe('POST /action/tasks/complete/:taskId and delete/:taskId', () => {
  it('toggles completion status', async () => {
    const app = freshApp();
    const add = await request(app).post('/action/tasks/add').send({ text: 'Complete me' });
    await request(app).post(`/action/tasks/complete/${add.body.id}`);

    const state = await request(app).get('/state');
    expect(state.body.tasks[0].completed).toBe(true);
  });

  it('deletes a single task and undo restores it (Memento pattern)', async () => {
    const app = freshApp();
    const add = await request(app).post('/action/tasks/add').send({ text: 'Delete me' });
    await request(app).post(`/action/tasks/delete/${add.body.id}`);

    let state = await request(app).get('/state');
    expect(state.body.tasks).toHaveLength(0);

    await request(app).post('/action/undo');
    state = await request(app).get('/state');
    expect(state.body.tasks).toHaveLength(1);
    expect(state.body.tasks[0].text).toBe('Delete me');
  });

  it('returns 404 for a non-existent task', async () => {
    const app = freshApp();
    const res = await request(app).post('/action/tasks/complete/does-not-exist');
    expect(res.status).toBe(404);
  });
});

describe('Persistence: command log file', () => {
  it('creates the log file on first action and appends valid JSON lines', async () => {
    const app = freshApp();
    expect(fs.existsSync(TEST_LOG_PATH)).toBe(false);

    await request(app).post('/action/tasks/add').send({ text: 'test task' });

    expect(fs.existsSync(TEST_LOG_PATH)).toBe(true);
    const lines = fs
      .readFileSync(TEST_LOG_PATH, 'utf-8')
      .split('\n')
      .filter((l) => l.trim().length > 0);
    expect(lines).toHaveLength(1);
    const parsed = JSON.parse(lines[0]);
    expect(parsed.command_type).toBe('AddTaskCommand');
  });
});

describe('State reconstruction on restart (replay)', () => {
  it('GET /state after restart matches state before restart', async () => {
    const app1 = freshApp();
    await request(app1).post('/action/document/update').send({ content: 'state check' });
    const before = await request(app1).get('/state');

    // Simulate a restart: build a brand-new app instance from the same log file.
    const app2 = buildApp(TEST_LOG_PATH).app;
    const after = await request(app2).get('/state');

    expect(after.body).toEqual(before.body);
  });
});
