"""Originality Detection Agent - Detects AI-generated patterns and template expressions"""

import re
from collections import Counter
from typing import Any, Dict, List

from .base_agent import BaseAgent, AgentOutput


class OriginalityDetectionAgent(BaseAgent):
    """
    Agent responsible for originality detection.

    Responsibilities:
    - AI 套路检测（常见 AI 生成模式）
    - 模板化表达检测（重复句式、结构）
    - 情节模式重复检测

    Output:
    - originality_score (0-100)
    - detected_patterns
    - detailed analysis per dimension

    原创性阈值: 80% (良好线)
    """

    # AI 套路化表达模式
    AI_Cliche_PATTERNS = [
        # 过度使用"仿佛/似乎/宛如"
        r"仿佛.{0,10}(看到了|听到了|感受到了|明白了|理解了)",
        r"似乎.{0,10}(在诉说着|在提醒着|在暗示着)",
        r"宛如.{0,10}(一幅画|一首诗|一场梦)",
        # 空洞抒情
        r"心中涌起.{0,15}(感动|温暖|力量|希望|勇气)",
        r"内心深处.{0,15}(触动|震撼|共鸣|激荡)",
        # 套路化转折
        r"然而.{0,10}(他不知道的是|谁也没有想到|命运早已注定)",
        r"可是.{0,10}(他并不知道|谁也没料到|事情远非如此)",
        # 陈词滥调
        r"岁月.{0,10}(如梭|静好|如歌|无情)",
        r"时光.{0,10}(荏苒|飞逝|流转|倒流)",
        r"命运的齿轮.{0,10}(开始转动|悄然转动|缓缓转动)",
        # AI 常见结尾
        r"这一切.{0,10}(才刚刚开始|只是开始|不过是序幕)",
        r"故事.{0,10}(还在继续|才刚刚拉开序幕)",
        # 过度修辞
        r"犹如.{0,10}(星辰大海|璀璨明珠|划破夜空)",
        r"像是.{0,10}(被施了魔法|被按下了暂停键|时间静止)",
        # 空洞感叹
        r"不禁.{0,10}(感慨万千|唏嘘不已|长叹一声|黯然神伤)",
        r"不由得.{0,10}(心中一紧|倒吸一口凉气|暗自思忖)",
    ]

    # 模板化句式模式
    TEMPLATE_PATTERNS = [
        # "XX的YY" 过度重复结构
        r"(\w{2,4})的(\w{2,4})",
        # 排比句式模板
        r"有的.{0,20}，有的.{0,20}，有的",
        r"时而.{0,20}，时而.{0,20}，时而",
        r"一会儿.{0,20}，一会儿.{0,20}，一会儿",
        # "不仅...而且..." 套路
        r"不仅.{0,30}，而且.{0,30}",
        # "虽然...但是..." 套路
        r"虽然.{0,30}，但.{0,30}",
        # "当...的时候" 开头
        r"当.{0,20}的时候[，,]",
        # "在...中" 开头
        r"在.{0,15}中[，,]",
    ]

    # 情节模式关键词
    PLOT_TROPES = {
        "退婚流": ["退婚", "解除婚约", "撕毁婚书", "废除婚约"],
        "升级流": ["突破", "晋级", "升级", "进阶", "踏入", "境界提升"],
        "废柴逆袭": ["废物", "废柴", "天才变废物", "昔日天才", "沦为笑柄"],
        "扮猪吃虎": ["隐藏实力", "深藏不露", "扮猪吃虎", "低调", "不显山露水"],
        "重生流": ["重生", "回到过去", "时光倒流", "重新来过", "再来一次"],
        "系统流": ["系统", "叮的一声", "面板", "任务提示", "奖励"],
        "金手指": ["奇遇", "机缘", "传承", "宝物", "秘籍", "神器"],
        "打脸": ["打脸", "震惊", "目瞪口呆", "不可思议", "难以置信"],
        "师徒恋": ["师父", "徒弟", "师徒", "师尊", "弟子"],
        "青梅竹马": ["青梅竹马", "从小一起长大", "儿时玩伴", "两小无猜"],
    }

    def __init__(self, model: str = "qwen-long"):
        super().__init__(
            name="OriginalityDetectionAgent",
            role="原创性检测师",
            goal="检测文本的原创性，识别AI生成套路、模板化表达和情节模式重复",
            model=model,
        )

    async def execute(self, input_data: Dict[str, Any]) -> AgentOutput:
        """
        Detect originality of the given text.

        Args:
            input_data: {
                "content": str,  # Content to analyze
                "genre": str,  # Novel genre
                "reference_texts": list,  # Optional: reference texts for comparison
            }

        Returns:
            AgentOutput with originality_score and detected_patterns
        """
        try:
            content = input_data.get("content")
            genre = input_data.get("genre", "玄幻")
            reference_texts = input_data.get("reference_texts", [])

            if not content:
                return AgentOutput(
                    success=False, error="Missing required field: content"
                )

            model_config = input_data.get("modelConfig")
            if model_config:
                self.set_model_config(model_config)

            # Run three detection dimensions
            ai_cliche_result = self._detect_ai_cliches(content)
            template_result = self._detect_template_expressions(content)
            plot_pattern_result = self._detect_plot_patterns(content, genre)

            # Calculate composite originality score
            originality_score = self._calculate_originality_score(
                ai_cliche_result, template_result, plot_pattern_result
            )

            # Collect all detected patterns
            detected_patterns = {
                "ai_cliches": ai_cliche_result["patterns"],
                "template_expressions": template_result["patterns"],
                "plot_tropes": plot_pattern_result["patterns"],
            }

            # Quality breakdown for metadata
            quality_breakdown = {
                "ai_cliche_score": ai_cliche_result["score"],
                "template_score": template_result["score"],
                "plot_pattern_score": plot_pattern_result["score"],
            }

            return AgentOutput(
                success=True,
                data={
                    "originality_score": originality_score,
                    "detected_patterns": detected_patterns,
                    "ai_cliche_analysis": ai_cliche_result,
                    "template_analysis": template_result,
                    "plot_pattern_analysis": plot_pattern_result,
                    "threshold": 80,
                    "passes_threshold": originality_score >= 80,
                },
                quality_score=originality_score,
                metadata=self.build_execution_metadata(
                    extra_metadata={
                        "content_length": len(content),
                        "genre": genre,
                        "reference_count": len(reference_texts),
                    },
                    quality_breakdown=quality_breakdown,
                ),
            )

        except Exception as e:
            return AgentOutput(
                success=False,
                error=f"Failed to detect originality: {str(e)}",
            )

    def _detect_ai_cliches(self, content: str) -> Dict[str, Any]:
        """
        检测 AI 套路化表达。

        Returns:
            {
                "score": int (0-100, higher = more original),
                "patterns": list of detected patterns,
                "count": int,
                "density": float (patterns per 1000 chars),
            }
        """
        detected = []
        for pattern in self.AI_Cliche_PATTERNS:
            matches = re.finditer(pattern, content)
            for match in matches:
                detected.append(
                    {
                        "pattern": pattern,
                        "matched_text": match.group(0),
                        "position": match.start(),
                    }
                )

        char_count = max(len(content), 1)
        density = (len(detected) / char_count) * 1000

        # Score: fewer cliches = higher score
        # 0 cliches = 100, 5+ per 1000 chars = 0
        score = max(0, min(100, int(100 - (density * 20))))

        return {
            "score": score,
            "patterns": detected,
            "count": len(detected),
            "density": round(density, 2),
        }

    def _detect_template_expressions(self, content: str) -> Dict[str, Any]:
        """
        检测模板化表达（重复句式、结构）。

        Returns:
            {
                "score": int (0-100, higher = more original),
                "patterns": list of detected patterns,
                "repetition_ratio": float,
                "sentence_structure_variance": float,
            }
        """
        detected = []
        for pattern in self.TEMPLATE_PATTERNS:
            matches = re.finditer(pattern, content)
            for match in matches:
                detected.append(
                    {
                        "pattern": pattern,
                        "matched_text": match.group(0),
                        "position": match.start(),
                    }
                )

        # Analyze sentence structure variance
        sentences = re.split(r"[。！？；\n]+", content)
        sentences = [s.strip() for s in sentences if s.strip()]

        if len(sentences) > 1:
            lengths = [len(s) for s in sentences]
            avg_length = sum(lengths) / len(lengths)
            variance = sum((l - avg_length) ** 2 for l in lengths) / len(lengths)
            std_dev = variance**0.5
            # Normalize: std_dev 5-15 is good (per CRIE spec)
            structure_variance_score = max(
                0, min(100, int(100 - abs(std_dev - 10) * 5))
            )
        else:
            structure_variance_score = 50

        # Template pattern penalty
        char_count = max(len(content), 1)
        template_density = (len(detected) / char_count) * 1000
        template_score = max(0, min(100, int(100 - (template_density * 15))))

        # Combined score: 60% template + 40% structure variance
        score = int(template_score * 0.6 + structure_variance_score * 0.4)

        return {
            "score": score,
            "patterns": detected,
            "count": len(detected),
            "repetition_ratio": round(template_density, 2),
            "sentence_structure_variance": round(
                sum(
                    (len(s) - (sum(len(x) for x in sentences) / max(len(sentences), 1)))
                    ** 2
                    for s in sentences
                )
                / max(len(sentences), 1),
                2,
            )
            if sentences
            else 0,
        }

    def _detect_plot_patterns(self, content: str, genre: str) -> Dict[str, Any]:
        """
        检测情节模式重复（常见网文套路）。

        Returns:
            {
                "score": int (0-100, higher = more original),
                "patterns": list of detected tropes,
                "trope_count": int,
                "trope_density": float,
            }
        """
        detected_tropes = []

        for trope_name, keywords in self.PLOT_TROPES.items():
            found_keywords = []
            for keyword in keywords:
                if keyword in content:
                    found_keywords.append(keyword)

            if found_keywords:
                # Count occurrences
                total_occurrences = sum(content.count(kw) for kw in found_keywords)
                detected_tropes.append(
                    {
                        "trope": trope_name,
                        "keywords_found": found_keywords,
                        "occurrences": total_occurrences,
                    }
                )

        char_count = max(len(content), 1)
        trope_density = (len(detected_tropes) / char_count) * 1000

        # Score: fewer tropes = higher originality
        # 0 tropes = 100, 5+ distinct tropes = 0
        trope_count = len(detected_tropes)
        score = max(0, min(100, int(100 - (trope_count * 15))))

        return {
            "score": score,
            "patterns": detected_tropes,
            "trope_count": trope_count,
            "trope_density": round(trope_density, 2),
        }

    def _calculate_originality_score(
        self,
        ai_cliche_result: Dict[str, Any],
        template_result: Dict[str, Any],
        plot_pattern_result: Dict[str, Any],
    ) -> int:
        """
        计算综合原创性分数。

        权重分配:
        - AI 套路检测: 40%
        - 模板化表达: 35%
        - 情节模式重复: 25%

        Returns:
            originality_score (0-100)
        """
        ai_score = ai_cliche_result["score"]
        template_score = template_result["score"]
        plot_score = plot_pattern_result["score"]

        # Weighted composite
        composite = int(ai_score * 0.40 + template_score * 0.35 + plot_score * 0.25)

        return max(0, min(100, composite))

    def validate(self, output: AgentOutput) -> bool:
        """
        Validate the originality detection output.

        Checks:
        - Success status
        - originality_score present and in range
        - detected_patterns present
        """
        if not output.success:
            return False

        data = output.data
        if not data:
            return False

        if "originality_score" not in data or "detected_patterns" not in data:
            return False

        score = data["originality_score"]
        if not (0 <= score <= 100):
            return False

        patterns = data["detected_patterns"]
        if not isinstance(patterns, dict):
            return False

        required_keys = {"ai_cliches", "template_expressions", "plot_tropes"}
        if not required_keys.issubset(patterns.keys()):
            return False

        return True

    def get_fallback_strategy(self) -> str:
        """Return fallback strategy for originality detection"""
        return "skip"
