# 数据库设计

## 一、核心表结构

### 1. novel_projects（小说项目表）
- id, name, genre
- target_word_count_min/max/optimal
- actual_word_count, status
- user_input（用户原始创意）

### 2. volumes（卷规划表）
- id, project_id, volume_number, name
- target_word_count_min/max, actual_word_count
- chapter_count
- structure_opening/development/twist/climax（起承转合章节数）
- status

### 3. volume_contents（卷内容表）
- id, volume_id, agent_type
- core_plot, turning_point, climax_point
- phase_opening/development/twist/climax
- word_count, quality_score
- iteration_count

### 4. chapters（章节规划表）
- id, volume_id, chapter_number, name
- target_word_count_min/max, actual_word_count
- phase（起承转合）, position_in_phase
- must_have_hook/dialogue/action
- status

### 5. chapter_contents（章节内容表）
- id, chapter_id, agent_type
- core_event, hook, has_dialogue
- chapter_text（最终文本）
- word_count, quality_score
- iteration_count, rollback_count

### 6. outlines（大纲表）
- id, project_id, agent_type
- main_plot, world_setting（JSON）
- volume_count, total_chapters
- word_count, quality_score

### 7. characters（人物表）
- id, project_id, character_type
- name, profile（JSON）
- relationships（JSON）
- growth_trajectory（JSON）
- quality_score

### 8. agent_outputs（Agent输出历史表）
- id, project_id, agent_type, output_type
- output_data（JSON）
- quality_score, validation_result（JSON）
- selected_model, token_usage
- retry_count

### 9. iteration_history（迭代历史表）
- id, project_id, chapter_id, agent_type
- iteration_number
- input_context, output_data（JSON）
- quality_score, feedback（JSON）
- improvement_hint, duration

### 10. rollback_history（回退历史表）
- id, project_id, chapter_id
- from_step, to_step
- reason, severity
- reader_feedback（JSON）

---

## 二、Agent记忆相关表

### 11. agent_success_cases（成功案例表）
- id, agent_type
- task_description, input_context（JSON）
- output_data（JSON）, generation_strategy
- quality_score, reader_score

### 12. agent_failed_cases（失败案例表）
- id, agent_type
- task_description, input_context（JSON）
- output_data（JSON）, feedback
- failure_reason

### 13. skill_evolution_history（Skill进化历史表）
- id, agent_type, skill_name
- skill_description, skill_logic（JSON）
- evolution_source, source_cases（JSON）
- success_rate, confidence

### 14. prompt_templates（提示词模板表）
- id, agent_type, version
- prompt_content
- optimization_reason
- effectiveness_score

### 15. context_building_history（上下文构建历史表）
- id, project_id, agent_type
- selected_model
- budget_total, budget_utilized
- compression_log（JSON）
- final_tokens
- effectiveness_quality_score

---

## 三、配置与统计表

### 16. human_interventions（人工干预历史表）
- id, project_id, chapter_id, agent_type
- intervention_type, intervention_content（JSON）
- intervention_reason
- applied（是否已应用）

### 17. agent_configs（Agent配置表）
- id, project_id, agent_type
- selected_model, selected_skills（JSON）
- generation_params（JSON）
- is_global（是否全局配置）

### 18. available_models（可用模型池配置表）
- id, model_name, model_provider
- api_endpoint, api_key_ref
- max_context_tokens
- cost_per_1k_tokens
- status（available/rate-limited/unavailable）
- usage_count

### 19. token_usage_stats（Token使用统计表）
- id, project_id, model_name
- input_tokens, output_tokens
- total_tokens, cost
- agent_type

### 20. evolution_reports（进化报告表）
- id, agent_type
- task_count, success_rate
- average_quality_score
- evolved_skills（JSON）
- prompt_optimizations（JSON）

---

## 二、数据库选择

**SQLite**（本地文件数据库）
- 无需安装数据库服务器
- 零配置，开箱即用
- 性能优秀，适合单机应用
- 数据库文件：`./data/novel-flow.db`

**Node.js库**：better-sqlite3
- 同步API，性能优秀
- 支持事务
- 支持JSON字段

---

**下一步**: 查看[API配置设计](./07-api-config.md)