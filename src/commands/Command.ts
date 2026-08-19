/**
 * The Command interface (Command Pattern).
 *
 * Every user action is turned into a stand-alone object implementing this
 * interface. This decouples "what triggered the action" (the API layer)
 * from "how the action is performed" (the concrete command), and gives
 * every action a symmetric, reversible undo() counterpart.
 */
export interface Command {
  /** Unique discriminator used for serialization / deserialization. */
  readonly type: string;

  /** Applies the command to the given application state. */
  execute(): void;

  /** Reverts exactly what execute() did, restoring prior state. */
  undo(): void;

  /**
   * Serializes the command to a JSON-safe payload for the event log.
   * Must contain everything needed for CommandFactory to reconstruct
   * an equivalent command object (including any memento data required
   * for undo() to work after a replay).
   */
  toPayload(): Record<string, unknown>;
}

/** Shape of a single line written to command_log.jsonl */
export interface CommandLogEntry {
  command_type: string;
  payload: Record<string, unknown>;
  timestamp: string;
}
