import { Command } from './Command';
import { AppState } from '../state/AppState';
import { DeleteTaskCommand } from './DeleteTaskCommand';

/**
 * Composite Pattern: groups several DeleteTaskCommand instances so that
 * a bulk action can be treated as one atomic Command from the caller's
 * perspective.
 *
 * execute() runs children in order; undo() runs children in REVERSE order,
 * which matters when commands could depend on ordering (kept as a general
 * best-practice for composite undo/redo systems).
 */
export class BulkDeleteTasksCommand implements Command {
  public readonly type = 'BulkDeleteTasksCommand';

  private readonly children: DeleteTaskCommand[];

  constructor(state: AppState, taskIds: string[]) {
    this.children = taskIds.map((id) => new DeleteTaskCommand(state, id));
  }

  execute(): void {
    for (const child of this.children) {
      child.execute();
    }
  }

  undo(): void {
    for (let i = this.children.length - 1; i >= 0; i--) {
      this.children[i].undo();
    }
  }

  toPayload(): Record<string, unknown> {
    return {
      children: this.children.map((c) => c.toPayload()),
    };
  }

  static fromPayload(
    state: AppState,
    payload: Record<string, unknown>
  ): BulkDeleteTasksCommand {
    const childPayloads = payload.children as Array<Record<string, unknown>>;
    const taskIds = childPayloads.map((p) => p.taskId as string);
    const cmd = new BulkDeleteTasksCommand(state, taskIds);
    // Re-hydrate each child's memento so undo() works correctly after replay,
    // even if the command is replayed but never re-executed in this process
    // (mementos are needed the moment undo() is called).
    childPayloads.forEach((p, i) => {
      const memento = p.memento;
      if (memento) {
        (cmd.children[i] as unknown as { memento: unknown }).memento = memento;
      }
      if (typeof p.originalIndex === 'number') {
        (cmd.children[i] as unknown as { originalIndex: number }).originalIndex =
          p.originalIndex;
      }
    });
    return cmd;
  }
}
