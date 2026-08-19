import { Command } from './Command';
import { AppState, Task } from '../state/AppState';

/**
 * Deletes a task from the task list.
 *
 * Memento Pattern: before removing the task, this command captures the
 * task's full internal state (the "memento"). undo() uses that memento
 * to restore the task without the caller needing to know anything about
 * the task's shape.
 */
export class DeleteTaskCommand implements Command {
  public readonly type = 'DeleteTaskCommand';

  /** The memento: a snapshot of the task as it existed right before deletion. */
  private memento: Task | null = null;

  /** The task's original index, so undo() restores exact list order/position. */
  private originalIndex = -1;

  private readonly taskId: string;

  constructor(private readonly state: AppState, task: Task | string) {
    // Accept either a full task object (typical construction path) or just
    // an id (used by BulkDeleteTasksCommand / API layer before execute()).
    if (typeof task === 'string') {
      this.taskId = task;
    } else {
      this.taskId = task.id;
      this.memento = { ...task };
    }
  }

  execute(): void {
    const idx = this.state.findTaskIndex(this.taskId);
    if (idx !== -1) {
      // Capture memento at execution time in case it wasn't provided at construction.
      this.memento = { ...this.state.tasks[idx] };
      this.originalIndex = idx;
      this.state.tasks.splice(idx, 1);
    }
  }

  undo(): void {
    if (this.memento && this.state.findTaskIndex(this.memento.id) === -1) {
      const insertAt =
        this.originalIndex >= 0 && this.originalIndex <= this.state.tasks.length
          ? this.originalIndex
          : this.state.tasks.length;
      this.state.tasks.splice(insertAt, 0, { ...this.memento });
    }
  }

  toPayload(): Record<string, unknown> {
    return {
      taskId: this.taskId,
      // Persist the memento (and its original position) so a replay after
      // restart can undo this command without needing to re-derive prior state.
      memento: this.memento,
      originalIndex: this.originalIndex,
    };
  }

  static fromPayload(state: AppState, payload: Record<string, unknown>): DeleteTaskCommand {
    const cmd = new DeleteTaskCommand(state, payload.taskId as string);
    const memento = payload.memento as Task | null | undefined;
    if (memento) {
      (cmd as unknown as { memento: Task }).memento = memento;
    }
    if (typeof payload.originalIndex === 'number') {
      (cmd as unknown as { originalIndex: number }).originalIndex = payload.originalIndex;
    }
    return cmd;
  }
}
