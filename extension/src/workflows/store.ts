import { WorkflowActionWithId } from '../modelOrchestrator';

const pendingActions = new Map<string, WorkflowActionWithId>();

export function addWorkflowActions(actions: WorkflowActionWithId[]): void {
  actions.forEach(action => {
    pendingActions.set(action.id, action);
  });
}

export function getWorkflowAction(id: string): WorkflowActionWithId | undefined {
  return pendingActions.get(id);
}

export function removeWorkflowAction(id: string): void {
  pendingActions.delete(id);
}

export function hasWorkflowAction(id: string): boolean {
  return pendingActions.has(id);
}

export function clearWorkflowActions(): void {
  pendingActions.clear();
}
