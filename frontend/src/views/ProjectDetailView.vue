<template>
  <div class="project-detail page-shell">
    <!-- 标题栏 -->
    <header class="project-header editor-surface">
      <div class="header-left">
          <button @click="goBack" class="btn btn-text btn-back">← 返回</button>
        <div class="project-info">
          <h1>{{ project?.name || '加载中...' }}</h1>
          <p class="project-meta">
            <span>{{ project?.genre }}</span>
            <span>•</span>
            <span>{{ formatWordCount(project?.targetWordCountOptimal || 0) }}</span>
            <span>•</span>
            <span :class="['status', project?.status]">{{ getStatusLabel(project?.status) }}</span>
          </p>
        </div>
      </div>
      <div class="header-actions">
        <button
          v-if="canPauseWorkflow"
          @click="pauseWorkflow"
          :disabled="workflowActionLoading"
          class="btn-secondary"
        >
          {{ workflowActionLoading ? '处理中...' : '暂停工作流' }}
        </button>
        <button
          v-if="canResumeWorkflow"
          @click="resumeWorkflow"
          :disabled="workflowActionLoading"
          class="btn-secondary"
        >
          {{ workflowActionLoading ? '处理中...' : '恢复工作流' }}
        </button>
        <button @click="showChatDialog = true" class="btn-primary">
          💬 与Agent对话
        </button>
      </div>
    </header>

    <div class="project-workbench">
      <main class="editor-main">
        <section class="editor-main__surface editor-surface manuscript-stage">
          <div class="manuscript-stage__header">
            <div>
              <p class="manuscript-stage__eyebrow">{{ manuscriptEyebrow }}</p>
              <h2>{{ manuscriptTitle }}</h2>
              <p class="manuscript-stage__description">{{ manuscriptDescription }}</p>
            </div>
            <button
              v-if="showChapterDialog"
              @click="closeChapterDialog"
              class="btn-text manuscript-stage__close"
            >
              收起正文
            </button>
          </div>

          <div class="manuscript-stage__body">
            <div v-if="activeTab === 'agents'" class="agent-main-panel">
              <div class="agent-status agent-status--main">
                <div class="agent-status__header">
                  <div>
                    <h2>🤖 Agent 执行总览</h2>
                    <p>左侧主面板承载完整流程图，右侧只保留辅助状态，阅读路径更稳定。</p>
                  </div>
                  <span v-if="workflowState" class="agent-status__step">步骤 {{ workflowState.currentStep }}/8</span>
                </div>

                <div v-if="!workflowState && agents.length === 0 && !workflowOverview" class="empty-state">
                  <p>等待 Agent 启动...</p>
                </div>

                <div v-else class="agent-dashboard agent-dashboard--main">
                  <div class="agent-dashboard__rail">
                    <section class="agent-card agent-card--section">
                      <div class="agent-history__header">
                        <strong>运行中节点</strong>
                        <span>{{ runningWorkflowNodes.length }} 个节点</span>
                      </div>

                      <div v-if="runningWorkflowNodes.length" class="agent-running-list">
                        <article v-for="node in runningWorkflowNodes" :key="`main-running-${node.nodeId}`" class="agent-running-item">
                          <div class="agent-running-item__top">
                            <div>
                              <strong>{{ node.label }}</strong>
                              <p>{{ node.hint }}</p>
                            </div>
                            <span :class="['status-badge', node.status]">{{ getNodeStatusLabel(node.status) }}</span>
                          </div>

                          <div class="agent-progress agent-progress--compact">
                            <div class="progress-bar">
                              <div class="progress-fill" :style="{ width: `${node.progress}%` }"></div>
                            </div>
                            <span class="progress-text">{{ node.progress }}%</span>
                          </div>

                          <div class="agent-running-item__meta">
                            <span>节点 {{ node.nodeId }}</span>
                            <span>步骤 {{ node.step }}</span>
                            <span>已调用 {{ node.callCount }} 次</span>
                          </div>
                        </article>
                      </div>

                      <p v-else class="agent-empty-hint">当前没有运行中的节点，下一次状态推送到达后会自动更新。</p>
                    </section>

                    <section class="agent-card agent-card--section workflow-rail-card">
                      <div class="agent-history__header">
                        <strong>流程图</strong>
                        <span>{{ completedNodeCount }}/{{ workflowNodes.length }} 节点完成</span>
                      </div>

                      <div class="workflow-overview__stats">
                        <div class="workflow-overview__stat">
                          <span class="workflow-overview__label">总调用次数</span>
                          <strong class="workflow-overview__value">{{ workflowOverview?.totalIterations ?? totalNodeCalls }}</strong>
                        </div>
                        <div class="workflow-overview__stat">
                          <span class="workflow-overview__label">回滚次数</span>
                          <strong class="workflow-overview__value">{{ workflowOverview?.rollbackCount ?? 0 }}</strong>
                        </div>
                        <div class="workflow-overview__stat">
                          <span class="workflow-overview__label">整体进度</span>
                          <strong class="workflow-overview__value">{{ workflowState?.progress ?? workflowOverview?.progress ?? 0 }}%</strong>
                        </div>
                      </div>

                      <div class="workflow-stage-legend">
                        <span v-for="group in workflowNodeGroups" :key="`legend-${group.key}`" class="workflow-stage-chip">
                          <strong>{{ group.label }}</strong>
                          <span>{{ group.description }}</span>
                        </span>
                      </div>

                      <div class="workflow-graph workflow-graph--grid">
                        <article
                          v-for="(node, index) in workflowNodes"
                          :key="`main-${node.nodeId}`"
                          :class="['workflow-node', 'workflow-node--grid', `workflow-node--${node.status}`, { 'workflow-node--current': node.isCurrent }]"
                        >
                          <div class="workflow-node__anchor"></div>

                          <div class="workflow-node__top">
                            <div class="workflow-node__title">
                              <span class="workflow-node__index">{{ node.nodeId }}</span>
                              <div>
                                <span class="workflow-node__stage">{{ workflowStageMeta[node.stage].label }}</span>
                                <strong>{{ node.label }}</strong>
                                <p>{{ node.hint }}</p>
                              </div>
                            </div>
                            <span :class="['status-badge', node.status]">{{ getNodeStatusLabel(node.status) }}</span>
                          </div>

                          <div class="agent-progress agent-progress--compact">
                            <div class="progress-bar">
                              <div class="progress-fill" :style="{ width: `${node.progress}%` }"></div>
                            </div>
                            <span class="progress-text">{{ node.progress }}%</span>
                          </div>

                          <div class="workflow-node__meta">
                            <span>步骤 {{ node.step }}</span>
                            <span>已调用 {{ node.callCount }} 次</span>
                          </div>

                          <div v-if="index < workflowNodes.length - 1" class="workflow-node__flow workflow-node__flow--grid">
                            <span
                              :class="[
                                'workflow-node__connector',
                                'workflow-node__connector--grid',
                                { 'workflow-node__connector--active': node.callCount > 0 || node.isCurrent },
                              ]"
                            >
                              {{ index % 2 === 0 ? '→' : '↙' }}
                            </span>
                          </div>
                        </article>
                      </div>
                    </section>
                  </div>

                  <section class="agent-card agent-card--current">
                    <template v-if="currentAgentNode">
                      <div class="agent-header">
                        <div>
                          <h3>{{ currentAgentPanelTitle }}</h3>
                          <p class="agent-current__hint">{{ currentAgentNode.hint }}</p>
                        </div>
                        <span :class="['status-badge', currentAgentNode.status]">{{ getNodeStatusLabel(currentAgentNode.status) }}</span>
                      </div>

                      <div class="agent-focus__hero">
                        <strong>{{ currentAgentNode.label }}</strong>
                        <span>节点 {{ currentAgentNode.nodeId }} · 步骤 {{ currentAgentNode.step }}</span>
                      </div>

                      <div class="agent-progress agent-progress--current">
                        <div class="progress-bar">
                          <div class="progress-fill" :style="{ width: `${currentAgentNode.progress}%` }"></div>
                        </div>
                        <span class="progress-text">{{ currentAgentNode.progress }}%</span>
                      </div>

                      <div class="agent-focus__metrics">
                        <div class="agent-focus__metric">
                          <span>调用次数</span>
                          <strong>{{ currentAgentNode.callCount }}</strong>
                        </div>
                        <div class="agent-focus__metric">
                          <span>整体进度</span>
                          <strong>{{ workflowState?.progress ?? workflowOverview?.progress ?? currentAgentNode.progress }}%</strong>
                        </div>
                        <div class="agent-focus__metric">
                          <span>最近更新</span>
                          <strong>{{ currentWorkflowUpdatedLabel }}</strong>
                        </div>
                        <div class="agent-focus__metric">
                          <span>质量分</span>
                          <strong>{{ currentAgent?.qualityScore ?? workflowOverview?.lastQualityScore ?? '—' }}</strong>
                        </div>
                      </div>

                      <p v-if="workflowState?.reason" class="agent-focus__reason">{{ workflowState.reason }}</p>

                      <div v-if="workflowState?.validationIssues?.length" class="agent-history">
                        <div class="agent-history__header">
                          <strong>校验反馈</strong>
                          <span>{{ workflowState.validationIssues.length }} 条</span>
                        </div>
                        <ul class="workflow-alert__issues">
                          <li v-for="(issue, idx) in workflowState.validationIssues" :key="`main-validation-${idx}`">{{ issue }}</li>
                        </ul>
                      </div>

                      <div v-if="recentWorkflowNodes.length" class="agent-history">
                        <div class="agent-history__header">
                          <strong>最近经过的节点</strong>
                          <span>帮助判断上下游关系</span>
                        </div>
                        <div class="agent-history__list">
                          <div v-for="node in recentWorkflowNodes" :key="`main-recent-${node.nodeId}`" class="agent-history__item">
                            <div>
                              <strong>{{ node.label }}</strong>
                              <p>节点 {{ node.nodeId }} · 已调用 {{ node.callCount }} 次</p>
                            </div>
                            <span :class="['status-badge', node.status]">{{ getNodeStatusLabel(node.status) }}</span>
                          </div>
                        </div>
                      </div>

                      <div v-if="upcomingWorkflowNodes.length" class="agent-queue">
                        <div class="agent-history__header">
                          <strong>后续节点</strong>
                          <span>当前 Agent 完成后继续推进</span>
                        </div>
                        <div class="agent-queue__chips">
                          <span v-for="node in upcomingWorkflowNodes" :key="`main-next-${node.nodeId}`" class="agent-queue__chip">
                            {{ node.nodeId }} · {{ node.label }}
                          </span>
                        </div>
                      </div>
                    </template>

                    <div v-else class="empty-state">
                      <p>当前还没有可以聚焦的 Agent。</p>
                    </div>
                  </section>
                </div>
              </div>
            </div>

            <div v-else-if="activeTab === 'characters'" class="character-main-panel">
              <div v-if="showCharactersLoading" class="loading">人物加载中...</div>
              <div v-else-if="selectedCharacter" class="character-detail panel-surface">
                <div class="character-detail__header">
                  <div>
                    <p class="character-detail__eyebrow">人物卡片</p>
                    <h2>{{ selectedCharacter.name }}</h2>
                    <p class="character-detail__type">{{ getCharacterTypeLabel(selectedCharacter.characterType) }}</p>
                  </div>
                  <span v-if="selectedCharacter.qualityScore" class="character-detail__quality">
                    质量 {{ selectedCharacter.qualityScore }}/100
                  </span>
                </div>

                <div class="character-detail__body editor-copy">
                  <p>{{ selectedCharacter.profile }}</p>
                </div>
              </div>
              <div v-else class="manuscript-empty editor-copy">
                <p class="manuscript-empty__lead">当前还没有可展示的人物卡片。</p>
                <p>右侧人物列表加载完成后，点击任意角色即可在这里查看完整信息。</p>
              </div>
            </div>

            <div v-else-if="showChapterDialog" class="chapter-dialog chapter-dialog--inline">
              <div class="chapter-dialog__header">
                <div>
                  <p v-if="selectedChapter" class="chapter-dialog__eyebrow">
                    卷{{ selectedChapter.volumeNumber }}-第{{ selectedChapter.chapterNumber }}章
                  </p>
                  <h2>{{ selectedChapter?.name || '章节正文' }}</h2>
                </div>
              </div>

              <div v-if="selectedChapter" class="chapter-dialog__meta">
                <span :class="['chapter-status', selectedChapter.status]">
                  {{ getChapterStatusLabel(selectedChapter.status) }}
                </span>
                <span>{{ formatWordCount(selectedChapter.actualWordCount || 0) }}</span>
                <span v-if="selectedChapterContent?.qualityScore">质量：{{ selectedChapterContent.qualityScore }}/100</span>
              </div>

              <div class="chapter-dialog__body">
                <div v-if="loadingChapterContent" class="loading">正文加载中...</div>
                <div v-else-if="chapterContentError" class="empty-state">
                  <p>{{ chapterContentError }}</p>
                </div>
                <div v-else-if="selectedChapterContent" class="chapter-dialog__content">
                  <p class="chapter-dialog__summary">
                    生成字数：{{ formatWordCount(selectedChapterContent.wordCount) }}
                    <span v-if="selectedChapterContent.generationTimestamp">
                      · 最近生成于 {{ formatDateTime(selectedChapterContent.generationTimestamp) }}
                    </span>
                  </p>
                  <pre class="chapter-dialog__text">{{ selectedChapterContent.chapterText }}</pre>
                </div>
                <div v-else class="empty-state">
                  <p>该章节正文尚未生成，请稍后再来查看。</p>
                </div>
              </div>
            </div>

            <div v-else-if="showOutlineLoading" class="loading">大纲加载中...</div>
            <div v-else-if="outline" class="outline-content outline-content--main manuscript-surface editor-copy">
              <div class="outline-section">
                <h3>主线剧情</h3>
                <div class="outline-text outline-text--markdown" v-html="renderMarkdown(outline.mainPlot)"></div>
              </div>
              <div class="outline-section">
                <h3>世界观设定</h3>
                <div class="outline-text outline-text--markdown" v-html="renderMarkdown(outline.worldSetting)"></div>
              </div>
              <div class="outline-meta">
                <span>卷数: {{ outline.volumeCount }}</span>
                <span>章节: {{ outline.totalChapters }}</span>
                <span>质量: {{ outline.qualityScore }}/100</span>
              </div>
            </div>

            <div v-else class="manuscript-empty editor-copy">
              <p class="manuscript-empty__lead">
                {{ outlinePending ? '大纲仍在生成中，右侧工具栏会持续刷新状态。' : '当前还没有可展开的正文。' }}
              </p>
              <p>
                你可以先在右侧查看 Agent 进度、章节计划与人物设定；章节生成完成后，点击章节即可在这里进入阅读视图。
              </p>
            </div>
          </div>
        </section>
      </main>

      <aside class="editor-sidebar">
        <div class="editor-sidebar__stack">
          <div v-if="workflowState" class="workflow-summary editor-surface workflow-summary--compact tool-surface editor-sidebar__panel">
            <div class="workflow-summary__grid">
              <div class="workflow-summary__item">
                <span class="workflow-summary__label">工作流状态</span>
                <strong class="workflow-summary__value">{{ getWorkflowStatusLabel(workflowState.status) }}</strong>
              </div>
              <div class="workflow-summary__item">
                <span class="workflow-summary__label">当前步骤</span>
                <strong class="workflow-summary__value">{{ getWorkflowStepLabel(workflowState.currentStep) }}</strong>
              </div>
              <div class="workflow-summary__item">
                <span class="workflow-summary__label">整体进度</span>
                <strong class="workflow-summary__value">{{ workflowState.progress }}%</strong>
              </div>
            </div>
            <div class="progress-bar workflow-summary__progress">
              <div class="progress-fill" :style="{ width: `${workflowState.progress}%` }"></div>
            </div>
            <p v-if="workflowState.reason" class="workflow-summary__reason">
              {{ workflowState.reason }}
            </p>
          </div>

          <div
            v-if="workflowState && ['failed', 'paused', 'rollback'].includes(workflowState.status)"
            :class="['workflow-alert', `workflow-alert--${workflowState.status}`, 'editor-sidebar__panel']"
          >
            <div class="workflow-alert__header">
              <span class="workflow-alert__icon">
                {{ workflowState.status === 'failed' ? '✗' : '!' }}
              </span>
              <span class="workflow-alert__title">
                {{ workflowState.status === 'failed' ? '执行失败' :
                   workflowState.status === 'paused' ? '工作流已暂停' : '执行回滚' }}
              </span>
            </div>
            <p class="workflow-alert__reason">
              {{ workflowState.reason || '未知原因' }}
            </p>
            <ul
              v-if="workflowState.validationIssues?.length"
              class="workflow-alert__issues"
            >
              <li
                v-for="(issue, idx) in workflowState.validationIssues"
                :key="idx"
              >{{ issue }}</li>
            </ul>
          </div>

          <div class="tabs editor-surface tool-surface editor-sidebar__panel">
            <button
              v-for="tab in tabs"
              :key="tab.id"
              :class="['tab', { active: activeTab === tab.id }]"
              @click="activeTab = tab.id"
            >
              {{ tab.label }}
            </button>
          </div>

          <div v-if="activeTab === 'agents'" class="tab-content panel-surface tool-panel tool-surface editor-sidebar__panel agent-sidebar-panel">
            <div class="agent-status agent-status--sidebar">
              <div class="agent-history__header">
                <strong>当前 Agent</strong>
                <span>{{ currentAgentNode ? '聚焦执行体' : '等待启动' }}</span>
              </div>

              <template v-if="currentAgentNode">
                <div class="agent-card agent-card--current agent-card--sidebar-focus">
                  <div class="agent-header">
                    <div>
                      <h3>{{ currentAgentNode.label }}</h3>
                      <p class="agent-current__hint">{{ currentAgentNode.hint }}</p>
                    </div>
                    <span :class="['status-badge', currentAgentNode.status]">{{ getNodeStatusLabel(currentAgentNode.status) }}</span>
                  </div>

                  <div class="agent-progress agent-progress--current">
                    <div class="progress-bar">
                      <div class="progress-fill" :style="{ width: `${currentAgentNode.progress}%` }"></div>
                    </div>
                    <span class="progress-text">{{ currentAgentNode.progress }}%</span>
                  </div>

                  <div class="agent-focus__metrics agent-focus__metrics--sidebar">
                    <div class="agent-focus__metric">
                      <span>调用次数</span>
                      <strong>{{ currentAgentNode.callCount }}</strong>
                    </div>
                    <div class="agent-focus__metric">
                      <span>最近更新</span>
                      <strong>{{ currentWorkflowUpdatedLabel }}</strong>
                    </div>
                  </div>
                </div>

                <div v-if="workflowState?.validationIssues?.length" class="agent-history">
                  <div class="agent-history__header">
                    <strong>校验反馈</strong>
                    <span>{{ workflowState.validationIssues.length }} 条</span>
                  </div>
                  <ul class="workflow-alert__issues">
                    <li v-for="(issue, idx) in workflowState.validationIssues" :key="`sidebar-validation-${idx}`">{{ issue }}</li>
                  </ul>
                </div>
              </template>

              <div v-else class="empty-state">
                <p>当前没有可展示的 Agent，左侧主面板会在流程启动后展示完整流程图。</p>
              </div>
            </div>
          </div>

          <div v-if="activeTab === 'outline'" class="tab-content editor-sidebar__panel">
            <div v-if="showOutlineLoading" class="loading">加载中...</div>
            <div v-else-if="!outline" class="empty-state">
              <p>{{ outlinePending ? '大纲生成中，正在自动刷新...' : '大纲尚未生成' }}</p>
            </div>
            <div v-else class="outline-toc panel-surface tool-panel tool-surface">
              <h2>📖 大纲概览</h2>
              
              <div class="outline-toc__stats">
                <div class="outline-stat">
                  <span class="outline-stat__value">{{ outline.volumeCount }}</span>
                  <span class="outline-stat__label">卷</span>
                </div>
                <div class="outline-stat">
                  <span class="outline-stat__value">{{ outline.totalChapters }}</span>
                  <span class="outline-stat__label">章节</span>
                </div>
                <div class="outline-stat">
                  <span class="outline-stat__value">{{ outline.qualityScore }}</span>
                  <span class="outline-stat__label">质量分</span>
                </div>
              </div>

              <div class="outline-toc__nav">
                <h3>📑 内容导航</h3>
                <div class="outline-toc__item" @click="scrollToOutlineSection('mainPlot')">
                  <span class="outline-toc__icon">📝</span>
                  <div class="outline-toc__preview">
                    <strong>主线剧情</strong>
                    <p>{{ truncateMarkdown(outline.mainPlot, 80) }}</p>
                  </div>
                  <span class="outline-toc__arrow">→</span>
                </div>
                <div class="outline-toc__item" @click="scrollToOutlineSection('worldSetting')">
                  <span class="outline-toc__icon">🌍</span>
                  <div class="outline-toc__preview">
                    <strong>世界观设定</strong>
                    <p>{{ truncateMarkdown(outline.worldSetting, 80) }}</p>
                  </div>
                  <span class="outline-toc__arrow">→</span>
                </div>
              </div>

              <p class="outline-toc__hint">点击导航项跳转至左侧详细内容</p>
            </div>
          </div>

          <div v-if="activeTab === 'characters'" class="tab-content editor-sidebar__panel">
            <div v-if="showCharactersLoading" class="loading">加载中...</div>
            <div v-else-if="characters.length === 0" class="empty-state">
              <p>人物尚未生成</p>
            </div>
            <div v-else class="characters-list panel-surface tool-panel tool-surface">
              <div 
                v-for="group in groupedCharacters" 
                :key="group.type" 
                class="character-group"
              >
                <div class="character-group__header">
                  <span class="character-group__icon">{{ group.icon }}</span>
                  <h3 class="character-group__title">{{ group.label }}</h3>
                  <span class="character-group__count">{{ group.characters.length }}</span>
                </div>
                <div class="character-group__list">
                  <div 
                    v-for="char in group.characters" 
                    :key="char.id" 
                    :class="['character-card', 'character-card--compact', { 'character-card--active': selectedCharacter?.id === char.id }]"
                    role="button"
                    tabindex="0"
                    @click="selectCharacter(char)"
                    @keydown.enter.prevent="selectCharacter(char)"
                    @keydown.space.prevent="selectCharacter(char)"
                  >
                    <h4 class="character-card__name">{{ char.name }}</h4>
                    <p class="character-card__profile">{{ truncateText(char.profile, 120) }}</p>
                    <div v-if="char.qualityScore" class="character-card__quality">
                      质量: {{ char.qualityScore }}/100
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div v-if="activeTab === 'chapters'" class="tab-content editor-sidebar__panel">
            <div v-if="showChaptersLoading" class="loading">加载中...</div>
            <div v-else-if="chapters.length === 0" class="empty-state">
              <p>章节尚未生成</p>
            </div>
            <div v-else class="chapters-list panel-surface tool-panel tool-surface chapters-list--sidebar">
              <div
                v-for="chapter in chapters"
                :key="chapter.id"
                class="chapter-item"
                :class="{
                  'chapter-item--locked': chapter.status !== 'completed',
                  'chapter-item--active': selectedChapter?.id === chapter.id && showChapterDialog,
                }"
                role="button"
                tabindex="0"
                @click="openChapter(chapter)"
                @keydown.enter.prevent="openChapter(chapter)"
                @keydown.space.prevent="openChapter(chapter)"
              >
                <div class="chapter-info">
                  <span class="chapter-number">
                    卷{{ chapter.volumeNumber }}-第{{ chapter.chapterNumber }}章
                  </span>
                  <div class="chapter-copy">
                    <h4>{{ chapter.name }}</h4>
                    <p class="chapter-hint">
                      {{ chapter.status === 'completed' ? '点击在左侧打开正文' : '正文生成后可查看' }}
                    </p>
                  </div>
                  <span class="chapter-status" :class="chapter.status">
                    {{ getChapterStatusLabel(chapter.status) }}
                  </span>
                </div>
                <div class="chapter-stats">
                  <span>{{ formatWordCount(chapter.actualWordCount || 0) }}</span>
                </div>
              </div>
            </div>
          </div>

          <div v-if="showChatDialog" class="chat-panel chat-dialog editor-sidebar__panel" @click.stop>
            <div class="chat-header">
              <h2>💬 与Agent对话</h2>
              <button @click="showChatDialog = false" class="btn-close">×</button>
            </div>
            <div class="chat-messages">
              <div v-for="msg in chatMessages" :key="msg.id" :class="['message', msg.role]">
                <div class="message-content">{{ msg.content }}</div>
              </div>
            </div>
            <div class="chat-input">
              <textarea
                v-model="chatInput"
                placeholder="输入您的要求，例如：修改主角性格、调整剧情走向..."
                @keydown.enter.ctrl="sendChat"
              ></textarea>
              <button @click="sendChat" :disabled="!chatInput.trim()" class="btn-send">
                发送
              </button>
            </div>
          </div>
        </div>
      </aside>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useProjectStore } from '@/stores/project'
