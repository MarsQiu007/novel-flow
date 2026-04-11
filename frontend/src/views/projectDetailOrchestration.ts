export interface WorkflowTickState {
  projectId: number
  currentStep: number
  status?: string
  progress?: number
  reason?: string
  nodeId?: string
  validationIssues?: string[]
}

export function shouldLoadInitialOutline(params: {
  workflowState: WorkflowTickState | null | undefined
  projectId: number
  outlineReady: boolean
}): boolean {
  return !!params.workflowState
    && params.workflowState.projectId === params.projectId
    && params.outlineReady
}

export function deriveInitialOutlinePending(status?: string): boolean {
  return status === 'connected' || status === 'pending' || status === 'running' || status === 'rollback'
}

export function isSameWorkflowTick(previous: WorkflowTickState | null | undefined, state: WorkflowTickState): boolean {
  return !!previous
    && state.projectId === previous.projectId
    && state.currentStep === previous.currentStep
    && state.status === previous.status
    && state.progress === previous.progress
    && state.reason === previous.reason
    && state.nodeId === previous.nodeId
    && sameIssues(state.validationIssues, previous.validationIssues)
}

function sameIssues(current?: string[], next?: string[]): boolean {
  const currentIssues = current ?? []
  const nextIssues = next ?? []
  return currentIssues.length === nextIssues.length
    && currentIssues.every((issue, index) => issue === nextIssues[index])
}

export function planWorkflowSideEffects(params: {
  state: WorkflowTickState
  previous: WorkflowTickState | null | undefined
  hasOutline: boolean
}) {
  const stepChanged = params.state.currentStep !== params.previous?.currentStep

  return {
    syncAgents: true,
    reloadWorkflowOverview: true,
    outlinePending: !params.hasOutline && deriveInitialOutlinePending(params.state.status),
    reloadOutline: params.state.currentStep >= 2 && stepChanged,
    reloadCharacters: params.state.currentStep >= 3 && stepChanged,
    scheduleChapterRefresh: params.state.currentStep >= 5 && (
      !params.previous
      || params.state.currentStep !== params.previous.currentStep
      || params.state.nodeId !== params.previous.nodeId
      || params.state.status !== params.previous.status
    ),
    completionRefresh: params.state.status === 'completed' && params.previous?.status !== 'completed',
    cancelChapterRefresh: params.state.status === 'completed' && params.previous?.status !== 'completed',
  }
}
