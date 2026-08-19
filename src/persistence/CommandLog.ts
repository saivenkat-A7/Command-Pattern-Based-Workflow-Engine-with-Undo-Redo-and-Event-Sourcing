import * as fs from 'fs';
import * as path from 'path';
import { Command, CommandLogEntry } from '../commands/Command';

/**
 * Append-only, durable event log (Event Sourcing).
 *
 * Rather than persisting current state, we persist the sequence of commands
 * that produced it. State is derived by replaying the log from the start.
 * Format: JSON Lines (.jsonl) — one self-contained JSON object per line.
 */
export class CommandLog {
  private readonly filePath: string;

  constructor(filePath: string) {
    this.filePath = filePath;
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  /** Serializes and appends a command to the log file. */
  append(command: Command): void {
    const entry: CommandLogEntry = {
      command_type: command.type,
      payload: command.toPayload(),
      timestamp: new Date().toISOString(),
    };
    fs.appendFileSync(this.filePath, JSON.stringify(entry) + '\n', 'utf-8');
  }

  /** Returns true if a log file already exists on disk. */
  exists(): boolean {
    return fs.existsSync(this.filePath);
  }

  /** Reads and parses every line in the log file, in order. */
  readAll(): CommandLogEntry[] {
    if (!this.exists()) {
      return [];
    }
    const raw = fs.readFileSync(this.filePath, 'utf-8');
    return raw
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .map((line) => JSON.parse(line) as CommandLogEntry);
  }
}