import { useAgentStore, type WorkflowStatus } from '@/stores/agent'
import { api, ApiError } from '@/utils/api'
import { getAgentLabel, getAgentNameForStep, getWorkflowStepLabel } from '@/utils/workflow'
import { renderMarkdown, truncateMarkdown } from '@/utils/markdown'
import type { Project, Outline, Character, Chapter, ChapterContent, WorkflowNodeId } from '@/types'

const route = useRoute()
const router = useRouter()
const projectStore = useProjectStore()
const agentStore = useAgentStore()
const projectId = Number(route.params.id)

const project = computed(() => projectStore.currentProject)
const agents = computed(() => agentStore.agents)
const workflowActionLoading = ref(false)

const isOutlineReady = computed(() => {
  const state = workflowState.value
  if (!state || state.projectId !== projectId) {
    return false
  }

  return state.currentStep >= 2 || state.status === 'completed'
})

function fallbackWorkflowState(current: Project | null): WorkflowStatus | null {
  if (!current?.workflowStatus) {
    return null
  }

  return {
    projectId: current.id,
    currentStep: current.workflowStep ?? 0,
    status: current.workflowStatus,
    progress: current.workflowProgress ?? 0,
    reason: current.workflowReason,
    updatedAt: current.workflowUpdatedAt ?? current.updatedAt,
  }
}

