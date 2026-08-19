import { Command } from './Command';
import { AppState, Task } from '../state/AppState';

/** Adds a new task to the task list. undo() removes it by id. */
export class AddTaskCommand implements Command {
  public readonly type = 'AddTaskCommand';

  constructor(private readonly state: AppState, private readonly task: Task) {}

  execute(): void {
    this.state.tasks.push({ ...this.task });
  }

  undo(): void {
    const idx = this.state.findTaskIndex(this.task.id);
    if (idx !== -1) {
      this.state.tasks.splice(idx, 1);
    }
  }

  toPayload(): Record<string, unknown> {
    return { id: this.task.id, text: this.task.text, completed: this.task.completed };
  }

  static fromPayload(state: AppState, payload: Record<string, unknown>): AddTaskCommand {
    const task: Task = {
      id: payload.id as string,
      text: payload.text as string,
      completed: Boolean(payload.completed),
    };
    return new AddTaskCommand(state, task);
  }
}
