"""Style Consistency Agent - Ensures consistent writing style throughout novel"""

import re
from typing import Any, Dict

from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage, SystemMessage

from .base_agent import BaseAgent, AgentOutput


class StyleConsistencyAgent(BaseAgent):
    """
    Agent responsible for style consistency.

    Responsibilities:
    - Analyze writing style patterns
    - Ensure consistent tone and voice
    - Maintain genre-appropriate style
    - Check language consistency

    Output:
    - Style analysis
    - Consistency report
    - Style guidelines
    """

    def __init__(self, model: str = "qwen-long"):
        super().__init__(
            name="StyleConsistencyAgent",
            role="文风统一师",
            goal="确保全文写作风格一致，同时保持语言、叙述和节奏的多样性",
            model=model,
        )

    def _create_llm(self) -> ChatOpenAI:
        return self.create_llm(temperature=0.3)

    def _extract_score(self, content: str, label: str) -> int:
        pattern = rf"{re.escape(label)}\s*[:：]\s*(\d{{1,3}})"
        match = re.search(pattern, content)
        if not match:
            return 75

        try:
            return max(0, min(100, int(match.group(1))))
        except ValueError:
            return 75

    def _parse_recommendations(self, content: str) -> list[str]:
        suggestions_section = content
        if "【建议】" in content:
            suggestions_section = content.split("【建议】", 1)[1]

        recommendations = []
        for line in suggestions_section.splitlines():
            cleaned = line.strip()
            if not cleaned or cleaned.startswith("【"):
                continue

            cleaned = re.sub(r"^\d+[\.、:：)]\s*", "", cleaned)
            cleaned = re.sub(r"^[-•*]\s*", "", cleaned)
            if cleaned:
                recommendations.append(cleaned)

        return recommendations or [content.strip()]

    async def _analyze_style(
        self,
        llm: ChatOpenAI,
        content: str,
        genre: str,
        style_guide: str,
    ) -> Dict[str, Any]:
        truncated_content = content[:5000]
        if len(content) > 5000:
            truncated_content += "\n\n[内容过长，以上为前 5000 字符节选]"

        system_prompt = """你是一位专业的文风统一师与文学评论家，擅长分析长篇小说的语言风格一致性与多样性。

请从以下维度对文本进行专业评估：

【一致性维度】
1. 基调一致性（tone_consistency）
2. 叙述声音一致性（voice_consistency）
3. 语言统一性（language_consistency）
4. 类型适配度（genre_appropriateness）
5. 总体一致性（overall_consistency）

【多样性维度】
1. 语言多样性（language_diversity）：词汇丰富度、修辞手法多样性、句式变化
2. 叙述手法多样性（narrative_diversity）：叙述视角、时序变化、信息揭示方式
3. 节奏变化多样性（rhythm_diversity）：长短句交替、场景节奏变化、情感起伏

评分要求：
- 每项分数为 0-100 的整数
- 必须结合具体文本特征进行判断
- 如果提供了文风指南，必须评估文本与文风指南的一致程度
- 给出具体、可执行的文风统一建议和多样性改进建议

请严格按以下格式输出：
【文风分析】
基调一致性:X
叙述声音:X
语言统一:X
类型适配:X
总分:X
【多样性分析】
语言多样性:X
叙述手法:X
节奏变化:X
多样性总分:X
【建议】
1. ...
2. ...
【多样性问题】
1. ...
2. ..."""

        user_prompt = f"""请分析以下{genre}小说内容的文风一致性与多样性。

类型：{genre}
文风指南：{style_guide if style_guide else "未提供，请根据类型小说常见风格标准进行评估"}

待分析内容：
{truncated_content}
"""

        messages = [
            SystemMessage(content=system_prompt),
            HumanMessage(content=user_prompt),
        ]

        response = await llm.ainvoke(messages)

        token_usage = 0
        if hasattr(response, "response_metadata"):
            token_usage = response.response_metadata.get("token_usage", {}).get(
                "total_tokens", 0
            )

        response_content = (
            response.content
            if isinstance(response.content, str)
            else str(response.content)
        )

        style_analysis = {
            "tone_consistency": self._extract_score(response_content, "基调一致性"),
            "voice_consistency": self._extract_score(response_content, "叙述声音"),
            "language_consistency": self._extract_score(response_content, "语言统一"),
            "genre_appropriateness": self._extract_score(response_content, "类型适配"),
            "overall_consistency": self._extract_score(response_content, "总分"),
        }

        diversity_analysis = {
            "language_diversity": self._extract_score(response_content, "语言多样性"),
            "narrative_diversity": self._extract_score(response_content, "叙述手法"),
            "rhythm_diversity": self._extract_score(response_content, "节奏变化"),
            "overall_diversity": self._extract_score(response_content, "多样性总分"),
        }

        recommendations = self._parse_recommendations(response_content)

        diversity_issues = self._parse_diversity_issues(response_content)

        return {
            "style_analysis": style_analysis,
            "diversity_analysis": diversity_analysis,
            "recommendations": recommendations,
            "diversity_issues": diversity_issues,
            "token_usage": token_usage,
        }

    def _parse_diversity_issues(self, content: str) -> list[str]:
        """Parse diversity issues from response content"""
        issues_section = content
        if "【多样性问题】" in content:
            issues_section = content.split("【多样性问题】", 1)[1]
            # Stop at next section marker if present
            for marker in ["【建议】", "【总结】", "【结论】"]:
                if marker in issues_section:
                    issues_section = issues_section.split(marker, 1)[0]
                    break

        issues = []
        for line in issues_section.splitlines():
            cleaned = line.strip()
            if not cleaned or cleaned.startswith("【"):
                continue

            cleaned = re.sub(r"^\d+[\.、:：)]\s*", "", cleaned)
            cleaned = re.sub(r"^[-•*]\s*", "", cleaned)
            if cleaned:
                issues.append(cleaned)

        return issues or ["写作风格较为单一，建议增加语言和叙述手法的变化"]

    async def execute(self, input_data: Dict[str, Any]) -> AgentOutput:
        """
        Analyze and ensure style consistency.

        Args:
            input_data: {
                "content": str,  # Content to analyze
                "genre": str,  # Novel genre
                "style_guide": str  # Optional style guide
            }

        Returns:
            AgentOutput with style consistency analysis
        """
        try:
            content = input_data.get("content")
            genre = input_data.get("genre", "玄幻")
            style_guide = input_data.get("style_guide", "")

            if not content:
                return AgentOutput(
                    success=False, error="Missing required field: content"
                )

            model_config = input_data.get("modelConfig")
            if model_config:
                self.set_model_config(model_config)

            llm = self._create_llm()
            result = await self._analyze_style(llm, content, genre, style_guide)
            style_analysis = result["style_analysis"]
            diversity_analysis = result["diversity_analysis"]
            recommendations = result["recommendations"]
            diversity_issues = result["diversity_issues"]

            return AgentOutput(
                success=True,
                data={
                    "style_analysis": style_analysis,
                    "diversity_analysis": diversity_analysis,
                    "recommendations": recommendations,
                    "diversity_issues": diversity_issues,
                    "style_guide": style_guide or f"{genre}类型小说推荐文风指南",
                    "consistency_score": style_analysis["overall_consistency"],
                    "diversity_score": diversity_analysis["overall_diversity"],
                },
                quality_score=style_analysis["overall_consistency"],
                token_usage=result.get("token_usage", 0),
                metadata={
                    "model": self.model,
                    "genre": genre,
                    "content_length": len(content),
                },
            )

        except Exception as e:
            return AgentOutput(
                success=False, error=f"Failed to analyze style consistency: {str(e)}"
            )

    def validate(self, output: AgentOutput) -> bool:
        """
        Validate the style consistency output.

        Checks:
        - Success status
        - Style analysis present
        - Consistency scores within valid range
        - Diversity analysis present
        - Diversity scores within valid range
        """
        if not output.success:
            return False

        data = output.data
        if not data:
            return False

        if "style_analysis" not in data or "consistency_score" not in data:
            return False

        if "diversity_analysis" not in data or "diversity_score" not in data:
            return False

        consistency_score = data["consistency_score"]
        if not (0 <= consistency_score <= 100):
            return False

        diversity_score = data["diversity_score"]
        if not (0 <= diversity_score <= 100):
            return False

        return True

    def get_fallback_strategy(self) -> str:
        """Return fallback strategy for style consistency check"""
        return "skip"  # Skip style check if it fails
