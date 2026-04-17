"""Content Generation Agent - Generates chapter content from outline"""

import re
from typing import Dict, Any
from .base_agent import BaseAgent, AgentOutput
from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage, SystemMessage

# Similarity threshold for opening detection (aligned with backend CHAPTER_TEXT_SIMILARITY_THRESHOLD)
OPENING_SIMILARITY_THRESHOLD = 0.15
# Number of recent openings to compare against
OPENING_RECENT_COMPARISON_COUNT = 3
# Shingle size for Jaccard similarity
SHINGLE_SIZE = 3


class ContentGenerationAgent(BaseAgent):
    """
    Agent responsible for generating chapter content.

    Responsibilities:
    - Generate chapter text based on chapter outline
    - Maintain writing style consistency
    - Ensure word count meets requirements
    - Follow plot structure (起承转合)

    Output:
    - Chapter draft text
    - Word count
    - Quality self-assessment
    """

    def __init__(self, model: str = "qwen-long"):
        super().__init__(
            name="ContentGenerationAgent",
            role="章节内容创作师",
            goal="根据章纲生成高质量的章节内容文本",
            model=model,
        )

    async def execute(self, input_data: Dict[str, Any]) -> AgentOutput:
        """
        Generate chapter content based on chapter outline.

        Args:
            input_data: {
                "chapter_outline": str,      # Chapter outline
                "characters": List[Dict],    # Character profiles
                "world_setting": str,        # World setting
                "target_word_count": int,    # Target word count for this chapter
                "previous_context": str      # Previous chapter context (optional)
            }

        Returns:
            AgentOutput with chapter content
        """
        try:
            chapter_outline = input_data.get("chapter_outline")
            characters = input_data.get("characters", [])
            world_setting = input_data.get("world_setting", "")
            target_word_count = input_data.get("target_word_count", 3000)
            previous_context = input_data.get("previous_context", "")
            previous_chapter_state = (
                input_data.get("previous_chapter_state")
                or input_data.get("previousChapterState")
                or {}
            )
            opening_style = (
                input_data.get("opening_style")
                or input_data.get("openingStyle")
                or "mystery_reveal"
            )
            recent_openings = (
                input_data.get("recent_openings")
                or input_data.get("recentOpenings")
                or []
            )
            chapter_word_count_min = self._normalize_positive_int(
                input_data.get("chapter_word_count_min")
            )
            chapter_word_count_max = self._normalize_positive_int(
                input_data.get("chapter_word_count_max")
            )
            target_word_count = self._resolve_target_word_count(
                target_word_count,
                chapter_word_count_min,
                chapter_word_count_max,
            )

            if not chapter_outline:
                return AgentOutput(
                    success=False, error="Missing required field: chapter_outline"
                )

            # Initialize LLM
            llm = self._create_llm()

            # Generate content
            content = await self._generate_content(
                llm,
                chapter_outline,
                characters,
                world_setting,
                target_word_count,
                previous_context,
                previous_chapter_state,
                opening_style,
                recent_openings,
                chapter_word_count_min,
                chapter_word_count_max,
            )

            text = content["text"]
            chinese_chars = len(re.findall(r"[\u4e00-\u9fff]", text))
            english_words = len(re.findall(r"[a-zA-Z]+", text))
            word_count = chinese_chars + english_words

            return AgentOutput(
                success=True,
                data={
                    "chapter_text": content["text"],
                    "word_count": word_count,
                    "plot_structure": content["plot_structure"],
                },
                quality_score=content.get("quality_score", 80),
                token_usage=content.get("token_usage", 0),
                metadata={
                    "model": self.model,
                    "target_word_count": target_word_count,
                    "actual_word_count": word_count,
                    "chapter_word_count_min": chapter_word_count_min,
                    "chapter_word_count_max": chapter_word_count_max,
                    "within_requested_range": self._is_within_requested_range(
                        word_count,
                        chapter_word_count_min,
                        chapter_word_count_max,
                    ),
                    "meets_target": self._meets_target(
                        word_count,
                        target_word_count,
                        chapter_word_count_min,
                        chapter_word_count_max,
                    ),
                    "opening_similarity": content.get("opening_similarity", {}),
                    "quality_dimensions": {
                        "word_count_compliance": self._score_word_count_compliance(
                            word_count,
                            target_word_count,
                            chapter_word_count_min,
                            chapter_word_count_max,
                        ),
                        "opening_uniqueness": self._score_opening_uniqueness(
                            content.get("opening_similarity", {})
                        ),
                        "structure_completeness": self._score_structure_completeness(
                            content.get("plot_structure", {})
                        ),
                    },
                },
            )

        except Exception as e:
            return AgentOutput(
                success=False, error=f"Failed to generate content: {str(e)}"
            )

    def validate(self, output: AgentOutput) -> bool:
        """
        Validate the content output.

        Checks:
        - Success status
        - Chapter text present
        - Word count meets minimum
        - Quality score acceptable
        """
        if not output.success:
            return False

        data = output.data
        if not data:
            return False

        # Check required fields
        if "chapter_text" not in data or "word_count" not in data:
            return False

        metadata = output.metadata or {}
        minimum_word_count = metadata.get("chapter_word_count_min", 1500)
        maximum_word_count = metadata.get("chapter_word_count_max")

        if data["word_count"] < minimum_word_count:
            return False

        if maximum_word_count is not None and data["word_count"] > maximum_word_count:
            return False

        # Check quality
        if output.quality_score and output.quality_score < 70:
            return False

        return True

    def get_fallback_strategy(self) -> str:
        """Return fallback strategy for content generation"""
        return "simplify_content"  # Simplify the content requirements

    def _create_llm(self) -> ChatOpenAI:
        """Create LangChain LLM instance"""
        return self.create_llm(temperature=0.7, max_tokens=5000)

    def _build_prompts(
        self,
        chapter_outline: str,
        characters: list,
        world_setting: str,
        target_word_count: int,
        previous_context: str,
        previous_chapter_state: Dict[str, Any],
        opening_style: str,
        recent_openings: list,
        chapter_word_count_min: int | None,
        chapter_word_count_max: int | None,
    ) -> tuple[str, str]:
        """构建提示词，强调承接事实而不是复用前文措辞。"""
        char_context = ""
        if characters:
            char_context = "\n主要角色：\n"
            for char in characters[:3]:
                char_context += (
                    f"- {char.get('name', '未知')}: {char.get('profile', '')}\n"
                )

        range_instruction = self._build_range_instruction(
            chapter_word_count_min,
            chapter_word_count_max,
        )

        system_prompt = f"""你是一位专业的网络小说作家。
你的任务是根据章纲创作精彩的章节内容。

目标字数：{target_word_count}字（允许±10%误差）
{range_instruction}

写作要求：
1. 情节结构完整（起承转合）
2. 人物形象鲜明，对话自然
3. 场景描写生动，环境氛围到位
4. 节奏张弛有度，扣人心弦
5. 文笔流畅，符合网络小说阅读习惯

去重复要求：
- 前情信息只用于承接事实，不要直接复用上章原句
- 本章必须在冲突形式、情绪重心或推进方式上与最近章节形成差异
- 避免重复使用同样的开场方式、总结句式和连续独白
- 本章开篇与最近章节开篇的字符级三元组相似度不得超过 {OPENING_SIMILARITY_THRESHOLD}

注意事项：
- 确保字数达标
- 保持与前文连贯
- 突出核心冲突和转折
- 避免冗余和注水
- 使用结构化前情（人物处境、线索进度、未解决冲突）自然延续，不要重新铺垫

{char_context}

世界观设定：
{world_setting if world_setting else "见大纲设定"}"""

        previous_context_block = (
            f"前情文本摘要（仅供参考，优先使用下方结构化前情，不可照搬原句）：\n{previous_context}\n\n"
            if previous_context
            else ""
        )

        previous_state_block = self._build_previous_state_block(previous_chapter_state)
        opening_style_block = self._build_opening_style_block(
            opening_style, recent_openings
        )

        user_prompt = f"""{previous_context_block}{previous_state_block}{opening_style_block}章纲：
{chapter_outline}

请创作本章内容，确保：
1. 完整呈现章纲中的核心情节
2. 字数达到{target_word_count}字左右
3. 情节紧凑，吸引读者
4. 严格遵守给定的单章字数范围
5. 与最近章节保持事实连贯，但表达方式、场景切入和冲突推进不要重复
6. 必须承接"上一章完成后的状态"，让人物处境、线索进度和冲突后果自然延续到本章
7. 严格遵守指定的开篇策略，首段必须明显区别于最近章节的起手方式
8. 开篇与最近章节开篇的字符级三元组相似度不得超过 {OPENING_SIMILARITY_THRESHOLD}（当前阈值）
9. 优先使用结构化前情（人物处境、线索进度、未解决冲突）来承接，而非复述前文措辞"""

        return system_prompt, user_prompt

    async def _generate_content(
        self,
        llm: Any,
        chapter_outline: str,
        characters: list,
        world_setting: str,
        target_word_count: int,
        previous_context: str,
        previous_chapter_state: Dict[str, Any],
        opening_style: str,
        recent_openings: list,
        chapter_word_count_min: int | None,
        chapter_word_count_max: int | None,
    ) -> Dict[str, Any]:
        """
        Generate chapter content using LLM.

        Returns:
            {
                "text": str,
                "plot_structure": Dict,
                "quality_score": int
            }
        """
        system_prompt, user_prompt = self._build_prompts(
            chapter_outline,
            characters,
            world_setting,
            target_word_count,
            previous_context,
            previous_chapter_state,
            opening_style,
            recent_openings,
            chapter_word_count_min,
            chapter_word_count_max,
        )

        messages = [
            SystemMessage(content=system_prompt),
            HumanMessage(content=user_prompt),
        ]

        content_parts = []
        token_usage = 0

        async for chunk in llm.astream(messages):
            text = self.extract_text_content(chunk)
            if text:
                content_parts.append(text)
                self.emit_stream_chunk(text)

            if hasattr(chunk, "response_metadata"):
                usage = chunk.response_metadata.get("token_usage", {})
                token_usage = usage.get("total_tokens", token_usage)

        content = "".join(content_parts)

        # Check opening similarity against recent openings
        opening_similarity = self._check_opening_similarity(content, recent_openings)

        # Compute dynamic quality score
        quality_score = self._compute_generation_quality(
            text=content,
            target_word_count=target_word_count,
            chapter_word_count_min=chapter_word_count_min,
            chapter_word_count_max=chapter_word_count_max,
            opening_similarity_result=opening_similarity,
            plot_structure={
                "起": "开篇铺垫",
                "承": "情节发展",
                "转": "核心转折",
                "合": "收尾留悬念",
            },
        )

        return {
            "text": content,
            "plot_structure": {
                "起": "开篇铺垫",
                "承": "情节发展",
                "转": "核心转折",
                "合": "收尾留悬念",
            },
            "quality_score": quality_score,
            "token_usage": token_usage,
            "opening_similarity": opening_similarity,
        }

    def _build_previous_state_block(
        self, previous_chapter_state: Dict[str, Any]
    ) -> str:
        if not isinstance(previous_chapter_state, dict) or not previous_chapter_state:
            return ""

        summary = str(previous_chapter_state.get("summary") or "").strip()
        key_events = (
            previous_chapter_state.get("key_events")
            or previous_chapter_state.get("keyEvents")
            or []
        )
        normalized_events = []
        if isinstance(key_events, list):
            normalized_events = [
                str(item).strip() for item in key_events if str(item).strip()
            ]

        # Structured fields for richer context handoff
        character_states = (
            previous_chapter_state.get("character_states")
            or previous_chapter_state.get("characterStates")
            or []
        )
        unresolved_conflicts = (
            previous_chapter_state.get("unresolved_conflicts")
            or previous_chapter_state.get("unresolvedConflicts")
            or []
        )
        clue_progress = (
            previous_chapter_state.get("clue_progress")
            or previous_chapter_state.get("clueProgress")
            or []
        )
        location = str(
            previous_chapter_state.get("location")
            or previous_chapter_state.get("currentLocation")
            or ""
        ).strip()
        emotional_tone = str(
            previous_chapter_state.get("emotional_tone")
            or previous_chapter_state.get("emotionalTone")
            or ""
        ).strip()

        if (
            not summary
            and not normalized_events
            and not character_states
            and not unresolved_conflicts
            and not clue_progress
        ):
            return ""

        lines = ["上一章完成后的状态（结构化前情，仅承接事实，不要重新铺垫）："]

        if summary:
            lines.append(f"- 状态摘要：{summary}")
        if normalized_events:
            lines.append(f"- 已发生关键事件：{'；'.join(normalized_events)}")
        if isinstance(character_states, list) and character_states:
            char_lines = [str(c).strip() for c in character_states if str(c).strip()]
            if char_lines:
                lines.append(f"- 人物当前处境：{'；'.join(char_lines)}")
        if isinstance(unresolved_conflicts, list) and unresolved_conflicts:
            conflict_lines = [
                str(c).strip() for c in unresolved_conflicts if str(c).strip()
            ]
            if conflict_lines:
                lines.append(f"- 未解决冲突：{'；'.join(conflict_lines)}")
        if isinstance(clue_progress, list) and clue_progress:
            clue_lines = [str(c).strip() for c in clue_progress if str(c).strip()]
            if clue_lines:
                lines.append(f"- 线索进度：{'；'.join(clue_lines)}")
        if location:
            lines.append(f"- 当前位置：{location}")
        if emotional_tone:
            lines.append(f"- 情绪基调：{emotional_tone}")

        lines.append(
            "请把这些结果当作本章开场时已经成立的事实，不要忽略、回退或重新铺垫一遍。"
        )
        lines.append(
            "人物处境、线索进度和冲突后果必须自然延续到本章，而不是从头再讲一遍。"
        )
        return "\n".join(lines) + "\n\n"

    def _build_opening_style_block(
        self, opening_style: str, recent_openings: list
    ) -> str:
        style_instruction_map = {
            "action_hook": "以正在发生的动作或危机切入，首段直接进入事件进行时。",
            "dialogue_hook": "以有张力的对话切入，首句就出现人物发声或对峙。",
            "mood_image": "以环境氛围或感官画面切入，但必须迅速带出当前冲突。",
            "mystery_reveal": "以异常现象、秘密线索或反常细节切入，引发疑问。",
            "aftermath_hook": "从上一章事件的余波或后果切入，直接展示代价与变化。",
        }
        opening_instruction = style_instruction_map.get(
            opening_style, style_instruction_map["mystery_reveal"]
        )

        normalized_recent_openings = []
        if isinstance(recent_openings, list):
            normalized_recent_openings = [
                str(item).strip() for item in recent_openings if str(item).strip()
            ][:OPENING_RECENT_COMPARISON_COUNT]

        recent_openings_block = ""
        similarity_warnings = []
        if normalized_recent_openings:
            lines = "\n".join(
                f"- 最近章节开篇样本{index + 1}：{item}"
                for index, item in enumerate(normalized_recent_openings)
            )
            recent_openings_block = (
                f"最近章节开篇参考（禁止模仿其句式、镜头顺序和起手语气）：\n{lines}\n"
            )
            # Pre-compute similarity warnings between recent openings themselves
            for i in range(len(normalized_recent_openings)):
                for j in range(i + 1, len(normalized_recent_openings)):
                    sim = self._jaccard_similarity(
                        self._build_shingles(normalized_recent_openings[i]),
                        self._build_shingles(normalized_recent_openings[j]),
                    )
                    if sim > OPENING_SIMILARITY_THRESHOLD:
                        similarity_warnings.append(
                            f"⚠️ 开篇样本{i + 1}与样本{j + 1}相似度过高({sim:.2f} > {OPENING_SIMILARITY_THRESHOLD})，本章必须与两者都明显不同"
                        )

        warning_block = ""
        if similarity_warnings:
            warning_block = (
                "开篇相似度检测警告：\n" + "\n".join(similarity_warnings) + "\n"
            )

        return (
            f"本章指定开篇策略：{opening_style}\n"
            f"策略说明：{opening_instruction}\n"
            f"{recent_openings_block}"
            f"{warning_block}"
            "禁止沿用最近章节的首句结构、场景调度方式和同类情绪起手。\n"
            f"本章开篇与任一最近章节开篇的字符级三元组相似度不得超过 {OPENING_SIMILARITY_THRESHOLD}。\n\n"
        )

    def _normalize_positive_int(self, value: Any) -> int | None:
        try:
            normalized = int(value)
        except (TypeError, ValueError):
            return None

        return normalized if normalized > 0 else None

    def _resolve_target_word_count(
        self,
        target_word_count: int,
        chapter_word_count_min: int | None,
        chapter_word_count_max: int | None,
    ) -> int:
        resolved = max(int(target_word_count), 1)
        if chapter_word_count_min is not None:
            resolved = max(resolved, chapter_word_count_min)
        if chapter_word_count_max is not None:
            resolved = min(resolved, chapter_word_count_max)
        return resolved

    def _build_range_instruction(
        self, chapter_word_count_min: int | None, chapter_word_count_max: int | None
    ) -> str:
        if chapter_word_count_min and chapter_word_count_max:
            return f"单章字数必须控制在{chapter_word_count_min}-{chapter_word_count_max}字之间。"
        if chapter_word_count_min:
            return f"单章字数至少达到{chapter_word_count_min}字。"
        if chapter_word_count_max:
            return f"单章字数不要超过{chapter_word_count_max}字。"
        return ""

    def _is_within_requested_range(
        self,
        word_count: int,
        chapter_word_count_min: int | None,
        chapter_word_count_max: int | None,
    ) -> bool:
        if chapter_word_count_min is not None and word_count < chapter_word_count_min:
            return False
        if chapter_word_count_max is not None and word_count > chapter_word_count_max:
            return False
        return True

    def _meets_target(
        self,
        word_count: int,
        target_word_count: int,
        chapter_word_count_min: int | None,
        chapter_word_count_max: int | None,
    ) -> bool:
        if chapter_word_count_min is not None or chapter_word_count_max is not None:
            return self._is_within_requested_range(
                word_count,
                chapter_word_count_min,
                chapter_word_count_max,
            )
        return abs(word_count - target_word_count) < target_word_count * 0.1

    # ── Similarity detection for opening constraint ──────────────────────

    def _build_shingles(self, text: str, size: int = SHINGLE_SIZE) -> set[str]:
        """Generate character-level shingles for similarity comparison."""
        cleaned = re.sub(r"\s+", "", text)
        if len(cleaned) < size:
            return {cleaned}
        return {cleaned[i : i + size] for i in range(len(cleaned) - size + 1)}

    def _jaccard_similarity(self, set_a: set[str], set_b: set[str]) -> float:
        """Compute Jaccard similarity between two shingle sets."""
        if not set_a and not set_b:
            return 1.0
        if not set_a or not set_b:
            return 0.0
        intersection = len(set_a & set_b)
        union = len(set_a | set_b)
        return intersection / union if union > 0 else 0.0

    def _check_opening_similarity(
        self, generated_text: str, recent_openings: list
    ) -> Dict[str, Any]:
        """
        Check if the generated text's opening is too similar to recent openings.

        Returns:
            {
                "max_similarity": float,
                "most_similar_index": int,
                "passes_threshold": bool,
                "similarities": List[float]
            }
        """
        # Extract first ~100 chars as the opening
        opening = generated_text[:100].strip()
        if not opening:
            return {
                "max_similarity": 0.0,
                "most_similar_index": -1,
                "passes_threshold": True,
                "similarities": [],
            }

        opening_shingles = self._build_shingles(opening)
        similarities = []
        normalized_openings = [
            str(item).strip() for item in (recent_openings or []) if str(item).strip()
        ][:OPENING_RECENT_COMPARISON_COUNT]

        for opening_sample in normalized_openings:
            sample_shingles = self._build_shingles(opening_sample)
            sim = self._jaccard_similarity(opening_shingles, sample_shingles)
            similarities.append(sim)

        max_sim = max(similarities) if similarities else 0.0
        most_similar_idx = similarities.index(max_sim) if similarities else -1

        return {
            "max_similarity": round(max_sim, 4),
            "most_similar_index": most_similar_idx,
            "passes_threshold": max_sim <= OPENING_SIMILARITY_THRESHOLD,
            "similarities": [round(s, 4) for s in similarities],
        }

    # ── Quality scoring for content generation ───────────────────────────

    def _compute_generation_quality(
        self,
        text: str,
        target_word_count: int,
        chapter_word_count_min: int | None,
        chapter_word_count_max: int | None,
        opening_similarity_result: Dict[str, Any],
        plot_structure: Dict[str, Any],
    ) -> int:
        """
        Compute a quality score (0-100) for generated content.

        Dimensions:
        - Word count compliance (30%)
        - Opening uniqueness (30%)
        - Plot structure completeness (25%)
        - Text richness (15%)
        """
        # 1. Word count compliance (30 points)
        word_count_score = 0
        chinese_chars = len(re.findall(r"[\u4e00-\u9fff]", text))
        english_words = len(re.findall(r"[a-zA-Z]+", text))
        actual_count = chinese_chars + english_words

        if chapter_word_count_min and chapter_word_count_max:
            if chapter_word_count_min <= actual_count <= chapter_word_count_max:
                word_count_score = 30
            elif actual_count < chapter_word_count_min:
                ratio = actual_count / chapter_word_count_min
                word_count_score = max(0, int(30 * ratio))
            else:
                ratio = chapter_word_count_max / actual_count
                word_count_score = max(0, int(30 * ratio))
        else:
            deviation = abs(actual_count - target_word_count) / max(
                target_word_count, 1
            )
            if deviation <= 0.1:
                word_count_score = 30
            elif deviation <= 0.2:
                word_count_score = 20
            elif deviation <= 0.3:
                word_count_score = 10
            else:
                word_count_score = 0

        # 2. Opening uniqueness (30 points)
        opening_score = 0
        if opening_similarity_result["passes_threshold"]:
            opening_score = 30
        else:
            max_sim = opening_similarity_result["max_similarity"]
            # Score decreases as similarity exceeds threshold
            excess = max_sim - OPENING_SIMILARITY_THRESHOLD
            opening_score = max(0, int(30 * (1 - excess / 0.5)))

        # 3. Plot structure completeness (25 points)
        structure_score = 0
        if plot_structure:
            required_parts = ["起", "承", "转", "合"]
            present = sum(1 for part in required_parts if part in plot_structure)
            structure_score = int(25 * present / len(required_parts))

        # 4. Text richness (15 points)
        richness_score = 0
        if len(text) > 0:
            # Check for dialogue presence
            dialogue_ratio = len(re.findall(r"[「\"].*?[」\"]", text)) / max(
                len(text) / 50, 1
            )
            # Check for paragraph variety
            paragraphs = [p.strip() for p in text.split("\n") if p.strip()]
            paragraph_variety = min(len(paragraphs) / 10, 1.0)
            # Check for punctuation variety
            punctuation_variety = (
                len(set(re.findall(r"[，。！？；：" "''（）【】]", text))) / 10
            )

            richness_score = int(
                5 * min(dialogue_ratio, 1)
                + 5 * paragraph_variety
                + 5 * min(punctuation_variety, 1)
            )

        total = word_count_score + opening_score + structure_score + richness_score
        return min(100, max(0, total))

    def _score_word_count_compliance(
        self,
        word_count: int,
        target_word_count: int,
        chapter_word_count_min: int | None,
        chapter_word_count_max: int | None,
    ) -> Dict[str, Any]:
        """Score word count compliance dimension (0-100)."""
        if chapter_word_count_min and chapter_word_count_max:
            if chapter_word_count_min <= word_count <= chapter_word_count_max:
                return {"score": 100, "status": "within_range"}
            elif word_count < chapter_word_count_min:
                deficit = chapter_word_count_min - word_count
                return {
                    "score": max(0, int(100 * word_count / chapter_word_count_min)),
                    "status": "below_min",
                    "deficit": deficit,
                }
            else:
                excess = word_count - chapter_word_count_max
                return {
                    "score": max(0, int(100 * chapter_word_count_max / word_count)),
                    "status": "above_max",
                    "excess": excess,
                }
        else:
            deviation = abs(word_count - target_word_count) / max(target_word_count, 1)
            if deviation <= 0.1:
                return {"score": 100, "status": "on_target"}
            elif deviation <= 0.2:
                return {"score": 75, "status": "slight_deviation"}
            elif deviation <= 0.3:
                return {"score": 50, "status": "moderate_deviation"}
            else:
                return {"score": 25, "status": "significant_deviation"}

    def _score_opening_uniqueness(
        self, opening_similarity_result: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Score opening uniqueness dimension (0-100)."""
        max_sim = opening_similarity_result.get("max_similarity", 0.0)
        passes = opening_similarity_result.get("passes_threshold", True)

        if passes:
            score = 100
            status = "unique"
        else:
            # Score decreases as similarity exceeds threshold
            excess = max_sim - OPENING_SIMILARITY_THRESHOLD
            score = max(0, int(100 * (1 - excess / 0.5)))
            status = "too_similar"

        return {
            "score": score,
            "status": status,
            "max_similarity": max_sim,
            "threshold": OPENING_SIMILARITY_THRESHOLD,
        }

    def _score_structure_completeness(
        self, plot_structure: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Score plot structure completeness dimension (0-100)."""
        required_parts = ["起", "承", "转", "合"]
        present = [part for part in required_parts if part in plot_structure]
        missing = [part for part in required_parts if part not in plot_structure]

        score = int(100 * len(present) / len(required_parts))
        return {
            "score": score,
            "present": present,
            "missing": missing,
            "status": "complete" if not missing else "incomplete",
        }
