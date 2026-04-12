import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { Project, CreateProjectInput, NovelCreationProgress, WorkflowStatusPayload } from '@/types'
import { api } from '@/utils/api'

export const useProjectStore = defineStore('project', () => {
  const currentProject = ref<Project | null>(null)
  const projects = ref<Project[]>([])
  const isCreating = ref(false)
  const creationProgress = ref<NovelCreationProgress | null>(null)

  async function createProject(input: CreateProjectInput): Promise<Project> {
    isCreating.value = true

    try {
      const project = await api.post('/api/projects', input)
      upsertProject(project)
      currentProject.value = project

      return project
    } finally {
      isCreating.value = false
    }
  }

  async function fetchProjects(): Promise<Project[]> {
    const list = await api.get('/api/projects')
    projects.value = list
    return list
  }

  async function fetchProject(id: number): Promise<Project> {
    const project = await api.get(`/api/projects/${id}`)
    upsertProject(project)
    currentProject.value = project

    return project
  }

  function upsertProject(project: Project) {
    const index = projects.value.findIndex((item) => item.id === project.id)
    if (index >= 0) {
      projects.value[index] = project
    } else {
      projects.value.unshift(project)
    }
  }

  function removeProject(id: number) {
    projects.value = projects.value.filter((project) => project.id !== id)
    if (currentProject.value?.id === id) {
      currentProject.value = null
    }
  }

  function mapWorkflowStatusToProjectStatus(status: WorkflowStatusPayload['status']): Project['status'] {
    if (status === 'completed') {
      return 'completed'
    }

    if (status === 'paused' || status === 'failed') {
      return 'paused'
    }

    return 'in_progress'
  }

  function applyWorkflowStatus(status: WorkflowStatusPayload) {
    const patch: Partial<Project> = {
      status: mapWorkflowStatusToProjectStatus(status.status),
      workflowStatus: status.status,
      workflowStep: status.currentStep,
      workflowProgress: status.progress,
      workflowCurrentVolumeNumber: status.currentVolumeNumber,
      workflowCurrentChapterNumber: status.currentChapterNumber,
      workflowCurrentVolumeChapterTarget: status.currentVolumeChapterTarget,
      workflowTotalVolumes: status.totalVolumes,
      workflowTotalChaptersGenerated: status.totalChaptersGenerated,
      workflowTotalChaptersTarget: status.totalChaptersTarget,
      workflowReason: status.reason,
      workflowUpdatedAt: status.updatedAt,
    }

    if (currentProject.value?.id === status.projectId) {
      currentProject.value = { ...currentProject.value, ...patch }
    }

    const index = projects.value.findIndex((project) => project.id === status.projectId)
    if (index >= 0) {
      projects.value[index] = { ...projects.value[index], ...patch }
    }
  }

  function syncProject(project: Project) {
    upsertProject(project)
    currentProject.value = project
  }

  function updateCreationProgress(progress: NovelCreationProgress) {
    creationProgress.value = progress
  }

  function clearCurrentProject() {
    currentProject.value = null
    creationProgress.value = null
  }

  return {
    currentProject,
    projects,
    isCreating,
    creationProgress,
    createProject,
    fetchProjects,
    fetchProject,
    upsertProject,
    removeProject,
    applyWorkflowStatus,
    syncProject,
    updateCreationProgress,
    clearCurrentProject
  }
})
