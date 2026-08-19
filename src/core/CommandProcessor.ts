import { Command } from '../commands/Command';
import { CommandLog } from '../persistence/CommandLog';
import { CommandFactory } from '../commands/CommandFactory';
import { AppState } from '../state/AppState';

/**
 * The central service of the application. Manages command history
 * (undo/redo stacks) and orchestrates execution + persistence.
 */
export class CommandProcessor {
  private undoStack: Command[] = [];
  private redoStack: Command[] = [];

  constructor(private readonly state: AppState, private readonly log: CommandLog) {}

  /**
   * 1. Calls command.execute()
   * 2. Pushes the command onto the undoStack
   * 3. Clears the redoStack (a new action invalidates old redo history)
   * 4. Writes the command to the persistence log
   */
  executeCommand(command: Command): void {
    command.execute();
    this.undoStack.push(command);
    this.redoStack = [];
    this.log.append(command);
  }

  /**
   * 1. Pops a command from undoStack
   * 2. If a command exists, calls command.undo()
   * 3. Pushes the undone command onto the redoStack
   * Undoing when the stack is empty is a safe no-op.
   */
  undo(): boolean {
    const command = this.undoStack.pop();
    if (!command) {
      return false;
    }
    command.undo();
    this.redoStack.push(command);
    return true;
  }

  /**
   * 1. Pops a command from redoStack
   * 2. If a command exists, calls command.execute()
   * 3. Pushes the redone command back onto the undoStack
   * Redoing when the stack is empty is a safe no-op.
   *
   * Note: redo() intentionally does NOT re-append to the log. The command
   * was already durably logged when it was first executed; replaying the
   * log on startup re-derives the *final* state after all undo/redo calls
   * made during the live session are lost (undo/redo history is, by design,
   * a runtime-only concept — the log always represents the append-only
   * history of *original* actions taken).
   */
  redo(): boolean {
    const command = this.redoStack.pop();
    if (!command) {
      return false;
    }
    command.execute();
    this.undoStack.push(command);
    return true;
  }

  /**
   * Startup replay: reads every entry from the command log and re-executes
   * it directly against state, WITHOUT touching the undo stack or
   * re-appending to the log (that would duplicate entries on every restart).
   */
  replay(): void {
    const entries = this.log.readAll();
    for (const entry of entries) {
      const command = CommandFactory.fromLogEntry(this.state, entry.command_type, entry.payload);
      command.execute();
    }
  }

  getUndoStackSize(): number {
    return this.undoStack.length;
  }

  getRedoStackSize(): number {
    return this.redoStack.length;
  }
}
