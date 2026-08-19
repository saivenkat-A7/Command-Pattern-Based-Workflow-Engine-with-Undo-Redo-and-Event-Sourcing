import { Command } from './Command';
import { AppState } from '../state/AppState';

/**
 * Updates the document's content.
 * previousContent is captured at construction time so undo() is a simple
 * revert — no Memento object needed since the "state" is a single scalar.
 */
export class UpdateDocumentCommand implements Command {
  public readonly type = 'UpdateDocumentCommand';

  constructor(
    private readonly state: AppState,
    private readonly previousContent: string,
    private readonly newContent: string
  ) {}

  execute(): void {
    this.state.document.content = this.newContent;
  }

  undo(): void {
    this.state.document.content = this.previousContent;
  }

  toPayload(): Record<string, unknown> {
    return {
      previousContent: this.previousContent,
      newContent: this.newContent,
    };
  }

  static fromPayload(state: AppState, payload: Record<string, unknown>): UpdateDocumentCommand {
    return new UpdateDocumentCommand(
      state,
      payload.previousContent as string,
      payload.newContent as string
    );
  }
}