const workflowState = computed<WorkflowStatus | null>(() => {
  const liveState = agentStore.workflowStatus
  if (liveState && liveState.projectId === projectId && liveState.status !== 'connected') {
    return liveState
  }

  return fallbackWorkflowState(project.value)
})

const canPauseWorkflow = computed(() => {
  const status = workflowState.value?.status ?? project.value?.workflowStatus
  return status === 'running' || project.value?.status === 'in_progress'
})

const canResumeWorkflow = computed(() => {
  const status = workflowState.value?.status ?? project.value?.workflowStatus
  return status === 'paused' || status === 'failed' || status === 'rollback'
})

const activeTab = ref('agents')
const tabs = [
  { id: 'agents', label: '🤖 Agent状态' },
  { id: 'outline', label: '📖 大纲' },
  { id: 'characters', label: '👥 人物' },
  { id: 'chapters', label: '📚 章节' }
]

type WorkflowOverview = {
  projectId: number
  currentStep: string
  currentStepNumber: number
  status: string
  completedSteps: string[]
  progress: number
  totalIterations: number
  rollbackCount: number
  lastQualityScore: number | null
  lastUpdated: number | null
}

type WorkflowStageKey = 'book' | 'volume' | 'chapter'

type WorkflowPanelNodeStatus = 'pending' | 'running' | 'completed' | 'failed' | 'paused' | 'rollback'

type WorkflowPanelNode = {
  nodeId: WorkflowNodeId
  step: number
  stage: WorkflowStageKey
  agentName: string
  label: string
  hint: string
  progress: number
  callCount: number
  status: WorkflowPanelNodeStatus
  isCurrent: boolean
  isRunning: boolean
}

const workflowOverview = ref<WorkflowOverview | null>(null)

const workflowNodeBlueprints: Array<Omit<WorkflowPanelNode, 'progress' | 'callCount' | 'status' | 'isCurrent' | 'isRunning'>> = [
  { nodeId: 'A', step: 1, stage: 'book', agentName: getAgentNameForStep(1), label: getAgentLabel(getAgentNameForStep(1)), hint: '生成主线与最初的大纲骨架。' },
  { nodeId: 'B', step: 2, stage: 'book', agentName: getAgentNameForStep(2), label: getAgentLabel(getAgentNameForStep(2)), hint: '建立阵营关系和核心冲突。' },
  { nodeId: 'C', step: 3, stage: 'book', agentName: getAgentNameForStep(3), label: getAgentLabel(getAgentNameForStep(3)), hint: '补齐主要角色与人物弧线。' },
  { nodeId: 'D', step: 4, stage: 'volume', agentName: getAgentNameForStep(4), label: getAgentLabel(getAgentNameForStep(4)), hint: '规划卷级结构和阶段节奏。' },
  { nodeId: 'E', step: 5, stage: 'chapter', agentName: getAgentNameForStep(5), label: getAgentLabel(getAgentNameForStep(5)), hint: '拆出章节目标与情节节点。' },
  { nodeId: 'F', step: 6, stage: 'chapter', agentName: getAgentNameForStep(6), label: getAgentLabel(getAgentNameForStep(6)), hint: '刷新世界设定，避免上下文漂移。' },
  { nodeId: 'G', step: 7, stage: 'chapter', agentName: getAgentNameForStep(7), label: getAgentLabel(getAgentNameForStep(7)), hint: '校准人物状态和行为一致性。' },
  { nodeId: 'H', step: 8, stage: 'chapter', agentName: getAgentNameForStep(8), label: getAgentLabel(getAgentNameForStep(8)), hint: '输出正文并完成当前章节创作。' },
]

const workflowStageMeta: Record<WorkflowStageKey, { label: string; description: string }> = {
  book: { label: '全书搭建', description: '先把故事骨架、世界与角色立住。' },
  volume: { label: '卷级编排', description: '把宏观结构拆成卷级推进。' },
  chapter: { label: '章节落地', description: '在章节循环里持续生成并修正正文。' },
}

const completedStepCounts = computed<Record<string, number>>(() => {
  return (workflowOverview.value?.completedSteps ?? []).reduce<Record<string, number>>((counts, nodeId) => {
    counts[nodeId] = (counts[nodeId] ?? 0) + 1
    return counts
  }, {})
})

const workflowNodes = computed<WorkflowPanelNode[]>(() => {
  const currentStep = workflowState.value?.currentStep ?? workflowOverview.value?.currentStepNumber ?? 0

  return workflowNodeBlueprints.map((node) => {
    const agent = agents.value.find((item) => item.name === node.agentName)
    const isCurrent = currentStep === node.step
    const status = resolveWorkflowNodeStatus(node, isCurrent, agent?.status)
    const progress = resolveWorkflowNodeProgress(node, status, agent?.progress)
    const callCount = resolveWorkflowNodeCallCount(node, isCurrent, !!agent)

    return {
      ...node,
      progress,
      callCount,
      status,
      isCurrent,
      isRunning: status === 'running',
    }
  })
})

const workflowNodeGroups = computed(() => {
  const order: WorkflowStageKey[] = ['book', 'volume', 'chapter']

  return order.map((key) => ({
    key,
    ...workflowStageMeta[key],
    nodes: workflowNodes.value.filter((node) => node.stage === key),
  }))
})

const runningWorkflowNodes = computed(() => workflowNodes.value.filter((node) => node.isRunning))
const completedNodeCount = computed(() => workflowNodes.value.filter((node) => node.status === 'completed').length)
const totalNodeCalls = computed(() => workflowNodes.value.reduce((sum, node) => sum + node.callCount, 0))

const currentAgentNode = computed(() => {
  return runningWorkflowNodes.value[0]
    ?? workflowNodes.value.find((node) => node.isCurrent)
    ?? workflowNodes.value.filter((node) => node.callCount > 0).slice(-1)[0]
    ?? null
})

const currentAgent = computed(() => {
  if (!currentAgentNode.value) {
    return null
  }

  return agents.value.find((agent) => agent.name === currentAgentNode.value?.agentName) ?? null
})

const currentAgentPanelTitle = computed(() => {
  const status = currentAgentNode.value?.status

  if (status === 'running') return '当前运行 Agent'
  if (status === 'paused') return '当前暂停 Agent'
  if (status === 'rollback') return '当前回滚节点'
  if (status === 'failed') return '当前异常节点'
  if (status === 'completed') return '最近完成节点'

  return '当前焦点 Agent'
})

const recentWorkflowNodes = computed(() => {
  return workflowNodes.value
    .filter((node) => node.callCount > 0 && !node.isCurrent)
    .slice(-3)
    .reverse()
})

const upcomingWorkflowNodes = computed(() => {
  const currentStep = currentAgentNode.value?.step ?? workflowState.value?.currentStep ?? 0
  return workflowNodes.value.filter((node) => node.step > currentStep).slice(0, 3)
})

const currentWorkflowUpdatedLabel = computed(() => {
  const updatedAt = workflowState.value?.updatedAt ?? workflowOverview.value?.lastUpdated
  return updatedAt ? formatDateTime(updatedAt) : '等待更新'
})

const outline = ref<Outline | null>(null)
const characters = ref<Character[]>([])
const chapters = ref<Chapter[]>([])
const loadingOutline = ref(false)
const loadingCharacters = ref(false)
const loadingChapters = ref(false)
const showChapterDialog = ref(false)

const CHARACTER_TYPE_ORDER = [
  { key: 'protagonist', label: '🎭 主角', icon: '⭐' },
  { key: 'mentor', label: '🎓 导师', icon: '📚' },
  { key: 'love_interest', label: '💕 感情线', icon: '❤️' },
  { key: 'rival', label: '⚔️ 对手', icon: '🗡️' },
  { key: 'friend', label: '🤝 好友', icon: '👥' },
  { key: 'main', label: '🌟 核心角色', icon: '💫' },
  { key: 'supporting', label: '📜 配角', icon: '👤' },
  { key: 'antagonist', label: '👿 反派', icon: '⚡' },
]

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

