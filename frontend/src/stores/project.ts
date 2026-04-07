import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { Project, CreateProjectInput, NovelCreationProgress } from '@/types'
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
      currentProject.value = project
      projects.value.push(project)

      return project
    } finally {
      isCreating.value = false
    }
  }

  async function fetchProject(id: number): Promise<Project> {
    const project = await api.get(`/api/projects/${id}`)
    currentProject.value = project

    return project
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
    fetchProject,
    updateCreationProgress,
    clearCurrentProject
  }
})
