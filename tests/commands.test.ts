import { AppState } from '../src/state/AppState';
import { CommandLog } from '../src/persistence/CommandLog';
import { CommandProcessor } from '../src/core/CommandProcessor';
import { UpdateDocumentCommand } from '../src/commands/UpdateDocumentCommand';
import { AddTaskCommand } from '../src/commands/AddTaskCommand';
import { CompleteTaskCommand } from '../src/commands/CompleteTaskCommand';
import { DeleteTaskCommand } from '../src/commands/DeleteTaskCommand';
import { BulkDeleteTasksCommand } from '../src/commands/BulkDeleteTasksCommand';
import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';

const TEST_LOG_PATH = path.join(__dirname, 'tmp', 'contract_test_log.jsonl');

function freshProcessor() {
  if (fs.existsSync(TEST_LOG_PATH)) fs.unlinkSync(TEST_LOG_PATH);
  const state = new AppState();
  const log = new CommandLog(TEST_LOG_PATH);
  const processor = new CommandProcessor(state, log);
  return { state, processor };
}

afterAll(() => {
  if (fs.existsSync(TEST_LOG_PATH)) fs.unlinkSync(TEST_LOG_PATH);
});

describe('Contract: undo(execute(command)) returns system to original state', () => {
  test('UpdateDocumentCommand', () => {
    const { state, processor } = freshProcessor();
    const before = state.getSnapshot();

    const cmd = new UpdateDocumentCommand(state, state.document.content, 'hello world');
    processor.executeCommand(cmd);
    expect(state.document.content).toBe('hello world');

    processor.undo();
    expect(state.getSnapshot()).toEqual(before);
  });

  test('AddTaskCommand', () => {
    const { state, processor } = freshProcessor();
    const before = state.getSnapshot();

    const task = { id: uuidv4(), text: 'Buy milk', completed: false };
    const cmd = new AddTaskCommand(state, task);
    processor.executeCommand(cmd);
    expect(state.tasks).toHaveLength(1);

    processor.undo();
    expect(state.getSnapshot()).toEqual(before);
  });

  test('CompleteTaskCommand', () => {
    const { state, processor } = freshProcessor();
    const task = { id: uuidv4(), text: 'Buy milk', completed: false };
    processor.executeCommand(new AddTaskCommand(state, task));
    const before = state.getSnapshot();

    processor.executeCommand(new CompleteTaskCommand(state, task.id));
    expect(state.findTask(task.id)?.completed).toBe(true);

    processor.undo();
    expect(state.getSnapshot()).toEqual(before);
  });

  test('DeleteTaskCommand (Memento pattern)', () => {
    const { state, processor } = freshProcessor();
    const task = { id: uuidv4(), text: 'Buy milk', completed: false };
    processor.executeCommand(new AddTaskCommand(state, task));
    const before = state.getSnapshot();

    processor.executeCommand(new DeleteTaskCommand(state, task));
    expect(state.tasks).toHaveLength(0);

    processor.undo();
    expect(state.getSnapshot()).toEqual(before);
  });

  test('BulkDeleteTasksCommand (Composite pattern)', () => {
    const { state, processor } = freshProcessor();
    const t1 = { id: uuidv4(), text: 'Task 1', completed: false };
    const t2 = { id: uuidv4(), text: 'Task 2', completed: false };
    const t3 = { id: uuidv4(), text: 'Task 3', completed: false };
    processor.executeCommand(new AddTaskCommand(state, t1));
    processor.executeCommand(new AddTaskCommand(state, t2));
    processor.executeCommand(new AddTaskCommand(state, t3));
    const before = state.getSnapshot();

    processor.executeCommand(new BulkDeleteTasksCommand(state, [t1.id, t2.id]));
    expect(state.tasks.map((t) => t.id)).toEqual([t3.id]);

    processor.undo();
    expect(state.getSnapshot()).toEqual(before);
  });

  test('redo re-applies an undone command', () => {
    const { state, processor } = freshProcessor();
    const task = { id: uuidv4(), text: 'Redo me', completed: false };
    processor.executeCommand(new AddTaskCommand(state, task));

    processor.undo();
    expect(state.tasks).toHaveLength(0);

    processor.redo();
    expect(state.tasks).toHaveLength(1);
    expect(state.tasks[0].text).toBe('Redo me');
  });

  test('a new action clears the redo stack', () => {
    const { state, processor } = freshProcessor();
    processor.executeCommand(
      new AddTaskCommand(state, { id: uuidv4(), text: 'A', completed: false })
    );
    processor.undo();
    expect(processor.getRedoStackSize()).toBe(1);

    processor.executeCommand(
      new AddTaskCommand(state, { id: uuidv4(), text: 'B', completed: false })
    );
    expect(processor.getRedoStackSize()).toBe(0);
  });

  test('undo/redo on empty stacks is a safe no-op', () => {
    const { state, processor } = freshProcessor();
    const before = state.getSnapshot();

    expect(processor.undo()).toBe(false);
    expect(state.getSnapshot()).toEqual(before);

    expect(processor.redo()).toBe(false);
    expect(state.getSnapshot()).toEqual(before);
  });
});

describe('Event sourcing: replay reconstructs identical state', () => {
  test('state after replay matches state before restart', () => {
    const { state: state1, processor: processor1 } = freshProcessor();

    const t1 = { id: uuidv4(), text: 'Persisted task', completed: false };
    processor1.executeCommand(new AddTaskCommand(state1, t1));
    processor1.executeCommand(new UpdateDocumentCommand(state1, '', 'state check'));
    processor1.executeCommand(new CompleteTaskCommand(state1, t1.id));

    const snapshotBeforeRestart = state1.getSnapshot();

    // Simulate a restart: fresh state + processor pointed at the SAME log file.
    const state2 = new AppState();
    const log2 = new CommandLog(TEST_LOG_PATH);
    const processor2 = new CommandProcessor(state2, log2);
    processor2.replay();

    expect(state2.getSnapshot()).toEqual(snapshotBeforeRestart);
  });
});