const groupedCharacters = computed(() => {
  const groups: Record<string, Character[]> = {}
  
  characters.value.forEach(char => {
    const type = char.characterType || 'supporting'
    if (!groups[type]) {
      groups[type] = []
    }
    groups[type].push(char)
  })
  
  const ordered: { type: string; label: string; icon: string; characters: Character[] }[] = []
  
  CHARACTER_TYPE_ORDER.forEach(({ key, label, icon }) => {
    if (groups[key] && groups[key].length > 0) {
      ordered.push({ type: key, label, icon, characters: groups[key] })
    }
  })
  
  Object.keys(groups).forEach(type => {
    if (!ordered.find(g => g.type === type)) {
      ordered.push({
        type,
        label: characterTypeLabels[type] || type,
        icon: '👤',
        characters: groups[type]
      })
    }
  })
  
  return ordered
})
const selectedChapter = ref<Chapter | null>(null)
const selectedChapterContent = ref<ChapterContent | null>(null)
const selectedCharacter = ref<Character | null>(null)
const loadingChapterContent = ref(false)
const chapterContentError = ref('')
const outlinePending = ref(false)
const outlineRetryCount = ref(0)
const outlineRetryTimer = ref<number | null>(null)

const OUTLINE_RETRY_DELAY = 3000
const MAX_OUTLINE_RETRIES = 20
const OUTLINE_FETCH_DEBOUNCE_MS = 800

let lastOutlineLoadAt = 0
let pendingForcedOutlineReload = false

const showOutlineLoading = computed(() => loadingOutline.value && !outline.value)
const showCharactersLoading = computed(() => loadingCharacters.value && characters.value.length === 0)
const showChaptersLoading = computed(() => loadingChapters.value && chapters.value.length === 0)

function isWorkflowActive(status?: string): boolean {
  return status === 'running' || status === 'rollback'
}

function isOutlinePendingStatus(status?: string): boolean {
  return status === 'connected' || status === 'pending' || isWorkflowActive(status)
}

function isOutlineExpectedToBeReady(status?: string): boolean {
  return isWorkflowActive(status) || status === 'completed'
}

function hasSameValidationIssues(current?: string[], next?: string[]): boolean {
  const currentIssues = current ?? []
  const nextIssues = next ?? []

  return currentIssues.length === nextIssues.length
    && currentIssues.every((issue, index) => issue === nextIssues[index])
}

function clearOutlineRetryTimer() {
  if (outlineRetryTimer.value === null) {
    return
  }

  window.clearTimeout(outlineRetryTimer.value)
  outlineRetryTimer.value = null
}

function scheduleOutlineRetry(projectId: number) {
  clearOutlineRetryTimer()

  const status = workflowState.value?.status ?? project.value?.workflowStatus
  if (!isOutlineExpectedToBeReady(status)) {
    outlinePending.value = isOutlinePendingStatus(status)
    return
  }

  if (outlineRetryCount.value >= MAX_OUTLINE_RETRIES) {
    outlinePending.value = false
    return
  }

  outlineRetryTimer.value = window.setTimeout(() => {
    outlineRetryTimer.value = null
    void loadOutline(projectId)
  }, OUTLINE_RETRY_DELAY)
}

function normalizeLegacyOutline(raw: any): Outline {
  return {
    id: raw.id,
    projectId: raw.project_id,
    mainPlot: raw.main_plot,
    worldSetting: raw.world_setting,
    volumeCount: raw.volume_count,
    totalChapters: raw.total_chapters,
    qualityScore: raw.quality_score
  }
}

const showChatDialog = ref(false)
const chatInput = ref('')
const chatMessages = ref<Array<{ id: number; role: string; content: string }>>([])
const activeChatStreamId = ref<string | null>(null)
const activeChatMessageId = ref<number | null>(null)
const chapterStreamAnchor = ref<HTMLElement | null>(null)
const chapterStreamingBuffer = ref('')
const displayedChapterText = ref('')
const isChapterStreaming = ref(false)

const CHAPTER_REFRESH_DEBOUNCE_MS = 1200
let chapterRefreshTimer: ReturnType<typeof setTimeout> | null = null
let chapterStreamFlushTimer: ReturnType<typeof setTimeout> | null = null
let registeredSocket: { on: Function; off: Function } | null = null

function resolveWorkflowNodeStatus(
  node: Pick<WorkflowPanelNode, 'nodeId'>,
  isCurrent: boolean,
  agentStatus?: 'idle' | 'running' | 'completed' | 'failed',
): WorkflowPanelNodeStatus {
  const currentStatus = workflowState.value?.status
  const completedCount = completedStepCounts.value[node.nodeId] ?? 0

  if (isCurrent && currentStatus && currentStatus !== 'connected' && currentStatus !== 'pending') {
    return currentStatus
  }

  if (agentStatus === 'running') return 'running'
  if (agentStatus === 'failed') return 'failed'
  if (completedCount > 0 || agentStatus === 'completed') return 'completed'
  return 'pending'
}

function resolveWorkflowNodeProgress(
  node: Pick<WorkflowPanelNode, 'step'>,
  status: WorkflowPanelNodeStatus,
  agentProgress?: number,
): number {
  if (typeof agentProgress === 'number') {
    return Math.max(0, Math.min(100, Math.round(agentProgress)))
  }

  if (status === 'completed') {
    return 100
  }

  if (workflowState.value?.currentStep === node.step) {
    return Math.max(0, Math.min(100, Math.round(workflowState.value.progress ?? 0)))
  }

  return 0
}

function resolveWorkflowNodeCallCount(
  node: Pick<WorkflowPanelNode, 'nodeId'>,
  isCurrent: boolean,
  hasAgentState: boolean,
): number {
  const completedCount = completedStepCounts.value[node.nodeId] ?? 0
  const currentStatus = workflowState.value?.status
  const isActiveCurrent = isCurrent && !!currentStatus && currentStatus !== 'connected' && currentStatus !== 'pending' && currentStatus !== 'completed'

  if (isActiveCurrent) {
    return Math.max(1, completedCount + 1)
  }

  if (completedCount > 0) {
    return completedCount
  }

  return hasAgentState ? 1 : 0
}

async function loadWorkflowOverview(projectId: number) {
  try {
    workflowOverview.value = await api.get(`/api/novels/${projectId}/status`, {
      silentErrorStatuses: [404],
    }) as WorkflowOverview
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      workflowOverview.value = null
      return
    }

    console.error('Failed to load workflow overview:', error)
  }
}

type ChatChunkPayload = {
  projectId: number
  streamId: string
  chunk: string
  timestamp: number
}

type ChatCompletePayload = {
  projectId: number
  streamId: string
  message: string
  timestamp: number
  error?: string
}

type ChapterChunkPayload = {
  projectId: number
  chapterId?: number | null
  volumeNumber?: number
  chapterNumber?: number
  chunk: string
  timestamp: number
  agentType: string
}

type ChapterCompletePayload = {
  projectId: number
  chapterId?: number | null
  volumeNumber?: number
  chapterNumber?: number
  timestamp: number
  agentType: string
}

function cancelChapterStreamFlush() {
  if (!chapterStreamFlushTimer) {
    return
  }

  clearTimeout(chapterStreamFlushTimer)
  chapterStreamFlushTimer = null
}

function syncDisplayedChapterText() {
  const baseText = selectedChapterContent.value?.chapterText ?? ''
  displayedChapterText.value = `${baseText}${chapterStreamingBuffer.value}`
}

function scheduleChapterStreamFlush() {
  if (chapterStreamFlushTimer) {
    return
  }

  chapterStreamFlushTimer = setTimeout(() => {
    chapterStreamFlushTimer = null
    syncDisplayedChapterText()
    void nextTick(() => {
      chapterStreamAnchor.value?.scrollIntoView({ block: 'end', behavior: 'smooth' })
    })
  }, 80)
}

const manuscriptEyebrow = computed(() => {
  if (activeTab.value === 'agents') {
    return '流程驾驶舱'
  }

  if (activeTab.value === 'characters' && selectedCharacter.value) {
    return '人物卡片'
  }

  if (activeTab.value === 'chapters' && selectedChapter.value) {
    return '当前章节正文'
  }

  if (activeTab.value === 'outline' && outline.value) {
    return '故事主稿视图'
  }

  return '写作工作台'
})

const manuscriptTitle = computed(() => {
  if (activeTab.value === 'agents') {
    return 'Agent 状态面板'
  }

  if (activeTab.value === 'characters' && selectedCharacter.value) {
    return selectedCharacter.value.name
  }

  if (activeTab.value === 'chapters' && selectedChapter.value) {
    return selectedChapter.value.name
  }

  if (activeTab.value === 'outline' && outline.value) {
    return '故事大纲'
  }

  return '正文阅读区'
})

const manuscriptDescription = computed(() => {
  if (activeTab.value === 'agents') {
    return '完整流程图放在左侧主面板，右侧只保留辅助状态与操作入口。'
  }

  if (activeTab.value === 'characters' && selectedCharacter.value) {
    return '人物详情稳定停留在左侧，右侧列表只负责切换和快速浏览。'
  }

  if (activeTab.value === 'chapters' && selectedChapter.value) {
    return '章节正文在左侧持续展开，阅读与切换章节不再被弹窗打断。'
  }

  if (activeTab.value === 'outline' && outline.value) {
    return '先用完整大纲稳定主视图，让章节、人物与 Agent 状态退到侧边工具栏。'
  }

  if (activeTab.value === 'chapters') {
    return '在右侧选择章节后，左侧会展示正文或当前生成状态。'
  }

  if (activeTab.value === 'characters') {
    return '在右侧选择人物后，左侧会展示完整人物卡片。'
  }

  if (activeTab.value === 'outline') {
    return '右侧显示导航摘要，左侧保留完整大纲正文。'
  }

  return '右侧区域负责导航和切换，左侧主面板始终承载当前标签页的核心内容。'
})

onMounted(async () => {
  // 初始化WebSocket
  agentStore.initializeWebSocket()
  agentStore.joinProject(projectId)
  registerStreamingListeners(agentStore.socket)

  // 加载项目详情
  try {
    await projectStore.fetchProject(projectId)
  } catch (error) {
    console.error('Failed to fetch project:', error)
  }

  void loadWorkflowOverview(projectId)

  const initialWorkflow = workflowState.value
  agentStore.syncAgentsFromWorkflow(initialWorkflow)

  if (initialWorkflow && initialWorkflow.projectId === projectId && isOutlineReady.value) {
    void loadOutline(projectId)
  } else {
    outline.value = null
    outlinePending.value = isOutlinePendingStatus(initialWorkflow?.status)
  }

  // 加载其他数据
  loadCharacters(projectId)
  loadChapters(projectId)
})

onUnmounted(() => {
  if (chapterRefreshTimer) {
    clearTimeout(chapterRefreshTimer)
    chapterRefreshTimer = null
  }
  cancelChapterStreamFlush()
  clearOutlineRetryTimer()
  unregisterStreamingListeners()
  agentStore.leaveProject()
  agentStore.resetAgents()
  workflowOverview.value = null
})

watch(() => agentStore.socket, (socket) => {
  registerStreamingListeners(socket)
})

watch(isOutlineReady, (ready) => {
  if (ready && !outline.value && !loadingOutline.value) {
    void loadOutline(projectId)
  }
})

watch(
  () => [workflowState.value?.currentStep, workflowState.value?.status, workflowState.value?.nodeId] as const,
  () => {
    void loadWorkflowOverview(projectId)
  },
  { immediate: true },
)

