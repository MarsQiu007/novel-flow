// Export all project detail sub-components
export { default as ProjectHeader } from './ProjectHeader.vue'
export { default as ProjectWorkflowProgress } from './ProjectWorkflowProgress.vue'
export { default as ProjectAgentMainPanel } from './ProjectAgentMainPanel.vue'
export { default as ProjectChapterViewer } from './ProjectChapterViewer.vue'
export { default as ProjectSidebarTabs } from './ProjectSidebarTabs.vue'
export { default as ProjectChatPanel } from './ProjectChatPanel.vue'
export { default as ProjectWorkflowBoard } from './ProjectWorkflowBoard.vue'

// Re-export types for use in parent component
export type { RevisionPlan, WorkflowOverview } from './types'

// Re-export workflow types for use in components
export {
  type WorkflowPanelNode,
  type WorkflowNodeGroup,
  type WorkflowStageKey,
  type WorkflowBlueprintNode,
  type WorkflowCycleDisplay,
  type ChapterLoopTimelineItem,
} from '../projectDetailWorkflow'