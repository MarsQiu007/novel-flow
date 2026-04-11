export type ProjectWorkflowNodeStatus = 'pending' | 'running' | 'completed' | 'failed' | 'paused' | 'rollback'

const projectStatusLabels: Record<string, string> = {
  idle: '待执行',
  running: '执行中',
  completed: '已完成',
  failed: '失败',
  in_progress: '创作中',
  paused: '已暂停',
}

const workflowStatusLabels: Record<string, string> = {
  pending: '待开始',
  running: '执行中',
  paused: '已暂停',
  failed: '失败',
  completed: '已完成',
  rollback: '回滚中',
  connected: '已连接',
}

const characterTypeLabels: Record<string, string> = {
  protagonist: '主角',
  mentor: '导师角色',
  love_interest: '感情线角色',
  rival: '对手角色',
  friend: '好友角色',
  main: '核心角色',
  supporting: '配角',
  antagonist: '反派角色',
}

const nodeStatusLabels: Record<ProjectWorkflowNodeStatus, string> = {
  pending: '未开始',
  running: '执行中',
  completed: '已完成',
  failed: '失败',
  paused: '已暂停',
  rollback: '回滚中',
}

const chapterStatusLabels: Record<string, string> = {
  planned: '计划中',
  in_progress: '创作中',
  completed: '已完成',
}

export function formatProjectWordCount(count: number): string {
  if (!count) return '0字'
  if (count >= 10000) {
    return `${(count / 10000).toFixed(1)}万字`
  }
  return `${count}字`
}

export function formatProjectDateTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString('zh-CN', {
    hour12: false,
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function getProjectStatusLabel(status?: string): string {
  return projectStatusLabels[status || ''] || status || '未知'
}

export function getProjectWorkflowStatusLabel(status?: string): string {
  return workflowStatusLabels[status || ''] || status || '未知'
}

export function getProjectCharacterTypeLabel(type?: string): string {
  if (!type) return '未分类角色'
  return characterTypeLabels[type] || type
}

export function getProjectNodeStatusLabel(status?: ProjectWorkflowNodeStatus): string {
  return status ? nodeStatusLabels[status] : '未知'
}

export function getProjectChapterStatusLabel(status: string): string {
  return chapterStatusLabels[status] || status
}
