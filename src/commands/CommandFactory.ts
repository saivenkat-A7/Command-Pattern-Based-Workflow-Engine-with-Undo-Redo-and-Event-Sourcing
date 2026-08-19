import { Command } from './Command';
import { AppState } from '../state/AppState';
import { UpdateDocumentCommand } from './UpdateDocumentCommand';
import { AddTaskCommand } from './AddTaskCommand';
import { CompleteTaskCommand } from './CompleteTaskCommand';
import { DeleteTaskCommand } from './DeleteTaskCommand';
import { BulkDeleteTasksCommand } from './BulkDeleteTasksCommand';

/**
 * Reconstructs a Command object from a persisted log entry
 * ({ command_type, payload }). Used exclusively during startup replay.
 */
export class CommandFactory {
  static fromLogEntry(
    state: AppState,
    commandType: string,
    payload: Record<string, unknown>
  ): Command {
    switch (commandType) {
      case 'UpdateDocumentCommand':
        return UpdateDocumentCommand.fromPayload(state, payload);
      case 'AddTaskCommand':
        return AddTaskCommand.fromPayload(state, payload);
      case 'CompleteTaskCommand':
        return CompleteTaskCommand.fromPayload(state, payload);
      case 'DeleteTaskCommand':
        return DeleteTaskCommand.fromPayload(state, payload);
      case 'BulkDeleteTasksCommand':
        return BulkDeleteTasksCommand.fromPayload(state, payload);
      default:
        throw new Error(`Unknown command_type in log: ${commandType}`);
    }
  }
}