watch(workflowState, async (state, previous) => {
  if (!state || state.projectId !== projectId) {
    return
  }

  const sameWorkflowTick = !!previous
    && state.projectId === previous.projectId
    && state.currentStep === previous.currentStep
    && state.status === previous.status
    && state.progress === previous.progress
    && state.reason === previous.reason
    && state.nodeId === previous.nodeId
    && hasSameValidationIssues(state.validationIssues, previous.validationIssues)

  if (sameWorkflowTick) {
    return
  }

  agentStore.syncAgentsFromWorkflow(state)
  void loadWorkflowOverview(projectId)

  outlinePending.value = !outline.value && isOutlinePendingStatus(state.status)

  if (state.currentStep >= 2 && state.currentStep !== previous?.currentStep) {
    await loadOutline(projectId)
  }

  if (state.currentStep >= 3 && state.currentStep !== previous?.currentStep) {
    await loadCharacters(projectId)
  }

  if (shouldRefreshChapters(state, previous)) {
    scheduleChapterRefresh()
  }

  if (state.status === 'completed' && previous?.status !== 'completed') {
    cancelScheduledChapterRefresh()
    await Promise.all([
      loadOutline(projectId, { force: true }),
      loadCharacters(projectId),
      loadChapters(projectId),
      refreshProject(),
    ])
  }
})
async function loadOutline(projectId: number, options: { force?: boolean } = {}) {
  const force = options.force ?? false

  if (loadingOutline.value) {
    pendingForcedOutlineReload = pendingForcedOutlineReload || force
    return
  }

  const now = Date.now()
  if (!force && now - lastOutlineLoadAt < OUTLINE_FETCH_DEBOUNCE_MS) {
    return
  }

  lastOutlineLoadAt = now

  const workflowStatus = workflowState.value?.status ?? project.value?.workflowStatus
  const shouldSilentNotFound = !isOutlineExpectedToBeReady(workflowStatus)

  loadingOutline.value = true
  try {
    outline.value = await api.get(`/api/projects/${projectId}/outline`, {
      silentErrorStatuses: shouldSilentNotFound ? [404] : []
    })
    outlinePending.value = false
    outlineRetryCount.value = 0
    clearOutlineRetryTimer()
  } catch (error: any) {
    if (error instanceof ApiError && error.status === 404) {
      try {
        const legacyOutline = await api.get(`/api/outlines/${projectId}`, {
          silentErrorStatuses: shouldSilentNotFound ? [404] : []
        })
        outline.value = normalizeLegacyOutline(legacyOutline)
        outlinePending.value = false
        outlineRetryCount.value = 0
        clearOutlineRetryTimer()
      } catch (legacyError: any) {
        if (legacyError instanceof ApiError && legacyError.status === 404) {
          if (!outline.value) {
            outline.value = null
          }
          outlinePending.value = isOutlinePendingStatus(workflowStatus) || isOutlineExpectedToBeReady(workflowStatus)
          outlineRetryCount.value += 1
          scheduleOutlineRetry(projectId)
        } else {
          outlinePending.value = false
          clearOutlineRetryTimer()
          console.error('Failed to load outline from fallback endpoint:', legacyError)
        }
      }
    } else {
      outlinePending.value = false
      clearOutlineRetryTimer()
      console.error('Failed to load outline:', error)
    }
  } finally {
    loadingOutline.value = false

    if (pendingForcedOutlineReload) {
      pendingForcedOutlineReload = false
      void loadOutline(projectId, { force: true })
    }
  }
}

async function loadCharacters(projectId: number) {
  loadingCharacters.value = true
  try {
    characters.value = await api.get(`/api/projects/${projectId}/characters`)

    if (!characters.value.length) {
      selectedCharacter.value = null
      return
    }

    const preserved = selectedCharacter.value
      ? characters.value.find((character) => character.id === selectedCharacter.value?.id) || null
      : null

    selectedCharacter.value = preserved || characters.value[0]
  } catch (error: any) {
    if (error instanceof ApiError && error.status === 404) {
      if (characters.value.length === 0) {
        characters.value = []
      }
      selectedCharacter.value = null
    } else {
      console.error('Failed to load characters:', error)
    }
  } finally {
    loadingCharacters.value = false
  }
}

function selectCharacter(character: Character) {
  selectedCharacter.value = character
}

async function loadChapters(projectId: number) {
  loadingChapters.value = true
  try {
    const nextChapters = await api.get(`/api/projects/${projectId}/chapters`) as Chapter[]
    const previousSelected = selectedChapter.value
    chapters.value = nextChapters

    if (!nextChapters.length) {
      selectedChapter.value = null
      selectedChapterContent.value = null
      chapterContentError.value = ''
      showChapterDialog.value = false
      return
    }

    const defaultChapter = previousSelected
      ? nextChapters.find((chapter) => chapter.id === previousSelected.id) || null
      : nextChapters[0] || null

    selectedChapter.value = defaultChapter
    showChapterDialog.value = !!defaultChapter

    if (previousSelected) {
      const refreshedChapter = nextChapters.find((chapter) => chapter.id === previousSelected.id) || null
      selectedChapter.value = refreshedChapter

      if (!refreshedChapter) {
        selectedChapterContent.value = null
        chapterContentError.value = '当前章节已被重新规划，请关闭后重新选择。'
        return
      }

      const chapterBecameCompleted = previousSelected.status !== 'completed' && refreshedChapter.status === 'completed'
      const wordCountChanged = previousSelected.actualWordCount !== refreshedChapter.actualWordCount

      if (showChapterDialog.value && refreshedChapter.status === 'completed' && (chapterBecameCompleted || wordCountChanged)) {
        void loadChapterContent(refreshedChapter.id)
      } else if (activeTab.value === 'chapters' && refreshedChapter.status !== 'completed') {
        selectedChapterContent.value = null
        chapterContentError.value = '该章节还在生成中，正文生成完成后可在此查看。'
      }
    } else if (activeTab.value === 'chapters' && defaultChapter?.status === 'completed') {
      void loadChapterContent(defaultChapter.id)
    } else if (activeTab.value === 'chapters' && defaultChapter) {
      selectedChapterContent.value = null
      chapterContentError.value = '该章节还在生成中，正文生成完成后可在此查看。'
    }
  } catch (error: any) {
    if (error instanceof ApiError && error.status === 404) {
      if (chapters.value.length === 0) {
        chapters.value = []
      }
    } else {
      console.error('Failed to load chapters:', error)
    }
  } finally {
    loadingChapters.value = false
  }
}

async function openChapter(chapter: Chapter) {
  selectedChapter.value = chapter
  showChapterDialog.value = true
  selectedChapterContent.value = null
  chapterStreamingBuffer.value = ''
  displayedChapterText.value = ''
  isChapterStreaming.value = chapter.status !== 'completed'

  if (chapter.status !== 'completed') {
    chapterContentError.value = '该章节还在生成中，正文生成完成后可在此查看。'
    return
  }

  await loadChapterContent(chapter.id)
}

function closeChapterDialog() {
  showChapterDialog.value = false
  selectedChapter.value = null
  selectedChapterContent.value = null
  chapterStreamingBuffer.value = ''
  displayedChapterText.value = ''
  isChapterStreaming.value = false
  chapterContentError.value = ''
}

async function loadChapterContent(chapterId: number) {
  loadingChapterContent.value = true
  chapterContentError.value = ''

  try {
    const raw = await api.get(`/api/chapters/${chapterId}`)
    selectedChapterContent.value = normalizeChapterContent(raw)
    chapterStreamingBuffer.value = ''
    syncDisplayedChapterText()
  } catch (error: any) {
    selectedChapterContent.value = null
    displayedChapterText.value = ''
    if (error instanceof ApiError && error.status === 404) {
      chapterContentError.value = '该章节正文暂未落库，请等待本轮生成完成。'
    } else {
      console.error('Failed to load chapter content:', error)
      chapterContentError.value = '正文加载失败，请稍后重试。'
    }
  } finally {
    loadingChapterContent.value = false
  }
}

function goBack() {
  agentStore.disconnectWebSocket()
  projectStore.clearCurrentProject()
  router.push('/bookshelf')
}

