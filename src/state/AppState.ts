/**
 * Domain model for the application.
 * Two simple parts, as specified in the task PDF:
 *   1. Document -> { content: string }
 *   2. Task list -> Task[] where Task = { id, text, completed }
 */

export interface Task {
  id: string;
  text: string;
  completed: boolean;
}

export interface Document {
  content: string;
}

export interface StateSnapshot {
  document: Document;
  tasks: Task[];
}

/**
 * Holds the single in-memory source of truth for the application.
 * Commands mutate this object directly via execute()/undo().
 * This class purposefully contains NO business logic beyond simple
 * accessors/mutators — all business rules live inside Command objects.
 */
export class AppState {
  public document: Document;
  public tasks: Task[];

  constructor() {
    this.document = { content: '' };
    this.tasks = [];
  }

  /** Returns a deep-cloned, read-only snapshot safe for serialization / API responses. */
  public getSnapshot(): StateSnapshot {
    return {
      document: { content: this.document.content },
      tasks: this.tasks.map((t) => ({ ...t })),
    };
  }

  public findTaskIndex(taskId: string): number {
    return this.tasks.findIndex((t) => t.id === taskId);
  }

  public findTask(taskId: string): Task | undefined {
    return this.tasks.find((t) => t.id === taskId);
  }
}
