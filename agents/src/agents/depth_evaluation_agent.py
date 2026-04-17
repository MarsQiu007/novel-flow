"""Depth Evaluation Agent - Evaluates thematic depth, emotional layers, and ideological content"""

import re
from typing import Any, Dict, List

from .base_agent import BaseAgent, AgentOutput


class DepthEvaluationAgent(BaseAgent):
    """
    Agent responsible for depth evaluation of novel content.

    Responsibilities:
    - 主题深度评估（主题表达、思想内涵）
    - 情感层次评估（情感丰富度、层次变化）
    - 思想内涵评估（价值观表达、文化深度）

    Output:
    - depth_score (0-100)
    - depth_dimensions (主题深度、情感层次、思想内涵)

    深度分数 = 主题深度 x 0.4 + 情感层次 x 0.35 + 思想内涵 x 0.25
    阈值: 优秀 >= 80, 良好 65-79, 合格 50-64, 不合格 < 50
    """

    # 主题深度关键词 - 哲学思辨类
    PHILOSOPHICAL_TERMS = [
        "存在",
        "意义",
        "价值",
        "本质",
        "真理",
        "命运",
        "自由",
        "选择",
        "生死",
        "善恶",
        "美丑",
        "对错",
        "因果",
        "轮回",
        "宿命",
        "虚无",
        "人性",
        "灵魂",
        "信仰",
        "道德",
        "伦理",
        "正义",
        "罪恶",
        "救赎",
        "孤独",
        "绝望",
        "希望",
        "绝望与希望",
        "矛盾",
        "悖论",
        "荒诞",
        "何为",
        "为何",
        "究竟",
        "到底",
        "什么是",
        "为什么",
    ]

    # 主题深度关键词 - 社会现实类
    SOCIAL_REALITY_TERMS = [
        "阶级",
        "贫富",
        "权力",
        "压迫",
        "反抗",
        "革命",
        "变革",
        "制度",
        "社会",
        "时代",
        "历史",
        "传统",
        "现代",
        "文明",
        "进步",
        "落后",
        "公平",
        "正义",
        "不公",
        "歧视",
        "偏见",
        "偏见与包容",
        "战争",
        "和平",
        "冲突",
        "和谐",
        "秩序",
        "混乱",
        "家庭",
        "亲情",
        "友情",
        "爱情",
        "婚姻",
        "责任",
        "义务",
    ]

    # 主题深度关键词 - 多主题交织信号
    MULTI_THEME_SIGNALS = [
        "不仅",
        "而且",
        "既是",
        "也是",
        "一方面",
        "另一方面",
        "表面上",
        "实际上",
        "看似",
        "实则",
        "然而",
        "却",
        "与其说",
        "不如说",
        "并非",
        "而是",
    ]

    # 情感类型关键词
    EMOTION_CATEGORIES = {
        "喜": [
            "笑",
            "欢喜",
            "喜悦",
            "快乐",
            "开心",
            "幸福",
            "满足",
            "欣慰",
            "欣喜",
            "欢欣",
            "愉悦",
            "兴奋",
            "狂喜",
        ],
        "怒": [
            "怒",
            "愤怒",
            "生气",
            "恼怒",
            "愤慨",
            "暴怒",
            "怒火",
            "愤恨",
            "愤懑",
            "义愤",
        ],
        "哀": [
            "悲伤",
            "悲哀",
            "悲痛",
            "伤心",
            "难过",
            "哭泣",
            "流泪",
            "哀伤",
            "哀痛",
            "悲痛欲绝",
            "心如刀割",
        ],
        "惧": [
            "恐惧",
            "害怕",
            "惊恐",
            "惊慌",
            "惶恐",
            "畏惧",
            "胆怯",
            "恐慌",
            "毛骨悚然",
            "胆战心惊",
        ],
        "惊": ["惊讶", "震惊", "吃惊", "惊奇", "诧异", "愕然", "目瞪口呆", "难以置信"],
        "爱": [
            "爱",
            "喜爱",
            "热爱",
            "深情",
            "眷恋",
            "依恋",
            "倾慕",
            "爱慕",
            "倾心",
            "钟情",
        ],
        "恨": ["恨", "憎恨", "厌恶", "痛恨", "仇视", "怨恨", "嫉恨", "仇恨"],
        "思": ["思念", "想念", "怀念", "回忆", "追忆", "缅怀", "乡愁", "思乡"],
        "惭": ["惭愧", "羞愧", "内疚", "自责", "懊悔", "后悔", "悔恨", "歉疚"],
        "傲": ["骄傲", "自豪", "得意", "自信", "傲慢", "轻蔑", "不屑"],
    }

    # 情感复杂度信号 - 混合情感
    MIXED_EMOTION_SIGNALS = [
        "悲喜交加",
        "又爱又恨",
        "哭笑不得",
        "百感交集",
        "五味杂陈",
        "喜极而泣",
        "悲从中来",
        "爱恨交织",
        "又惊又喜",
        "又气又笑",
        "苦乐参半",
        "悲喜交集",
        "又悲又喜",
        "又恨又爱",
        "心中五味杂陈",
        "心情复杂",
        "难以言喻",
        "说不清道不明",
    ]

    # 情感递进信号
    EMOTION_PROGRESS_SIGNALS = [
        "渐渐",
        "逐渐",
        "慢慢",
        "愈发",
        "越发",
        "越来越",
        "从...到",
        "由...至",
        "起初",
        "后来",
        "最终",
        "先是",
        "接着",
        "然后",
        "最后",
        "终于",
        "一步步",
        "一层层",
        "一点点",
        "日益",
    ]

    # 情感高潮信号
    EMOTION_CLIMAX_SIGNALS = [
        "顿时",
        "瞬间",
        "猛然",
        "突然",
        "一下子",
        "刹那间",
        "再也",
        "忍不住",
        "终于",
        "彻底",
        "完全",
        "爆发",
        "崩溃",
        "失控",
        "决堤",
        "汹涌",
    ]

    # 价值观表达关键词
    VALUE_EXPRESSION_TERMS = [
        "应该",
        "必须",
        "应当",
        "不能",
        "不该",
        "不可",
        "对与错",
        "是与非",
        "好与坏",
        "正与邪",
        "善与恶",
        "坚持",
        "信念",
        "原则",
        "底线",
        "尊严",
        "气节",
        "勇敢",
        "坚强",
        "不屈",
        "不放弃",
        "永不",
        "善良",
        "真诚",
        "诚实",
        "宽容",
        "包容",
        "理解",
        "尊重",
        "平等",
        "自由",
        "独立",
        "自主",
    ]

    # 人性探讨关键词
    HUMAN_NATURE_TERMS = [
        "人性",
        "人心",
        "本能",
        "欲望",
        "贪婪",
        "自私",
        "无私",
        "善良",
        "邪恶",
        "复杂",
        "矛盾",
        "多面",
        "两面性",
        "弱点",
        "缺陷",
        "完美",
        "不完美",
        "真实",
        "虚伪",
        "伪装",
        "面具",
        "真心",
        "假意",
        "表里不一",
    ]

    # 社会反思关键词
    SOCIAL_REFLECTION_TERMS = [
        "反思",
        "思考",
        "审视",
        "批判",
        "质疑",
        "追问",
        "启示",
        "教训",
        "警醒",
        "警示",
        "镜鉴",
        "现实",
        "真相",
        "本质",
        "根源",
        "深层",
        "值得",
        "深思",
        "发人深省",
        "引人深思",
    ]

    # 文化传承关键词
    CULTURAL_HERITAGE_TERMS = [
        "传统",
        "文化",
        "传承",
        " heritage",
        "根脉",
        "血脉",
        "祖先",
        "先辈",
        "祖辈",
        "前人",
        "古人",
        "诗词",
        "典故",
        "典故引用",
        "成语",
        "谚语",
        "俗语",
        "礼仪",
        "规矩",
        "家风",
        "家训",
        "门风",
        "节气",
        "节日",
        "习俗",
        "风俗",
        "民俗",
        "琴棋书画",
        "诗词歌赋",
        "茶道",
        "武道",
        "医道",
    ]

    # 深度阈值
    EXCELLENT_THRESHOLD = 80
    GOOD_THRESHOLD = 65
    PASS_THRESHOLD = 50

    def __init__(self, model: str = "qwen-long"):
        super().__init__(
            name="DepthEvaluationAgent",
            role="深度评估师",
            goal="评估作品的主题深度、情感层次、思想内涵等深层质量",
            model=model,
        )

    async def execute(self, input_data: Dict[str, Any]) -> AgentOutput:
        """
        Evaluate depth of the given text.

        Args:
            input_data: {
                "content": str,  # Content to analyze
                "genre": str,  # Novel genre
                "theme": str,  # Optional: expected theme
            }

        Returns:
            AgentOutput with depth_score and depth_dimensions
        """
        try:
            content = input_data.get("content")
            genre = input_data.get("genre", "玄幻")
            theme = input_data.get("theme", "")

            if not content:
                return AgentOutput(
                    success=False, error="Missing required field: content"
                )

            model_config = input_data.get("modelConfig")
            if model_config:
                self.set_model_config(model_config)

            # Run three depth evaluation dimensions
            theme_result = self._evaluate_theme_depth(content, theme)
            emotion_result = self._evaluate_emotional_layers(content)
            ideology_result = self._evaluate_ideological_depth(content)

            # Calculate composite depth score
            depth_score = self._calculate_depth_score(
                theme_result, emotion_result, ideology_result
            )

            # Build depth dimensions
            depth_dimensions = {
                "theme_depth": theme_result["score"],
                "emotional_layers": emotion_result["score"],
                "ideological_depth": ideology_result["score"],
            }

            # Quality breakdown for metadata
            quality_breakdown = {
                "theme_depth_score": theme_result["score"],
                "emotional_layers_score": emotion_result["score"],
                "ideological_depth_score": ideology_result["score"],
            }

            return AgentOutput(
                success=True,
                data={
                    "depth_score": depth_score,
                    "depth_dimensions": depth_dimensions,
                    "theme_analysis": theme_result,
                    "emotion_analysis": emotion_result,
                    "ideology_analysis": ideology_result,
                    "threshold": self.EXCELLENT_THRESHOLD,
                    "passes_threshold": depth_score >= self.EXCELLENT_THRESHOLD,
                    "quality_level": self._get_quality_level(depth_score),
                },
                quality_score=depth_score,
                metadata=self.build_execution_metadata(
                    extra_metadata={
                        "content_length": len(content),
                        "genre": genre,
                        "theme": theme,
                    },
                    quality_breakdown=quality_breakdown,
                ),
            )

        except Exception as e:
            return AgentOutput(
                success=False,
                error=f"Failed to evaluate depth: {str(e)}",
            )

    def _evaluate_theme_depth(
        self, content: str, expected_theme: str = ""
    ) -> Dict[str, Any]:
        """
        评估主题深度。

        评估维度:
        - 主题层次（单主题/多主题/主题群）
        - 主题探讨深度（表面/中等/深入/哲学）
        - 主题与情节融合度
        - 主题普适性与时代性

        Returns:
            {
                "score": int (0-100),
                "theme_level": str,  # 单主题/多主题/主题群
                "exploration_depth": str,  # 表面/中等/深入/哲学
                "philosophical_terms_found": list,
                "social_terms_found": list,
                "multi_theme_signals": int,
            }
        """
        # Detect philosophical terms
        philosophical_found = []
        for term in self.PHILOSOPHICAL_TERMS:
            if term in content:
                philosophical_found.append(term)

        # Detect social reality terms
        social_found = []
        for term in self.SOCIAL_REALITY_TERMS:
            if term in content:
                social_found.append(term)

        # Detect multi-theme signals
        multi_theme_count = 0
        for signal in self.MULTI_THEME_SIGNALS:
            if signal in content:
                multi_theme_count += 1

        # Determine theme level
        distinct_categories = 0
        if philosophical_found:
            distinct_categories += 1
        if social_found:
            distinct_categories += 1
        if expected_theme:
            distinct_categories += 1

        if distinct_categories >= 3 or multi_theme_count >= 5:
            theme_level = "主题群"
        elif distinct_categories >= 2 or multi_theme_count >= 3:
            theme_level = "多主题"
        else:
            theme_level = "单主题"

        # Determine exploration depth
        total_depth_terms = len(philosophical_found) + len(social_found)
        char_count = max(len(content), 1)
        depth_density = (total_depth_terms / char_count) * 1000

        if depth_density >= 8 or (
            philosophical_found and len(philosophical_found) >= 5
        ):
            exploration_depth = "哲学"
        elif depth_density >= 5 or total_depth_terms >= 4:
            exploration_depth = "深入"
        elif depth_density >= 2 or total_depth_terms >= 2:
            exploration_depth = "中等"
        else:
            exploration_depth = "表面"

        # Calculate theme depth score
        # Base score from term density
        base_score = min(60, int(depth_density * 10))

        # Bonus for theme level
        level_bonus = {"主题群": 25, "多主题": 15, "单主题": 5}
        base_score += level_bonus.get(theme_level, 0)

        # Bonus for exploration depth
        depth_bonus = {"哲学": 20, "深入": 12, "中等": 6, "表面": 0}
        base_score += depth_bonus.get(exploration_depth, 0)

        # Bonus for multi-theme signals
        base_score += min(10, multi_theme_count)

        score = max(0, min(100, base_score))

        return {
            "score": score,
            "theme_level": theme_level,
            "exploration_depth": exploration_depth,
            "philosophical_terms_found": philosophical_found,
            "social_terms_found": social_found,
            "multi_theme_signals": multi_theme_count,
            "depth_density": round(depth_density, 2),
        }

    def _evaluate_emotional_layers(self, content: str) -> Dict[str, Any]:
        """
        评估情感层次。

        评估维度:
        - 情感类型丰富度（喜怒哀惧等基础情感种类）
        - 情感复杂度（单一情感/混合情感/情感转变）
        - 情感递进层次（平铺/递进/高潮/回落）
        - 共情能力（读者情感投入度）

        Returns:
            {
                "score": int (0-100),
                "emotion_types_found": list,
                "emotion_type_count": int,
                "mixed_emotion_signals": list,
                "emotion_progress_signals": int,
                "emotion_climax_signals": int,
                "complexity_level": str,
            }
        """
        # Detect emotion types
        emotions_found = []
        for emotion_name, keywords in self.EMOTION_CATEGORIES.items():
            for keyword in keywords:
                if keyword in content:
                    emotions_found.append(emotion_name)
                    break

        # Remove duplicates while preserving order
        emotions_found = list(dict.fromkeys(emotions_found))

        # Detect mixed emotion signals
        mixed_signals = []
        for signal in self.MIXED_EMOTION_SIGNALS:
            if signal in content:
                mixed_signals.append(signal)

        # Detect emotion progress signals
        progress_count = 0
        for signal in self.EMOTION_PROGRESS_SIGNALS:
            if signal in content:
                progress_count += 1

        # Detect emotion climax signals
        climax_count = 0
        for signal in self.EMOTION_CLIMAX_SIGNALS:
            if signal in content:
                climax_count += 1

        # Determine complexity level
        emotion_type_count = len(emotions_found)
        if emotion_type_count >= 6 and mixed_signals:
            complexity_level = "复杂混合"
        elif emotion_type_count >= 4:
            complexity_level = "多样转变"
        elif emotion_type_count >= 2:
            complexity_level = "基本完整"
        else:
            complexity_level = "单一"

        # Calculate emotional layers score
        # Base score from emotion type count (max 40 points)
        type_score = min(40, emotion_type_count * 7)

        # Mixed emotion bonus (max 20 points)
        mixed_bonus = min(20, len(mixed_signals) * 8)

        # Progress layer bonus (max 20 points)
        progress_bonus = min(20, progress_count * 4)

        # Climax presence bonus (max 20 points)
        climax_bonus = min(20, climax_count * 5)

        score = max(
            0, min(100, type_score + mixed_bonus + progress_bonus + climax_bonus)
        )

        return {
            "score": score,
            "emotion_types_found": emotions_found,
            "emotion_type_count": emotion_type_count,
            "mixed_emotion_signals": mixed_signals,
            "emotion_progress_signals": progress_count,
            "emotion_climax_signals": climax_count,
            "complexity_level": complexity_level,
        }

    def _evaluate_ideological_depth(self, content: str) -> Dict[str, Any]:
        """
        评估思想内涵。

        评估维度:
        - 价值观表达（明确性/合理性/进步性）
        - 人性探讨深度
        - 社会意义与反思
        - 文化内涵与传承

        Returns:
            {
                "score": int (0-100),
                "value_terms_found": list,
                "human_nature_terms_found": list,
                "social_reflection_terms_found": list,
                "cultural_terms_found": list,
                "ideological_level": str,
            }
        """
        # Detect value expression terms
        value_found = []
        for term in self.VALUE_EXPRESSION_TERMS:
            if term in content:
                value_found.append(term)

        # Detect human nature terms
        human_nature_found = []
        for term in self.HUMAN_NATURE_TERMS:
            if term in content:
                human_nature_found.append(term)

        # Detect social reflection terms
        social_reflection_found = []
        for term in self.SOCIAL_REFLECTION_TERMS:
            if term in content:
                social_reflection_found.append(term)

        # Detect cultural heritage terms
        cultural_found = []
        for term in self.CULTURAL_HERITAGE_TERMS:
            if term in content:
                cultural_found.append(term)

        # Determine ideological level
        distinct_categories = 0
        if value_found:
            distinct_categories += 1
        if human_nature_found:
            distinct_categories += 1
        if social_reflection_found:
            distinct_categories += 1
        if cultural_found:
            distinct_categories += 1

        total_terms = (
            len(value_found)
            + len(human_nature_found)
            + len(social_reflection_found)
            + len(cultural_found)
        )

        if distinct_categories >= 4 and total_terms >= 8:
            ideological_level = "深刻启发"
        elif distinct_categories >= 3 and total_terms >= 5:
            ideological_level = "独立思考"
        elif distinct_categories >= 2 and total_terms >= 3:
            ideological_level = "正确表达"
        else:
            ideological_level = "模糊浅显"

        # Calculate ideological depth score
        # Value expression score (max 30 points)
        value_score = min(30, len(value_found) * 5)

        # Human nature exploration score (max 25 points)
        human_score = min(25, len(human_nature_found) * 6)

        # Social reflection score (max 25 points)
        social_score = min(25, len(social_reflection_found) * 7)

        # Cultural heritage score (max 20 points)
        cultural_score = min(20, len(cultural_found) * 5)

        # Level bonus
        level_bonus = {"深刻启发": 15, "独立思考": 8, "正确表达": 3, "模糊浅显": 0}
        bonus = level_bonus.get(ideological_level, 0)

        score = max(
            0,
            min(100, value_score + human_score + social_score + cultural_score + bonus),
        )

        return {
            "score": score,
            "value_terms_found": value_found,
            "human_nature_terms_found": human_nature_found,
            "social_reflection_terms_found": social_reflection_found,
            "cultural_terms_found": cultural_found,
            "ideological_level": ideological_level,
            "distinct_categories": distinct_categories,
            "total_terms": total_terms,
        }

    def _calculate_depth_score(
        self,
        theme_result: Dict[str, Any],
        emotion_result: Dict[str, Any],
        ideology_result: Dict[str, Any],
    ) -> int:
        """
        计算综合深度分数。

        权重分配 (per chinese-quality-metrics.md):
        - 主题深度: 40%
        - 情感层次: 35%
        - 思想内涵: 25%

        Returns:
            depth_score (0-100)
        """
        theme_score = theme_result["score"]
        emotion_score = emotion_result["score"]
        ideology_score = ideology_result["score"]

        # Weighted composite
        composite = int(
            theme_score * 0.40 + emotion_score * 0.35 + ideology_score * 0.25
        )

        return max(0, min(100, composite))

    def _get_quality_level(self, score: int) -> str:
        """
        获取质量等级。

        Returns:
            str: 优秀/良好/合格/不合格
        """
        if score >= self.EXCELLENT_THRESHOLD:
            return "优秀"
        elif score >= self.GOOD_THRESHOLD:
            return "良好"
        elif score >= self.PASS_THRESHOLD:
            return "合格"
        else:
            return "不合格"

    def validate(self, output: AgentOutput) -> bool:
        """
        Validate the depth evaluation output.

        Checks:
        - Success status
        - depth_score present and in range
        - depth_dimensions present with all three dimensions
        """
        if not output.success:
            return False

        data = output.data
        if not data:
            return False

        if "depth_score" not in data or "depth_dimensions" not in data:
            return False

        score = data["depth_score"]
        if not (0 <= score <= 100):
            return False

        dimensions = data["depth_dimensions"]
        if not isinstance(dimensions, dict):
            return False

        required_keys = {"theme_depth", "emotional_layers", "ideological_depth"}
        if not required_keys.issubset(dimensions.keys()):
            return False

        # Validate each dimension score is in range
        for key in required_keys:
            dim_score = dimensions[key]
            if not isinstance(dim_score, (int, float)) or not (0 <= dim_score <= 100):
                return False

        return True

    def get_fallback_strategy(self) -> str:
        """Return fallback strategy for depth evaluation"""
        return "skip"
