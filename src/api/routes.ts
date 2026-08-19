import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { AppState } from '../state/AppState';
import { CommandProcessor } from '../core/CommandProcessor';
import { UpdateDocumentCommand } from '../commands/UpdateDocumentCommand';
import { AddTaskCommand } from '../commands/AddTaskCommand';
import { CompleteTaskCommand } from '../commands/CompleteTaskCommand';
import { DeleteTaskCommand } from '../commands/DeleteTaskCommand';
import { BulkDeleteTasksCommand } from '../commands/BulkDeleteTasksCommand';

export function createRouter(state: AppState, processor: CommandProcessor): Router {
  const router = Router();

  // GET /health - simple health check
  router.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok' });
  });

  // GET /state - returns current in-memory state
  router.get('/state', (_req: Request, res: Response) => {
    res.status(200).json(state.getSnapshot());
  });

  // POST /action/document/update - Body { "content": "..." }
  router.post('/action/document/update', (req: Request, res: Response) => {
    const { content } = req.body ?? {};
    if (typeof content !== 'string') {
      res.status(400).json({ error: '"content" must be a string' });
      return;
    }
    const previousContent = state.document.content;
    const command = new UpdateDocumentCommand(state, previousContent, content);
    processor.executeCommand(command);
    res.status(200).json({ success: true });
  });

  // POST /action/tasks/add - Body { "text": "..." }
  router.post('/action/tasks/add', (req: Request, res: Response) => {
    const { text } = req.body ?? {};
    if (typeof text !== 'string' || text.trim().length === 0) {
      res.status(400).json({ error: '"text" must be a non-empty string' });
      return;
    }
    const task = { id: uuidv4(), text, completed: false };
    const command = new AddTaskCommand(state, task);
    processor.executeCommand(command);
    res.status(200).json(task);
  });

  // POST /action/tasks/complete/{taskId}
  router.post('/action/tasks/complete/:taskId', (req: Request, res: Response) => {
    const { taskId } = req.params;
    if (!state.findTask(taskId)) {
      res.status(404).json({ error: `Task not found: ${taskId}` });
      return;
    }
    const command = new CompleteTaskCommand(state, taskId);
    processor.executeCommand(command);
    res.status(200).json({ success: true });
  });

  // POST /action/tasks/delete/{taskId}
  router.post('/action/tasks/delete/:taskId', (req: Request, res: Response) => {
    const { taskId } = req.params;
    const task = state.findTask(taskId);
    if (!task) {
      res.status(404).json({ error: `Task not found: ${taskId}` });
      return;
    }
    const command = new DeleteTaskCommand(state, task);
    processor.executeCommand(command);
    res.status(200).json({ success: true });
  });

  // POST /action/tasks/bulk-delete - Body { "taskIds": ["id1", "id2"] }
  router.post('/action/tasks/bulk-delete', (req: Request, res: Response) => {
    const { taskIds } = req.body ?? {};
    if (!Array.isArray(taskIds) || taskIds.some((id) => typeof id !== 'string')) {
      res.status(400).json({ error: '"taskIds" must be an array of strings' });
      return;
    }
    if (taskIds.length === 0) {
      res.status(400).json({ error: '"taskIds" must contain at least one id' });
      return;
    }
    const command = new BulkDeleteTasksCommand(state, taskIds);
    processor.executeCommand(command);
    res.status(200).json({ success: true });
  });

  // POST /action/undo
  router.post('/action/undo', (_req: Request, res: Response) => {
    processor.undo(); // safe no-op if stack empty
    res.status(200).json({ success: true });
  });

  // POST /action/redo
  router.post('/action/redo', (_req: Request, res: Response) => {
    processor.redo(); // safe no-op if stack empty
    res.status(200).json({ success: true });
  });

  return router;
}
