import { Command } from './Command';
import { AppState } from '../state/AppState';

/**
 * Toggles a task's `completed` status.
 * Since toggling is its own inverse, undo() simply toggles again —
 * but we still guard against the task having been removed in the meantime.
 */
export class CompleteTaskCommand implements Command {
  public readonly type = 'CompleteTaskCommand';

  constructor(private readonly state: AppState, private readonly taskId: string) {}

  execute(): void {
    const task = this.state.findTask(this.taskId);
    if (task) {
      task.completed = !task.completed;
    }
  }

  undo(): void {
    // Toggling is a symmetric operation, so undo == execute again.
    this.execute();
  }

  toPayload(): Record<string, unknown> {
    return { taskId: this.taskId };
  }

  static fromPayload(state: AppState, payload: Record<string, unknown>): CompleteTaskCommand {
    return new CompleteTaskCommand(state, payload.taskId as string);
  }
}