function scrollToOutlineSection(section: 'mainPlot' | 'worldSetting') {
  const mainContent = document.querySelector('.editor-main')
  if (!mainContent) return

  const headings = Array.from(mainContent.querySelectorAll<HTMLElement>('h3'))
  const keyword = section === 'mainPlot' ? '主线剧情' : '世界观设定'
  const targetHeading = headings.find((heading) => (heading.textContent || '').includes(keyword))

  if (targetHeading) {
    targetHeading.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
}

function truncateText(text: string, maxLength: number): string {
  if (!text) return ''
  if (text.length <= maxLength) return text
  return text.slice(0, maxLength) + '...'
}

function formatWordCount(count: number): string {
  if (!count) return '0字'
  if (count >= 10000) {
    return `${(count / 10000).toFixed(1)}万字`
  }
  return `${count}字`
}

function formatDateTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString('zh-CN', {
    hour12: false,
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function getStatusLabel(status?: string): string {
  const labels: Record<string, string> = {
    'idle': '待执行',
    'running': '执行中',
    'completed': '已完成',
    'failed': '失败',
    'in_progress': '创作中',
    'paused': '已暂停'
  }
  return labels[status || ''] || status || '未知'
}

function getWorkflowStatusLabel(status?: string): string {
  const labels: Record<string, string> = {
    pending: '待开始',
    running: '执行中',
    paused: '已暂停',
    failed: '失败',
    completed: '已完成',
    rollback: '回滚中',
    connected: '已连接',
  }
  return labels[status || ''] || status || '未知'
}

function getCharacterTypeLabel(type?: string): string {
  if (!type) return '未分类角色'
  return characterTypeLabels[type] || type
}

function getNodeStatusLabel(status?: WorkflowPanelNodeStatus): string {
  const labels: Record<WorkflowPanelNodeStatus, string> = {
    pending: '未开始',
    running: '执行中',
    completed: '已完成',
    failed: '失败',
    paused: '已暂停',
    rollback: '回滚中',
  }

  return status ? labels[status] : '未知'
}

async function refreshProject() {
  const freshProject = await projectStore.fetchProject(projectId)
  projectStore.syncProject(freshProject)
}

async function pauseWorkflow() {
  if (workflowActionLoading.value) return

  workflowActionLoading.value = true
  try {
    await api.post(`/api/projects/${projectId}/workflow/pause`, { reason: '用户手动暂停' })
    await refreshProject()
  } catch (error) {
    console.error('Pause workflow failed:', error)
    alert('暂停工作流失败，请稍后重试')
  } finally {
    workflowActionLoading.value = false
  }
}

async function resumeWorkflow() {
  if (workflowActionLoading.value) return

  workflowActionLoading.value = true
  try {
    await api.post(`/api/projects/${projectId}/workflow/resume`, {})
    await refreshProject()
  } catch (error) {
    console.error('Resume workflow failed:', error)
    alert('恢复工作流失败，请稍后重试')
  } finally {
    workflowActionLoading.value = false
  }
}

function getChapterStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    'planned': '计划中',
    'in_progress': '创作中',
    'completed': '已完成'
  }
  return labels[status] || status
}

function shouldRefreshChapters(state: WorkflowStatus, previous: WorkflowStatus | null | undefined): boolean {
  if (state.currentStep < 5) {
    return false
  }

  if (!previous) {
    return true
  }

  return state.currentStep !== previous.currentStep
    || state.nodeId !== previous.nodeId
    || state.status !== previous.status
}

function scheduleChapterRefresh() {
  cancelScheduledChapterRefresh()
  chapterRefreshTimer = setTimeout(() => {
    chapterRefreshTimer = null
    void loadChapters(projectId)
  }, CHAPTER_REFRESH_DEBOUNCE_MS)
}

function cancelScheduledChapterRefresh() {
  if (!chapterRefreshTimer) {
    return
  }

  clearTimeout(chapterRefreshTimer)
  chapterRefreshTimer = null
}

function normalizeChapterContent(raw: any): ChapterContent {
  return {
    id: Number(raw?.id ?? 0),
    chapterId: Number(raw?.chapter_id ?? raw?.chapterId ?? 0),
    chapterText: String(raw?.chapter_text ?? raw?.chapterText ?? ''),
    wordCount: Number(raw?.word_count ?? raw?.wordCount ?? 0),
    agentType: String(raw?.agent_type ?? raw?.agentType ?? ''),
    coreEvent: raw?.core_event ?? raw?.coreEvent ?? null,
    hook: raw?.hook ?? null,
    hasDialogue: Boolean(raw?.has_dialogue ?? raw?.hasDialogue),
    iterationCount: Number(raw?.iteration_count ?? raw?.iterationCount ?? 0),
    rollbackCount: Number(raw?.rollback_count ?? raw?.rollbackCount ?? 0),
    qualityScore: raw?.quality_score ?? raw?.qualityScore ?? null,
    generationTimestamp: raw?.generation_timestamp ?? raw?.generationTimestamp ?? null,
  }
}

let messageId = 0

function appendChatChunk(payload: ChatChunkPayload) {
  if (payload.projectId !== projectId) {
    return
  }

  if (activeChatStreamId.value && payload.streamId !== activeChatStreamId.value) {
    return
  }

  if (!activeChatStreamId.value) {
    activeChatStreamId.value = payload.streamId
  }

  if (!activeChatMessageId.value) {
    activeChatMessageId.value = ++messageId
    chatMessages.value.push({
      id: activeChatMessageId.value,
      role: 'agent',
      content: payload.chunk,
    })
    return
  }

  const target = chatMessages.value.find((msg) => msg.id === activeChatMessageId.value)
  if (target) {
    target.content += payload.chunk
  }
}

function finalizeChatStream(payload: ChatCompletePayload) {
  if (payload.projectId !== projectId) {
    return
  }

  if (activeChatStreamId.value && payload.streamId !== activeChatStreamId.value) {
    return
  }

  const finalMessage = payload.error || payload.message

  if (activeChatMessageId.value) {
    const target = chatMessages.value.find((msg) => msg.id === activeChatMessageId.value)
    if (target && finalMessage) {
      target.content = finalMessage
    }
  } else if (finalMessage) {
    chatMessages.value.push({
      id: ++messageId,
      role: 'agent',
      content: finalMessage,
    })
  }

  activeChatStreamId.value = null
  activeChatMessageId.value = null
}

function appendChapterChunk(payload: ChapterChunkPayload) {
  if (payload.projectId !== projectId || !selectedChapter.value || !showChapterDialog.value) {
    return
  }

  const sameChapter = payload.chapterId
    ? selectedChapter.value.id === payload.chapterId
    : selectedChapter.value.volumeNumber === payload.volumeNumber && selectedChapter.value.chapterNumber === payload.chapterNumber

  if (!sameChapter) {
    return
  }

  loadingChapterContent.value = false
  chapterContentError.value = ''
  isChapterStreaming.value = true

  if (!selectedChapterContent.value) {
    selectedChapterContent.value = {
      id: 0,
      chapterId: selectedChapter.value.id,
      chapterText: '',
      wordCount: 0,
      agentType: payload.agentType,
      coreEvent: null,
      hook: null,
      hasDialogue: false,
      iterationCount: 0,
      rollbackCount: 0,
      qualityScore: null,
      generationTimestamp: payload.timestamp,
    }
  }

  chapterStreamingBuffer.value += payload.chunk
  selectedChapterContent.value.wordCount = (selectedChapterContent.value.chapterText + chapterStreamingBuffer.value).length
  selectedChapterContent.value.generationTimestamp = payload.timestamp
  scheduleChapterStreamFlush()
}

async function finalizeChapterStream(payload: ChapterCompletePayload) {
  if (payload.projectId !== projectId || !selectedChapter.value) {
    return
  }

  const sameChapter = payload.chapterId
    ? selectedChapter.value.id === payload.chapterId
    : selectedChapter.value.volumeNumber === payload.volumeNumber && selectedChapter.value.chapterNumber === payload.chapterNumber

  if (!sameChapter) {
    return
  }

  cancelChapterStreamFlush()
  chapterStreamingBuffer.value = ''
  isChapterStreaming.value = false
  await loadChapterContent(selectedChapter.value.id)
  await loadChapters(projectId)
}

function registerStreamingListeners(socket: { on: Function; off: Function } | null) {
  if (!socket || socket === registeredSocket) {
    return
  }

  unregisterStreamingListeners()
  registeredSocket = socket

  socket.on('chat:chunk', appendChatChunk)
  socket.on('chat:complete', finalizeChatStream)
  socket.on('chapter:chunk', appendChapterChunk)
  socket.on('chapter:complete', finalizeChapterStream)
}

function unregisterStreamingListeners() {
  if (!registeredSocket) {
    return
  }

  registeredSocket.off('chat:chunk', appendChatChunk)
  registeredSocket.off('chat:complete', finalizeChatStream)
  registeredSocket.off('chapter:chunk', appendChapterChunk)
  registeredSocket.off('chapter:complete', finalizeChapterStream)
  registeredSocket = null
}

async function sendChat() {
  if (!chatInput.value.trim()) return

  const projectId = Number(route.params.id)
  const message = {
    id: ++messageId,
    role: 'user',
    content: chatInput.value.trim()
  }

  chatMessages.value.push(message)
  const userMessage = chatInput.value.trim()
  chatInput.value = ''
  activeChatStreamId.value = null
  activeChatMessageId.value = ++messageId
  chatMessages.value.push({
    id: activeChatMessageId.value,
    role: 'agent',
    content: '',
  })

  try {
    const data = await api.post(`/api/projects/${projectId}/chat`, {
      message: userMessage,
      history: chatMessages.value.slice(-10).map(m => ({
        role: m.role === 'agent' ? 'assistant' : m.role,
        content: m.content
      }))
    })

    finalizeChatStream({
      projectId,
      streamId: data.streamId || activeChatStreamId.value || `chat-fallback-${Date.now()}`,
      message: data.response,
      timestamp: data.timestamp || Date.now(),
    })
  } catch (error) {
    console.error('Chat error:', error)
    finalizeChatStream({
      projectId,
      streamId: activeChatStreamId.value || `chat-error-${Date.now()}`,
      message: '抱歉，发生了错误。请稍后重试。',
      timestamp: Date.now(),
      error: '抱歉，发生了错误。请稍后重试。',
    })
  }
}
</script>

<style scoped>
.page-shell {
  display: grid;
  gap: 1rem;
}

.project-detail {
  max-width: 100%;
}

.project-workbench {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(320px, 0.82fr);
  gap: 1rem;
  align-items: start;
}

.editor-main,
.editor-sidebar {
  min-width: 0;
}

.editor-sidebar {
  position: sticky;
  top: 1rem;
}

.editor-sidebar__stack {
  display: grid;
  gap: 0.9rem;
}

.editor-sidebar__panel {
  width: 100%;
}

.editor-main__surface {
  min-height: 720px;
  padding: 1.25rem;
}

.manuscript-stage {
  display: flex;
  flex-direction: column;
  gap: 1.2rem;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.015), rgba(255, 255, 255, 0.01));
}

.manuscript-stage__header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
  padding: 0.2rem 0.2rem 0.9rem;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.manuscript-stage__eyebrow {
  margin: 0 0 0.45rem;
  color: var(--text-tertiary);
  font-size: 0.82rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.manuscript-stage__header h2 {
  margin: 0;
  font-family: var(--font-display);
  font-size: clamp(1.75rem, 2.8vw, 2.5rem);
  line-height: 1.1;
}

.manuscript-stage__description {
  margin: 0.75rem 0 0;
  max-width: 62ch;
  color: var(--text-secondary);
  line-height: 1.7;
}

.manuscript-stage__close {
  flex-shrink: 0;
  padding-top: 0.2rem;
}

.manuscript-stage__body {
  flex: 1;
  min-height: 0;
}

.agent-main-panel {
  height: 100%;
}

.manuscript-empty {
  max-width: 60ch;
  margin: 0 auto;
  padding: 5rem 0 3rem;
  color: var(--text-secondary);
}

.manuscript-empty__lead {
  margin-bottom: 0.8rem;
  color: var(--text-primary);
  font-family: var(--font-display);
  font-size: 1.2rem;
}

.project-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
  padding: 1rem 1.1rem;
}

.header-left {
  display: flex;
  align-items: flex-start;
  gap: 0.85rem;
}

.btn-back {
  padding-inline: 0;
}

.project-info h1 {
  margin: 0 0 0.55rem 0;
  color: var(--text-primary);
  font-family: var(--font-display);
  font-size: clamp(1.95rem, 3.2vw, 2.85rem);
  line-height: 1.08;
}

.project-meta {
  color: var(--text-secondary);
  display: flex;
  gap: 0.5rem;
  align-items: center;
  margin: 0;
}

.project-meta .status {
  padding: 0.38rem 0.72rem;
  border-radius: 999px;
  font-size: 0.82rem;
  font-weight: 700;
}

.project-meta .status.in_progress {
  background: var(--color-warning-light);
  color: var(--color-warning);
}

.project-meta .status.completed {
  background: var(--color-success-light);
  color: var(--color-success);
}

.project-meta .status.paused {
  background: var(--color-neutral-light);
  color: var(--color-neutral);
}

/* Tabs */
.tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  padding: 0.55rem;
  align-items: center;
}

.tab {
  padding: 0.68rem 0.95rem;
  border-radius: 999px;
  background: transparent;
  border: 1px solid transparent;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all var(--transition-base);
}

.tab:hover {
  color: var(--text-primary);
  background: rgba(255, 255, 255, 0.03);
}

.tab.active {
  color: var(--color-primary);
  border-color: rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.04);
}

.tab-content {
  min-height: 280px;
}

.panel-surface {
  padding: 1rem;
  border-radius: var(--radius-xl);
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.02);
}

.manuscript-surface {
  max-width: 74ch;
  margin: 0 auto;
  padding: 1.6rem 1.8rem;
}

.tool-panel {
  max-width: 100%;
}

.workflow-summary--compact {
  padding: 0.9rem 1rem;
}

/* Agent Status */
.agent-status {
  display: grid;
  gap: 0.9rem;
}

.agent-status__header {
  display: flex;
  justify-content: space-between;
  gap: 0.8rem;
  align-items: flex-start;
}

.agent-status h2 {
  margin: 0;
  color: var(--text-primary);
}

.agent-status__header p {
  margin: 0.3rem 0 0;
  color: var(--text-secondary);
  font-size: 0.92rem;
}

