"""Cross-Chapter Homogeneity Detection Agent - Detects repetition across all chapters"""

import re
from itertools import combinations
from typing import Any, Dict, List, Optional, Set, Tuple

from .base_agent import BaseAgent, AgentOutput


class CrossChapterHomogeneityAgent(BaseAgent):
    """
    Agent responsible for cross-chapter homogeneity detection.

    Responsibilities:
    - 情节重复检测（关键事件、冲突模式跨章节比对）
    - 人物设定重复（角色行为、关系模式跨章节比对）
    - 世界观设定重复（场景描述、规则说明跨章节比对）

    Detects homogeneity across the ENTIRE book (not just adjacent chapters).

    Output:
    - homogeneity_score (0-100, higher = more homogeneous/repetitive)
    - repeated_elements (detailed list of detected repetitions)

    同质化阈值: 65 分（合格线，低于 65 为不合格）
    """

    # 冲突模式关键词
    CONFLICT_PATTERNS = {
        "战斗冲突": ["战斗", "打斗", "交手", "对决", "厮杀", "搏斗", "攻击", "防御", "反击"],
        "谈判冲突": ["谈判", "交涉", "商议", "协商", "条件", "筹码", "妥协", "让步"],
        "智斗冲突": ["计谋", "陷阱", "布局", "算计", "阴谋", "阳谋", "策略", "智取"],
        "情感冲突": ["争吵", "误会", "背叛", "嫉妒", "怨恨", "愤怒", "失望", "心碎"],
        "权力冲突": ["争夺", "权力", "地位", "统治", "臣服", "反抗", "压迫", "起义"],
    }

    # 情节推进模式
    PLOT_PROGRESS_PATTERNS = {
        "升级突破": ["突破", "晋级", "进阶", "提升", "领悟", "觉醒", "蜕变"],
        "发现秘密": ["发现", "秘密", "真相", "隐藏", "揭露", "曝光", "揭开"],
        "遭遇危机": ["危机", "危险", "威胁", "追杀", "围困", "绝境", "生死"],
        "获得机缘": ["机缘", "奇遇", "宝物", "传承", "奖励", "收获", "意外之喜"],
        "关系变化": ["关系", "感情", "信任", "怀疑", "决裂", "和好", "结盟"],
    }

    # 世界观设定模式
    WORLD_SETTING_PATTERNS = {
        "等级体系": ["等级", "境界", "阶位", "品级", "段位", "层次", "修为"],
        "地理设定": ["大陆", "帝国", "王国", "城池", "山脉", "河流", "森林", "沙漠"],
        "组织势力": ["宗门", "门派", "家族", "势力", "组织", "联盟", "公会", "帮派"],
        "力量体系": ["灵力", "魔力", "斗气", "真气", "元气", "法力", "魂力"],
        "规则说明": ["规则", "法则", "定律", "禁忌", "限制", "条件", "要求"],
    }

    # 场景描述模板（用于检测世界观设定重复）
    SCENE_DESCRIPTION_PATTERNS = [
        r"只见.{0,30}(巍峨|雄伟|壮观|宏伟|巨大)",
        r"一座.{0,20}(矗立|耸立|屹立|坐落)",
        r"空气中弥漫着.{0,20}(气息|味道|味道|感觉)",
        r"四周.{0,20}(寂静|安静|喧嚣|嘈杂|死寂)",
        r"天空.{0,20}(阴沉|晴朗|昏暗|明亮|乌云密布)",
    ]

    # 人物行为模式
    CHARACTER_BEHAVIOR_PATTERNS = {
        "冷笑": ["冷笑", "嗤笑", "讥笑", "嘲讽"],
        "震惊": ["震惊", "目瞪口呆", "难以置信", "大吃一惊", "骇然"],
        "愤怒": ["愤怒", "怒火", "暴怒", "大怒", "怒火中烧"],
        "沉思": ["沉思", "思索", "思考", "琢磨", "沉吟"],
        "微笑": ["微笑", "轻笑", "浅笑", "莞尔", "笑意"],
    }

    def __init__(self, model: str = "qwen-long"):
        super().__init__(
            name="CrossChapterHomogeneityAgent",
            role="跨章节同质化检测师",
            goal="检测全书范围内的跨章节同质化，识别情节、人物、设定的重复模式",
            model=model,
        )

    async def execute(self, input_data: Dict[str, Any]) -> AgentOutput:
        """
        Detect cross-chapter homogeneity across the entire book.

        Args:
            input_data: {
                "chapters": List[Dict],  # Required: list of chapter dicts
                    Each chapter: {
                        "chapter_id": str/int,
                        "chapter_number": int,
                        "title": str,
                        "content": str,
                        "characters": List[str],  # optional
                        "setting": str,  # optional
                    }
                "genre": str,  # optional
                "similarity_threshold": float,  # optional, default 0.15
            }

        Returns:
            AgentOutput with homogeneity_score and repeated_elements
        """
        try:
            chapters = input_data.get("chapters")
            if not chapters or not isinstance(chapters, list):
                return AgentOutput(
                    success=False, error="Missing required field: chapters (list)"
                )

            if len(chapters) < 2:
                return AgentOutput(
                    success=True,
                    data={
                        "homogeneity_score": 0,
                        "repeated_elements": [],
                        "plot_repetition": 0,
                        "character_repetition": 0,
                        "setting_repetition": 0,
                        "threshold": 65,
                        "passes_threshold": True,
                        "note": "少于2章，无法进行跨章节检测",
                    },
                    quality_score=100,
                    metadata=self.build_execution_metadata(
                        extra_metadata={"chapter_count": len(chapters)}
                    ),
                )

            genre = input_data.get("genre", "玄幻")
            similarity_threshold = input_data.get("similarity_threshold", 0.15)

            model_config = input_data.get("modelConfig")
            if model_config:
                self.set_model_config(model_config)

            # Normalize chapters
            normalized_chapters = self._normalize_chapters(chapters)

            # Run three detection dimensions across ALL chapters
            plot_result = self._detect_plot_repetition(
                normalized_chapters, similarity_threshold
            )
            character_result = self._detect_character_repetition(
                normalized_chapters, similarity_threshold
            )
            setting_result = self._detect_setting_repetition(
                normalized_chapters, similarity_threshold
            )

            # Calculate composite homogeneity score
            homogeneity_score = self._calculate_homogeneity_score(
                plot_result, character_result, setting_result
            )

            # Collect all repeated elements
            repeated_elements = self._collect_repeated_elements(
                plot_result, character_result, setting_result
            )

            # Quality breakdown for metadata
            quality_breakdown = {
                "plot_repetition_score": plot_result["repetition_percentage"],
                "character_repetition_score": character_result["repetition_percentage"],
                "setting_repetition_score": setting_result["repetition_percentage"],
            }

            return AgentOutput(
                success=True,
                data={
                    "homogeneity_score": homogeneity_score,
                    "repeated_elements": repeated_elements,
                    "plot_repetition": plot_result["repetition_percentage"],
                    "character_repetition": character_result["repetition_percentage"],
                    "setting_repetition": setting_result["repetition_percentage"],
                    "threshold": 65,
                    "passes_threshold": homogeneity_score < 65,
                    "chapter_pairs_analyzed": plot_result["total_pairs"],
                    "high_similarity_pairs": plot_result["high_similarity_pairs"],
                },
                quality_score=max(0, 100 - homogeneity_score),
                metadata=self.build_execution_metadata(
                    extra_metadata={
                        "chapter_count": len(normalized_chapters),
                        "genre": genre,
                        "similarity_threshold": similarity_threshold,
                    },
                    quality_breakdown=quality_breakdown,
                ),
            )

        except Exception as e:
            return AgentOutput(
                success=False,
                error=f"Failed to detect cross-chapter homogeneity: {str(e)}",
            )

    def _normalize_chapters(self, chapters: List[Dict]) -> List[Dict]:
        """Normalize chapter data to ensure consistent structure."""
        normalized = []
        for idx, chapter in enumerate(chapters):
            normalized.append(
                {
                    "chapter_id": chapter.get("chapter_id", idx),
                    "chapter_number": chapter.get("chapter_number", idx + 1),
                    "title": chapter.get("title", f"第{idx + 1}章"),
                    "content": chapter.get("content", ""),
                    "characters": chapter.get("characters", []),
                    "setting": chapter.get("setting", ""),
                }
            )
        return normalized

    def _normalize_text(self, text: str) -> str:
        """Normalize text for comparison (remove punctuation, whitespace)."""
        # Remove all punctuation (Chinese and English) and whitespace
        text = re.sub(r"\s+", "", text)
        # Remove common punctuation characters
        punct_chars = "\u3000\u3001\u3002\uFF01\uFF1F\uFF1B\uFF1A\u201C\u201D\u2018\u2019\u300A\u300B\uFF08\uFF09\u3010\u3011\u2014\u2013,.!?;:\"\'()[]-"
        for ch in punct_chars:
            text = text.replace(ch, "")
        return text.strip().lower()

    def _build_shingles(self, text: str, size: int = 4) -> Set[str]:
        """Build character shingles for Jaccard similarity."""
        normalized = self._normalize_text(text)
        if not normalized:
            return set()
        if len(normalized) <= size:
            return {normalized}
        return {normalized[i : i + size] for i in range(len(normalized) - size + 1)}

    def _jaccard_similarity(self, set_a: Set[str], set_b: Set[str]) -> float:
        """Calculate Jaccard similarity between two sets."""
        if not set_a or not set_b:
            return 0.0
        intersection = len(set_a & set_b)
        union = len(set_a | set_b)
        return intersection / union if union > 0 else 0.0

    def _detect_plot_repetition(
        self, chapters: List[Dict], threshold: float
    ) -> Dict[str, Any]:
        """
        检测跨章节情节重复。

        Compares ALL chapter pairs (not just adjacent) for:
        - Text similarity (shingle-based)
        - Conflict pattern repetition
        - Plot progression pattern repetition

        Returns:
            {
                "repetition_percentage": float (0-100),
                "high_similarity_pairs": List[Dict],
                "conflict_pattern_repeats": List[Dict],
                "plot_progression_repeats": List[Dict],
                "total_pairs": int,
            }
        """
        total_chapters = len(chapters)
        total_pairs = 0
        high_similarity_pairs = []
        conflict_pattern_repeats = []
        plot_progression_repeats = []

        # Compare ALL chapter pairs (full book range)
        for i, j in combinations(range(total_chapters), 2):
            ch_a = chapters[i]
            ch_b = chapters[j]

            if not ch_a["content"] or not ch_b["content"]:
                continue

            total_pairs += 1

            # Text similarity via shingles
            sim = self._jaccard_similarity(
                self._build_shingles(ch_a["content"]),
                self._build_shingles(ch_b["content"]),
            )

            if sim >= threshold:
                high_similarity_pairs.append(
                    {
                        "chapter_a": ch_a["chapter_id"],
                        "chapter_b": ch_b["chapter_id"],
                        "chapter_a_number": ch_a["chapter_number"],
                        "chapter_b_number": ch_b["chapter_number"],
                        "similarity": round(sim, 4),
                        "distance": abs(ch_a["chapter_number"] - ch_b["chapter_number"]),
                    }
                )

        # Detect conflict pattern repetition across chapters
        chapter_conflict_patterns = {}
        for chapter in chapters:
            if not chapter["content"]:
                continue
            patterns_found = []
            for pattern_name, keywords in self.CONFLICT_PATTERNS.items():
                for kw in keywords:
                    if kw in chapter["content"]:
                        patterns_found.append(pattern_name)
                        break
            if patterns_found:
                chapter_conflict_patterns[chapter["chapter_id"]] = patterns_found

        # Find repeated conflict patterns across non-adjacent chapters
        conflict_pattern_set = {}
        for ch_id, patterns in chapter_conflict_patterns.items():
            key = tuple(sorted(patterns))
            if key not in conflict_pattern_set:
                conflict_pattern_set[key] = []
            conflict_pattern_set[key].append(ch_id)

        for patterns, ch_ids in conflict_pattern_set.items():
            if len(ch_ids) > 1:
                conflict_pattern_repeats.append(
                    {
                        "conflict_patterns": list(patterns),
                        "chapters": ch_ids,
                        "occurrence_count": len(ch_ids),
                    }
                )

        # Detect plot progression pattern repetition
        chapter_plot_patterns = {}
        for chapter in chapters:
            if not chapter["content"]:
                continue
            patterns_found = []
            for pattern_name, keywords in self.PLOT_PROGRESS_PATTERNS.items():
                for kw in keywords:
                    if kw in chapter["content"]:
                        patterns_found.append(pattern_name)
                        break
            if patterns_found:
                chapter_plot_patterns[chapter["chapter_id"]] = patterns_found

        plot_pattern_set = {}
        for ch_id, patterns in chapter_plot_patterns.items():
            key = tuple(sorted(patterns))
            if key not in plot_pattern_set:
                plot_pattern_set[key] = []
            plot_pattern_set[key].append(ch_id)

        for patterns, ch_ids in plot_pattern_set.items():
            if len(ch_ids) > 1:
                plot_progression_repeats.append(
                    {
                        "plot_progression_patterns": list(patterns),
                        "chapters": ch_ids,
                        "occurrence_count": len(ch_ids),
                    }
                )

        # Calculate repetition percentage
        # Based on: high similarity pairs ratio + pattern repetition ratio
        similarity_ratio = (
            len(high_similarity_pairs) / max(total_pairs, 1)
        ) * 100
        pattern_repeat_ratio = (
            len(conflict_pattern_repeats) + len(plot_progression_repeats)
        ) / max(total_chapters, 1) * 50

        repetition_percentage = min(100, similarity_ratio * 60 + pattern_repeat_ratio * 40)

        return {
            "repetition_percentage": round(repetition_percentage, 2),
            "high_similarity_pairs": high_similarity_pairs,
            "conflict_pattern_repeats": conflict_pattern_repeats,
            "plot_progression_repeats": plot_progression_repeats,
            "total_pairs": total_pairs,
        }

    def _detect_character_repetition(
        self, chapters: List[Dict], threshold: float
    ) -> Dict[str, Any]:
        """
        检测跨章节人物设定重复。

        Detects:
        - Character behavior pattern repetition (same reactions across chapters)
        - Character relationship pattern repetition
        - Template character descriptions

        Returns:
            {
                "repetition_percentage": float (0-100),
                "behavior_pattern_repeats": List[Dict],
                "character_description_similarity": List[Dict],
                "total_characters_analyzed": int,
            }
        """
        behavior_pattern_repeats = []
        character_description_similarity = []

        # Extract character behavior patterns per chapter
        chapter_behavior_patterns = {}
        for chapter in chapters:
            if not chapter["content"]:
                continue
            patterns_found = []
            for pattern_name, keywords in self.CHARACTER_BEHAVIOR_PATTERNS.items():
                for kw in keywords:
                    if kw in chapter["content"]:
                        patterns_found.append(pattern_name)
                        break
            if patterns_found:
                chapter_behavior_patterns[chapter["chapter_id"]] = patterns_found

        # Find repeated behavior patterns
        behavior_set = {}
        for ch_id, patterns in chapter_behavior_patterns.items():
            key = tuple(sorted(patterns))
            if key not in behavior_set:
                behavior_set[key] = []
            behavior_set[key].append(ch_id)

        for patterns, ch_ids in behavior_set.items():
            if len(ch_ids) > 1:
                behavior_pattern_repeats.append(
                    {
                        "behavior_patterns": list(patterns),
                        "chapters": ch_ids,
                        "occurrence_count": len(ch_ids),
                    }
                )

        # Compare character descriptions across chapters (if provided)
        chapters_with_settings = [
            ch for ch in chapters if ch.get("setting") or ch.get("characters")
        ]

        for i, j in combinations(range(len(chapters_with_settings)), 2):
            ch_a = chapters_with_settings[i]
            ch_b = chapters_with_settings[j]

            # Compare character lists
            chars_a = set(ch_a.get("characters", []))
            chars_b = set(ch_b.get("characters", []))

            if chars_a and chars_b:
                overlap = chars_a & chars_b
                if overlap:
                    character_description_similarity.append(
                        {
                            "chapter_a": ch_a["chapter_id"],
                            "chapter_b": ch_b["chapter_id"],
                            "shared_characters": list(overlap),
                            "overlap_count": len(overlap),
                        }
                    )

            # Compare setting descriptions
            if ch_a.get("setting") and ch_b.get("setting"):
                setting_sim = self._jaccard_similarity(
                    self._build_shingles(ch_a["setting"]),
                    self._build_shingles(ch_b["setting"]),
                )
                if setting_sim >= threshold:
                    character_description_similarity.append(
                        {
                            "chapter_a": ch_a["chapter_id"],
                            "chapter_b": ch_b["chapter_id"],
                            "setting_similarity": round(setting_sim, 4),
                            "type": "setting_description",
                        }
                    )

        # Calculate repetition percentage
        total_chapters = len(chapters)
        behavior_repeat_ratio = (
            len(behavior_pattern_repeats) / max(total_chapters, 1)
        ) * 100
        description_sim_ratio = (
            len(character_description_similarity)
            / max(len(chapters_with_settings), 1)
        ) * 50

        repetition_percentage = min(
            100, behavior_repeat_ratio * 50 + description_sim_ratio * 50
        )

        return {
            "repetition_percentage": round(repetition_percentage, 2),
            "behavior_pattern_repeats": behavior_pattern_repeats,
            "character_description_similarity": character_description_similarity,
            "total_characters_analyzed": len(
                {c for ch in chapters for c in ch.get("characters", [])}
            ),
        }

    def _detect_setting_repetition(
        self, chapters: List[Dict], threshold: float
    ) -> Dict[str, Any]:
        """
        检测跨章节世界观设定重复。

        Detects:
        - World setting pattern repetition (等级体系, 地理设定, etc.)
        - Scene description template repetition
        - Rule/system description repetition

        Returns:
            {
                "repetition_percentage": float (0-100),
                "world_setting_repeats": List[Dict],
                "scene_description_repeats": List[Dict],
                "setting_text_similarity": List[Dict],
            }
        """
        world_setting_repeats = []
        scene_description_repeats = []
        setting_text_similarity = []

        # Detect world setting pattern repetition
        chapter_world_patterns = {}
        for chapter in chapters:
            if not chapter["content"]:
                continue
            patterns_found = []
            for pattern_name, keywords in self.WORLD_SETTING_PATTERNS.items():
                for kw in keywords:
                    if kw in chapter["content"]:
                        patterns_found.append(pattern_name)
                        break
            if patterns_found:
                chapter_world_patterns[chapter["chapter_id"]] = patterns_found

        world_pattern_set = {}
        for ch_id, patterns in chapter_world_patterns.items():
            key = tuple(sorted(patterns))
            if key not in world_pattern_set:
                world_pattern_set[key] = []
            world_pattern_set[key].append(ch_id)

        for patterns, ch_ids in world_pattern_set.items():
            if len(ch_ids) > 1:
                world_setting_repeats.append(
                    {
                        "world_setting_patterns": list(patterns),
                        "chapters": ch_ids,
                        "occurrence_count": len(ch_ids),
                    }
                )

        # Detect scene description template repetition
        chapter_scene_patterns = {}
        for chapter in chapters:
            if not chapter["content"]:
                continue
            patterns_found = []
            for pattern in self.SCENE_DESCRIPTION_PATTERNS:
                if re.search(pattern, chapter["content"]):
                    patterns_found.append(pattern)
            if patterns_found:
                chapter_scene_patterns[chapter["chapter_id"]] = patterns_found

        scene_pattern_set = {}
        for ch_id, patterns in chapter_scene_patterns.items():
            key = tuple(sorted(patterns))
            if key not in scene_pattern_set:
                scene_pattern_set[key] = []
            scene_pattern_set[key].append(ch_id)

        for patterns, ch_ids in scene_pattern_set.items():
            if len(ch_ids) > 1:
                scene_description_repeats.append(
                    {
                        "scene_description_patterns": patterns,
                        "chapters": ch_ids,
                        "occurrence_count": len(ch_ids),
                    }
                )

        # Compare setting text similarity across chapters
        chapters_with_settings = [ch for ch in chapters if ch.get("setting")]
        for i, j in combinations(range(len(chapters_with_settings)), 2):
            ch_a = chapters_with_settings[i]
            ch_b = chapters_with_settings[j]

            if ch_a.get("setting") and ch_b.get("setting"):
                sim = self._jaccard_similarity(
                    self._build_shingles(ch_a["setting"]),
                    self._build_shingles(ch_b["setting"]),
                )
                if sim >= threshold:
                    setting_text_similarity.append(
                        {
                            "chapter_a": ch_a["chapter_id"],
                            "chapter_b": ch_b["chapter_id"],
                            "similarity": round(sim, 4),
                        }
                    )

        # Calculate repetition percentage
        total_chapters = len(chapters)
        world_repeat_ratio = (
            len(world_setting_repeats) / max(total_chapters, 1)
        ) * 100
        scene_repeat_ratio = (
            len(scene_description_repeats) / max(total_chapters, 1)
        ) * 100
        text_sim_ratio = (
            len(setting_text_similarity) / max(len(chapters_with_settings), 1)
        ) * 50

        repetition_percentage = min(
            100,
            world_repeat_ratio * 40 + scene_repeat_ratio * 30 + text_sim_ratio * 30,
        )

        return {
            "repetition_percentage": round(repetition_percentage, 2),
            "world_setting_repeats": world_setting_repeats,
            "scene_description_repeats": scene_description_repeats,
            "setting_text_similarity": setting_text_similarity,
        }

    def _calculate_homogeneity_score(
        self,
        plot_result: Dict[str, Any],
        character_result: Dict[str, Any],
        setting_result: Dict[str, Any],
    ) -> int:
        """
        计算综合同质化分数。

        公式: 同质化分数 = 情节重复度 x 0.4 + 人物重复度 x 0.35 + 设定重复度 x 0.25

        Returns:
            homogeneity_score (0-100, higher = more homogeneous)
        """
        plot_rep = plot_result["repetition_percentage"]
        char_rep = character_result["repetition_percentage"]
        setting_rep = setting_result["repetition_percentage"]

        composite = plot_rep * 0.40 + char_rep * 0.35 + setting_rep * 0.25

        return max(0, min(100, int(round(composite))))

    def _collect_repeated_elements(
        self,
        plot_result: Dict[str, Any],
        character_result: Dict[str, Any],
        setting_result: Dict[str, Any],
    ) -> List[Dict[str, Any]]:
        """Collect all repeated elements into a unified list."""
        elements = []

        # Plot repetition elements
        for pair in plot_result.get("high_similarity_pairs", []):
            elements.append(
                {
                    "type": "plot_similarity",
                    "detail": f"章节 {pair['chapter_a_number']} 与 {pair['chapter_b_number']} 文本相似度 {pair['similarity']:.2%}",
                    "chapters": [pair["chapter_a"], pair["chapter_b"]],
                    "severity": "high" if pair["similarity"] > 0.3 else "medium",
                }
            )

        for repeat in plot_result.get("conflict_pattern_repeats", []):
            elements.append(
                {
                    "type": "conflict_pattern_repeat",
                    "detail": f"冲突模式 {', '.join(repeat['conflict_patterns'])} 在 {repeat['occurrence_count']} 章中重复",
                    "chapters": repeat["chapters"],
                    "severity": "medium",
                }
            )

        for repeat in plot_result.get("plot_progression_repeats", []):
            elements.append(
                {
                    "type": "plot_progression_repeat",
                    "detail": f"情节推进模式 {', '.join(repeat['plot_progression_patterns'])} 在 {repeat['occurrence_count']} 章中重复",
                    "chapters": repeat["chapters"],
                    "severity": "medium",
                }
            )

        # Character repetition elements
        for repeat in character_result.get("behavior_pattern_repeats", []):
            elements.append(
                {
                    "type": "behavior_pattern_repeat",
                    "detail": f"人物行为模式 {', '.join(repeat['behavior_patterns'])} 在 {repeat['occurrence_count']} 章中重复",
                    "chapters": repeat["chapters"],
                    "severity": "medium",
                }
            )

        for sim in character_result.get("character_description_similarity", []):
            if "shared_characters" in sim:
                elements.append(
                    {
                        "type": "shared_characters",
                        "detail": f"章节 {sim['chapter_a']} 与 {sim['chapter_b']} 共享角色 {', '.join(sim['shared_characters'])}",
                        "chapters": [sim["chapter_a"], sim["chapter_b"]],
                        "severity": "low",
                    }
                )

        # Setting repetition elements
        for repeat in setting_result.get("world_setting_repeats", []):
            elements.append(
                {
                    "type": "world_setting_repeat",
                    "detail": f"世界观设定 {', '.join(repeat['world_setting_patterns'])} 在 {repeat['occurrence_count']} 章中重复",
                    "chapters": repeat["chapters"],
                    "severity": "medium",
                }
            )

        for repeat in setting_result.get("scene_description_repeats", []):
            elements.append(
                {
                    "type": "scene_description_repeat",
                    "detail": f"场景描述模板在 {repeat['occurrence_count']} 章中重复",
                    "chapters": repeat["chapters"],
                    "severity": "low",
                }
            )

        for sim in setting_result.get("setting_text_similarity", []):
            elements.append(
                {
                    "type": "setting_text_similarity",
                    "detail": f"章节 {sim['chapter_a']} 与 {sim['chapter_b']} 设定文本相似度 {sim['similarity']:.2%}",
                    "chapters": [sim["chapter_a"], sim["chapter_b"]],
                    "severity": "high" if sim["similarity"] > 0.3 else "medium",
                }
            )

        return elements

    def validate(self, output: AgentOutput) -> bool:
        """
        Validate the homogeneity detection output.

        Checks:
        - Success status
        - homogeneity_score present and in range (0-100)
        - repeated_elements present
        """
        if not output.success:
            return False

        data = output.data
        if not data:
            return False

        if "homogeneity_score" not in data or "repeated_elements" not in data:
            return False

        score = data["homogeneity_score"]
        if not isinstance(score, (int, float)) or not (0 <= score <= 100):
            return False

        elements = data["repeated_elements"]
        if not isinstance(elements, list):
            return False

        # Check sub-scores if present
        for key in ["plot_repetition", "character_repetition", "setting_repetition"]:
            if key in data:
                val = data[key]
                if not isinstance(val, (int, float)) or not (0 <= val <= 100):
                    return False

        return True

    def get_fallback_strategy(self) -> str:
        """Return fallback strategy for homogeneity detection"""
        return "skip"