.agent-status__step {
  flex-shrink: 0;
  color: var(--text-muted);
  font-size: 0.78rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.agent-list {
  display: grid;
  gap: 0.8rem;
}

.agent-dashboard {
  display: grid;
  grid-template-columns: minmax(0, 1.18fr) minmax(280px, 0.92fr);
  gap: 1rem;
  align-items: start;
}

.agent-dashboard--main {
  grid-template-columns: minmax(0, 1.32fr) minmax(300px, 0.78fr);
}

.agent-status--main {
  height: 100%;
}

.agent-status--sidebar {
  gap: 0.8rem;
}

.agent-sidebar-panel {
  min-height: 0;
}

.agent-dashboard__rail {
  display: grid;
  gap: 1rem;
}

.agent-list--stacked {
  gap: 1rem;
}

.agent-card--section {
  display: grid;
  gap: 0.85rem;
}

.agent-section-label {
  margin: 0 0 0.55rem;
  color: var(--text-muted);
  font-size: 0.75rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.agent-card {
  background: rgba(255, 255, 255, 0.02);
  padding: 0.9rem;
  border-radius: 1.05rem;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.agent-card--current {
  padding: 1rem;
  background: rgba(255, 255, 255, 0.03);
}

.agent-card--sidebar-focus {
  padding: 0.9rem;
}

.agent-focus__hero {
  display: grid;
  gap: 0.2rem;
  margin-bottom: 0.9rem;
}

.agent-focus__hero strong {
  color: var(--text-primary);
  font-size: 1.05rem;
}

.agent-focus__hero span {
  color: var(--text-secondary);
  font-size: 0.86rem;
}

.agent-focus__metrics {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.7rem;
  margin-bottom: 0.95rem;
}

.agent-focus__metrics--sidebar {
  grid-template-columns: 1fr;
  margin-bottom: 0;
}

.agent-focus__metric {
  display: grid;
  gap: 0.22rem;
  padding: 0.8rem 0.85rem;
  border-radius: 0.9rem;
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid rgba(255, 255, 255, 0.05);
}

.agent-focus__metric span {
  color: var(--text-secondary);
  font-size: 0.8rem;
}

.agent-focus__metric strong {
  color: var(--text-primary);
  font-size: 0.98rem;
}

.agent-focus__reason {
  margin: 0 0 0.95rem;
  color: var(--text-secondary);
  line-height: 1.7;
}

.agent-current__hint {
  margin: 0 0 0.85rem;
  color: var(--text-secondary);
  line-height: 1.6;
}

.agent-empty-hint {
  margin: 0;
  padding: 0.85rem 0.95rem;
  color: var(--text-secondary);
  line-height: 1.7;
  border-radius: 0.9rem;
  background: rgba(255, 255, 255, 0.02);
  border: 1px dashed rgba(255, 255, 255, 0.08);
}

.agent-progress--current {
  margin-bottom: 0.35rem;
}

.agent-progress--compact {
  margin-bottom: 0.2rem;
}

.agent-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.75rem;
}

.agent-header h3 {
  margin: 0;
  font-size: 0.94rem;
}

.status-badge {
  padding: 0.32rem 0.64rem;
  border-radius: 999px;
  font-size: 0.74rem;
  font-weight: 700;
}

.status-badge.running {
  background: var(--color-warning-light);
  color: var(--color-warning);
}

.status-badge.completed {
  background: var(--color-success-light);
  color: var(--color-success);
}

.status-badge.idle {
  background: var(--color-neutral-light);
  color: var(--color-neutral);
}

.status-badge.failed {
  background: rgba(201, 149, 153, 0.18);
  color: #f3b6bb;
}

.status-badge.paused {
  background: rgba(208, 192, 161, 0.18);
  color: #e7d3a6;
}

.status-badge.rollback {
  background: rgba(158, 178, 200, 0.18);
  color: #c4d7eb;
}

.agent-running-list {
  display: grid;
  gap: 0.7rem;
}

.agent-running-item {
  display: grid;
  gap: 0.55rem;
  padding: 0.85rem 0.9rem;
  border-radius: 0.95rem;
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid rgba(255, 255, 255, 0.06);
}

.agent-running-item__top {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  align-items: flex-start;
}

.agent-running-item__top strong {
  color: var(--text-primary);
}

.agent-running-item__top p {
  margin: 0.2rem 0 0;
  color: var(--text-secondary);
  font-size: 0.88rem;
}

.agent-running-item__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.65rem;
  color: var(--text-secondary);
  font-size: 0.82rem;
}

.workflow-overview__stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.7rem;
}

.workflow-overview__stat {
  display: grid;
  gap: 0.25rem;
  padding: 0.85rem 0.9rem;
  border-radius: 0.95rem;
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid rgba(255, 255, 255, 0.05);
}

.workflow-overview__label {
  color: var(--text-secondary);
  font-size: 0.8rem;
}

.workflow-overview__value {
  color: var(--text-primary);
  font-size: 1rem;
}

.workflow-graph {
  display: grid;
  gap: 0.95rem;
}

.workflow-graph--grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.9rem 1.25rem;
}

.workflow-stage-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.7rem;
}

.workflow-stage-chip {
  display: inline-flex;
  flex-direction: column;
  gap: 0.2rem;
  padding: 0.7rem 0.85rem;
  border-radius: 0.95rem;
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid rgba(255, 255, 255, 0.05);
}

.workflow-stage-chip strong {
  color: var(--text-primary);
  font-size: 0.85rem;
}

.workflow-stage-chip span {
  color: var(--text-secondary);
  font-size: 0.78rem;
}

.workflow-stage {
  position: relative;
  display: grid;
  gap: 0.8rem;
  padding: 0.95rem 0.95rem 0.95rem 1.15rem;
  border-radius: 1rem;
  background: rgba(255, 255, 255, 0.015);
  border: 1px solid rgba(255, 255, 255, 0.05);
}

.workflow-stage::before {
  content: '';
  position: absolute;
  left: 1rem;
  top: 3.35rem;
  bottom: 1rem;
  width: 1px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.14), rgba(255, 255, 255, 0.02));
}

.workflow-stage__header {
  display: flex;
  justify-content: space-between;
  gap: 0.8rem;
  align-items: flex-start;
}

.workflow-stage__header strong {
  display: block;
  color: var(--text-primary);
}

.workflow-stage__header p {
  margin: 0.18rem 0 0;
  color: var(--text-secondary);
  font-size: 0.86rem;
}

.workflow-stage__header span {
  color: var(--text-secondary);
  font-size: 0.8rem;
}

.workflow-stage__nodes {
  display: grid;
  gap: 0.7rem;
}

.workflow-node {
  position: relative;
  display: grid;
  gap: 0.6rem;
  padding: 0.95rem 0.95rem 0.85rem 1rem;
  margin-left: 1rem;
  border-radius: 1rem;
  border: 1px solid rgba(255, 255, 255, 0.06);
  background: rgba(255, 255, 255, 0.015);
}

.workflow-node--grid {
  margin-left: 0;
  min-height: 210px;
}

.workflow-node--current {
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.08) inset;
}

.workflow-node--running {
  border-color: rgba(221, 185, 124, 0.28);
  background: rgba(221, 185, 124, 0.08);
}

.workflow-node--completed {
  border-color: rgba(125, 193, 156, 0.2);
}

.workflow-node--failed,
.workflow-node--rollback {
  border-color: rgba(201, 149, 153, 0.2);
}

.workflow-node--paused {
  border-color: rgba(208, 192, 161, 0.2);
}

.workflow-node__top {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  align-items: flex-start;
}

.workflow-node__title {
  display: flex;
  gap: 0.75rem;
  align-items: flex-start;
}

.workflow-node__title strong {
  display: block;
  color: var(--text-primary);
}

.workflow-node__stage {
  display: inline-block;
  margin-bottom: 0.22rem;
  color: var(--text-tertiary);
  font-size: 0.74rem;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.workflow-node__title p {
  margin: 0.2rem 0 0;
  color: var(--text-secondary);
  font-size: 0.87rem;
}

.workflow-node__index {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.06);
  color: var(--text-primary);
  font-size: 0.84rem;
  font-weight: 700;
  flex-shrink: 0;
}

.workflow-node__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.65rem;
  color: var(--text-secondary);
  font-size: 0.82rem;
}

.workflow-node__connector {
  position: absolute;
  left: -1.18rem;
  bottom: -1.08rem;
  width: 1.5rem;
  height: 1.5rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: rgba(255, 255, 255, 0.28);
  font-size: 0.95rem;
}

.workflow-node__flow--grid {
  position: absolute;
  right: -1rem;
  top: 50%;
  transform: translateY(-50%);
}

.workflow-node__connector--grid {
  position: static;
  width: auto;
  height: auto;
  font-size: 1.05rem;
}

.workflow-node__connector--active {
  color: var(--color-primary);
}

.agent-history,
.agent-queue {
  display: grid;
  gap: 0.65rem;
}

.agent-history__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
}

.agent-history__header span {
  color: var(--text-secondary);
  font-size: 0.86rem;
}

.agent-history__list {
  display: grid;
  gap: 0.45rem;
}

.agent-history__item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  padding: 0.72rem 0.8rem;
  border-radius: 0.9rem;
  background: rgba(255, 255, 255, 0.015);
  border: 1px solid rgba(255, 255, 255, 0.04);
}

.agent-history__item strong {
  display: block;
  color: var(--text-primary);
}

.agent-history__item p {
  margin: 0.18rem 0 0;
  color: var(--text-secondary);
  font-size: 0.88rem;
}

.agent-queue__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.agent-queue__chip {
  display: inline-flex;
  align-items: center;
  padding: 0.35rem 0.65rem;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.06);
  color: var(--text-secondary);
  font-size: 0.84rem;
}

.progress-bar {
  height: 6px;
  background: var(--bg-tertiary);
  border-radius: var(--radius-full);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: var(--color-primary);
  transition: width 0.3s;
}

/* Outline */
.outline-content {
  gap: 1rem;
}

.outline-content--main {
  padding-top: 0.5rem;
}

.outline-content--sidebar {
  max-width: 100%;
  padding: 1rem;
}

.outline-content--sidebar .outline-text {
  font-size: 0.95rem;
  line-height: 1.75;
}

.outline-content h2 {
  margin: 0 0 0.75rem 0;
}

.outline-section {
  margin-bottom: 1.15rem;
}

.outline-section h3 {
  margin: 0 0 0.5rem 0;
  color: var(--text-primary);
}

.outline-text {
  color: var(--text-secondary);
  line-height: 1.8;
  font-family: var(--font-display);
  font-size: 1.06rem;
}

.outline-text--markdown {
  white-space: normal;
}

.outline-text--markdown :deep(h1),
.outline-text--markdown :deep(h2),
.outline-text--markdown :deep(h3) {
  color: var(--text-primary);
  margin: 1em 0 0.5em;
  font-weight: 600;
}

.outline-text--markdown :deep(h2) {
  font-size: 1.1em;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  padding-bottom: 0.3em;
}

.outline-text--markdown :deep(h3) {
  font-size: 1em;
}

.outline-text--markdown :deep(ul),
.outline-text--markdown :deep(ol) {
  margin: 0.5em 0;
  padding-left: 1.5em;
}

.outline-text--markdown :deep(li) {
  margin: 0.3em 0;
  line-height: 1.7;
}

.outline-text--markdown :deep(strong) {
  color: var(--text-primary);
  font-weight: 600;
}

.outline-text--markdown :deep(p) {
  margin: 0.5em 0;
}

.outline-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  color: var(--text-tertiary);
  font-size: 0.875rem;
}

/* Outline TOC (sidebar) */
.outline-toc {
  display: grid;
  gap: 1rem;
}

.outline-toc h2 {
  margin: 0 0 0.5rem;
}

.outline-toc__stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.75rem;
  margin-bottom: 0.5rem;
}

.outline-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 0.85rem 0.5rem;
  background: rgba(255, 255, 255, 0.03);
  border-radius: 0.85rem;
  border: 1px solid rgba(255, 255, 255, 0.06);
}

.outline-stat__value {
  font-size: 1.4rem;
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1.2;
}

.outline-stat__label {
  font-size: 0.75rem;
  color: var(--text-tertiary);
  margin-top: 0.25rem;
}

.outline-toc__nav {
  display: grid;
  gap: 0.65rem;
}

.outline-toc__nav h3 {
  margin: 0 0 0.5rem;
  font-size: 0.85rem;
  color: var(--text-secondary);
}

.outline-toc__item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem 0.85rem;
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 0.9rem;
  cursor: pointer;
  transition: all 0.2s;
}

.outline-toc__item:hover {
  background: rgba(255, 255, 255, 0.05);
  border-color: var(--color-primary);
}

.outline-toc__icon {
  font-size: 1.1rem;
  flex-shrink: 0;
}

.outline-toc__preview {
  flex: 1;
  min-width: 0;
}

.outline-toc__preview strong {
  display: block;
  font-size: 0.92rem;
  margin-bottom: 0.25rem;
}

.outline-toc__preview p {
  margin: 0;
  font-size: 0.8rem;
  color: var(--text-tertiary);
  line-height: 1.5;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.outline-toc__arrow {
  color: var(--text-muted);
  font-size: 0.85rem;
  transition: transform 0.2s;
}

.outline-toc__item:hover .outline-toc__arrow {
  transform: translateX(3px);
  color: var(--color-primary);
}

.outline-toc__hint {
  margin: 0;
  font-size: 0.78rem;
  color: var(--text-muted);
  text-align: center;
}

/* Characters */
.characters-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  max-height: 600px;
  overflow-y: auto;
}

.character-group {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.character-group__header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.character-group__icon {
  font-size: 1rem;
}

.character-group__title {
  margin: 0;
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--text-primary);
}

.character-group__count {
  margin-left: auto;
  padding: 0.15rem 0.5rem;
  background: rgba(255, 255, 255, 0.05);
  border-radius: 999px;
  font-size: 0.75rem;
  color: var(--text-tertiary);
}

.character-group__list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding-left: 0.5rem;
}

.character-main-panel {
  height: 100%;
}

.chapter-main-panel {
  height: 100%;
}

.chapter-dialog--panel {
  height: 100%;
}

.character-detail {
  display: grid;
  gap: 1.1rem;
  height: 100%;
  padding: 1.2rem;
}

.character-detail__header {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  align-items: flex-start;
  padding-bottom: 0.9rem;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.character-detail__eyebrow {
  margin: 0 0 0.35rem;
  color: var(--text-tertiary);
  font-size: 0.8rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.character-detail__header h2 {
  margin: 0;
  font-family: var(--font-display);
  color: var(--text-primary);
}

.character-detail__type {
  margin: 0.45rem 0 0;
  color: var(--text-secondary);
}

.character-detail__quality {
  flex-shrink: 0;
  padding: 0.4rem 0.7rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.04);
  color: var(--text-primary);
  font-size: 0.82rem;
}

.character-detail__body {
  max-width: 70ch;
  line-height: 1.9;
  color: var(--text-secondary);
}

.character-detail__body p {
  margin: 0;
  white-space: pre-wrap;
}

.character-card {
  background: rgba(255, 255, 255, 0.02);
  padding: 0.9rem;
  border-radius: 1rem;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.character-card--compact {
  padding: 0.75rem;
  cursor: pointer;
  transition: all 0.2s ease;
}

.character-card--compact:hover {
  border-color: var(--color-primary);
}

.character-card--active {
  border-color: rgba(221, 210, 194, 0.42);
  background: rgba(255, 255, 255, 0.05);
}

.character-card__name {
  margin: 0 0 0.35rem;
  font-size: 0.95rem;
  font-weight: 600;
  color: var(--text-primary);
}

.character-card__profile {
  color: var(--text-secondary);
  font-size: 0.85rem;
  margin: 0;
  line-height: 1.6;
}

.character-card__quality {
  margin-top: 0.5rem;
  font-size: 0.75rem;
  color: var(--text-tertiary);
}

/* Chapters */
.chapters-list {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.chapters-list--sidebar {
  max-width: 100%;
  margin: 0;
  padding: 0.9rem;
}

.chapter-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: rgba(255, 255, 255, 0.02);
  padding: 0.88rem;
  border-radius: 1rem;
  border: 1px solid rgba(255, 255, 255, 0.08);
  cursor: pointer;
  transition: all 0.2s;
}

.chapter-item:hover {
  border-color: var(--color-primary);
}

.chapter-item--active {
  border-color: rgba(221, 210, 194, 0.42);
  background: rgba(255, 255, 255, 0.05);
}

.chapter-info {
  display: flex;
  align-items: center;
  gap: 0.8rem;
}

.chapter-copy {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.chapter-number {
  font-size: 0.875rem;
  color: var(--text-tertiary);
  min-width: 80px;
}

.chapter-info h4 {
  margin: 0;
  font-family: var(--font-display);
  font-size: 1.04rem;
}

.chapter-hint {
  margin: 0;
  color: var(--text-tertiary);
  font-size: 0.8125rem;
}

.chapter-item--locked {
  opacity: 0.82;
}

.chapter-status {
  font-size: 0.75rem;
  padding: 0.25rem 0.5rem;
  border-radius: var(--radius-sm);
}

.chapter-status.planned {
  background: var(--color-neutral-light);
  color: var(--color-neutral);
}

.chapter-status.in_progress {
  background: var(--color-warning-light);
  color: var(--color-warning);
}

.chapter-status.completed {
  background: var(--color-success-light);
  color: var(--color-success);
}

.chapter-dialog {
  width: min(900px, 92vw);
  max-height: 85vh;
  display: flex;
  flex-direction: column;
}

.chapter-dialog--inline {
  width: 100%;
  max-height: none;
  min-height: 100%;
  background: transparent;
  border: none;
  box-shadow: none;
}

.chapter-dialog__header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.85rem;
  padding: 1rem 1.2rem 0.85rem;
  border-bottom: 1px solid var(--border-light);
}

.chapter-dialog__header h2 {
  margin: 0;
  color: var(--text-primary);
}

.chapter-dialog__eyebrow {
  margin: 0 0 0.375rem;
  color: var(--text-tertiary);
  font-size: 0.875rem;
}

.chapter-dialog__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.65rem;
  padding: 0.8rem 1.2rem;
  border-bottom: 1px solid var(--border-light);
  color: var(--text-secondary);
  font-size: 0.875rem;
}

.chapter-dialog__body {
  overflow-y: auto;
  padding: 1.35rem 1.2rem 0;
}

.chapter-dialog__content {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.chapter-dialog__summary {
  margin: 0;
  color: var(--text-secondary);
  font-size: 0.875rem;
}

.chapter-dialog__text {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  color: var(--text-primary);
  font-family: var(--font-display);
  font-size: 1.08rem;
  line-height: 1.95;
}

.chapter-dialog__caret {
  display: inline-block;
  width: 0.6ch;
  margin-left: 0.08rem;
  border-right: 2px solid rgba(221, 210, 194, 0.9);
  animation: chapter-caret-blink 1s steps(1) infinite;
  vertical-align: text-bottom;
}

.chapter-dialog__stream-anchor {
  width: 100%;
  height: 1px;
}

@keyframes chapter-caret-blink {
  0%, 50% {
    opacity: 1;
  }

  50.01%, 100% {
    opacity: 0;
  }
}

/* Chat Dialog */
.chat-dialog {
  width: min(680px, 92vw);
  height: 80vh;
  display: flex;
  flex-direction: column;
}

.chat-panel {
  width: 100%;
  min-height: 420px;
  height: 520px;
}

.chat-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.9rem 1.2rem;
  border-bottom: 1px solid var(--border-light);
}

.chat-header h2 {
  margin: 0;
  font-size: 1.08rem;
}

.btn-close {
  background: transparent;
  border: none;
  font-size: 1.5rem;
  cursor: pointer;
  color: var(--text-secondary);
}

.chat-messages {
  flex: 1;
  overflow-y: auto;
  padding: 0.9rem;
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
}

.message {
  max-width: 72%;
  padding: 0.65rem 0.9rem;
  border-radius: 0.95rem;
  line-height: 1.7;
}

.message.user {
  align-self: flex-end;
  background: rgba(255, 255, 255, 0.05);
  color: var(--text-primary);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.message.agent {
  align-self: flex-start;
  background: rgba(255, 255, 255, 0.03);
  color: var(--text-primary);
}

.chat-input {
  padding: 0.85rem;
  border-top: 1px solid var(--border-light);
  display: flex;
  gap: 0.45rem;
}

.chat-input textarea {
  flex: 1;
  resize: none;
  font-family: inherit;
}

.btn-send {
  padding: 0.78rem 1.1rem;
  background: var(--accent-gold);
  color: #111418;
  border-radius: 999px;
  cursor: pointer;
  font-weight: 700;
}

.btn-send:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.loading, .empty-state {
  text-align: center;
  padding: 2.2rem 1rem;
  color: var(--text-secondary);
}

.quality-score {
  font-size: 0.875rem;
  color: var(--text-secondary);
  margin-top: 0.5rem;
}

.workflow-alert {
  padding: var(--spacing-md);
  border-radius: var(--radius-xl);
  border: 1px solid var(--border-light);
  border-left-width: 3px;
  max-width: 100%;
}
.workflow-alert--failed {
  background: rgba(255, 255, 255, 0.02);
  border-color: rgba(201, 149, 153, 0.24);
}
.workflow-alert--paused {
  background: rgba(255, 255, 255, 0.02);
  border-color: rgba(208, 192, 161, 0.24);
}
.workflow-alert--rollback {
  background: rgba(255, 255, 255, 0.02);
  border-color: rgba(158, 178, 200, 0.22);
}

@media (max-width: 980px) {
  .project-workbench {
    grid-template-columns: 1fr;
  }

  .editor-sidebar {
    position: static;
  }

  .editor-main__surface {
    min-height: 0;
  }

  .project-header {
    flex-direction: column;
  }

  .agent-status__header,
  .workflow-stage__header,
  .agent-running-item__top,
  .agent-history__header,
  .agent-history__item {
    flex-direction: column;
    align-items: flex-start;
  }

  .agent-dashboard {
    grid-template-columns: 1fr;
  }

  .agent-dashboard--main {
    grid-template-columns: 1fr;
  }

  .workflow-overview__stats,
  .agent-focus__metrics {
    grid-template-columns: 1fr 1fr;
  }

  .workflow-graph--grid {
    grid-template-columns: 1fr;
  }

  .workflow-node__flow--grid {
    position: static;
    transform: none;
    justify-self: center;
  }

  .header-actions,
  .project-meta,
  .outline-meta,
  .chapter-info {
    flex-wrap: wrap;
  }
}
.workflow-alert__header {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  margin-bottom: var(--spacing-xs);
}
.workflow-alert__icon {
  font-weight: var(--font-weight-bold);
}
.workflow-alert__title {
  font-weight: var(--font-weight-semibold);
  color: var(--text-primary);
}
.workflow-alert__reason {
  color: var(--text-secondary);
  font-size: var(--font-size-sm);
  margin: 0;
}
.workflow-alert__issues {
  margin: var(--spacing-xs) 0 0;
  padding-left: var(--spacing-md);
  font-size: var(--font-size-sm);
  color: var(--text-secondary);
}
</style>
