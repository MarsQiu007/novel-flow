"""Polish Agent - Language polishing, expression optimization, and rhythm adjustment"""

import re
from typing import Any, Dict

from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage, SystemMessage

from .base_agent import BaseAgent, AgentOutput


class PolishAgent(BaseAgent):
    """
    Agent responsible for language polishing.

    Responsibilities:
    - Language polishing: optimize expressions, eliminate redundancy
    - Rhythm adjustment: improve paragraph pacing and flow
    - Style enhancement: enhance literary quality

    Output:
    - Polished text
    - Polish analysis report
    - Polish score (0-100)
    """

    def __init__(self, model: str = "qwen-plus"):
        super().__init__(
            name="PolishAgent",
            role="语言润色师",
            goal="对小说文本进行语言润色、表达优化和节奏调整，提升文学品质",
            model=model,
        )

    def _create_llm(self) -> ChatOpenAI:
        return self.create_llm(temperature=0.4)

    def _extract_score(self, content: str, label: str, fallback_label: str = "") -> int:
        for lbl in [label, fallback_label] if fallback_label else [label]:
            pat = re.escape(lbl) + r"\s*[:\uff1a]\s*(\d{1,3})"
            match = re.search(pat, content)
            if match:
                try:
                    return max(0, min(100, int(match.group(1))))
                except ValueError:
                    pass
        return 75

    def _parse_polished_text(self, content: str) -> str:
        """Extract polished text from LLM response."""
        if "【润色后文本】" in content:
            parts = content.split("【润色后文本】", 1)
            if len(parts) > 1:
                # Stop at next section marker if present
                remainder = parts[1]
                for marker in ["【", "【润色分析】", "【修改说明】"]:
                    if marker in remainder:
                        remainder = remainder.split(marker)[0]
                return remainder.strip()
        return content.strip()

    def _parse_modifications(self, content: str) -> list[str]:
        """Extract modification notes from LLM response."""
        modifications = []
        if "【修改说明】" in content:
            section = content.split("【修改说明】", 1)[1]
            for line in section.splitlines():
                cleaned = line.strip()
                if not cleaned or cleaned.startswith("【"):
                    continue
                cleaned = re.sub(r"^\d+[\.、:：)]\s*", "", cleaned)
                cleaned = re.sub(r"^[-•*]\s*", "", cleaned)
                if cleaned:
                    modifications.append(cleaned)
        return modifications

    async def _polish_text(
        self,
        llm: ChatOpenAI,
        content: str,
        genre: str,
        style_notes: str,
    ) -> Dict[str, Any]:
        truncated_content = content[:8000]
        if len(content) > 8000:
            truncated_content += "\n\n[内容过长，以上为前8000字符节选]"

        system_prompt = """你是一位专业的小说语言润色师，擅长提升文本的文学品质。

请从以下三个维度对文本进行润色：
1. 语言润色（language_polish）：优化表达、消除冗余、精炼措辞
2. 节奏调整（rhythm_adjustment）：改善段落节奏、增强行文流畅度
3. 风格优化（style_enhancement）：增强文学性、提升文字美感

请严格按以下格式输出：
【润色后文本】
（完整的润色后文本）

【润色分析】
语言润色:X
节奏调整:X
风格优化:X
总分:X

【修改说明】
1. ...
2. ..."""

        style_context = (
            style_notes if style_notes else f"请根据{genre}类型小说的语言特点进行润色"
        )

        user_prompt = f"""请对以下{genre}小说文本进行专业润色。

类型：{genre}
风格参考：{style_context}

待润色内容：
{truncated_content}

要求：
- 保持原文核心情节和人物设定不变
- 优化表达，消除冗余和啰嗦之处
- 调整段落节奏，使行文更流畅
- 提升文字美感和文学性
- 输出完整的润色后文本"""

        messages = [
            SystemMessage(content=system_prompt),
            HumanMessage(content=user_prompt),
        ]

        response = await llm.ainvoke(messages)

        token_usage = self.extract_token_usage(response)
        response_content = self.extract_text_content(response)

        polished_text = self._parse_polished_text(response_content)
        polish_analysis = {
            "language_polish": self._extract_score(
                response_content, "语言润色", "language_polish"
            ),
            "rhythm_adjustment": self._extract_score(
                response_content, "节奏调整", "rhythm_adjustment"
            ),
            "style_enhancement": self._extract_score(
                response_content, "风格优化", "style_enhancement"
            ),
            "overall_score": self._extract_score(
                response_content, "总分", "overall_score"
            ),
        }
        modifications = self._parse_modifications(response_content)

        return {
            "polished_text": polished_text,
            "polish_analysis": polish_analysis,
            "modifications": modifications,
            "token_usage": token_usage,
        }

    async def execute(self, input_data: Dict[str, Any]) -> AgentOutput:
        """
        Polish the novel text.

        Args:
            input_data: {
                "content": str,        # Text to polish
                "genre": str,          # Novel genre
                "style_notes": str     # Optional style notes/guidelines
            }

        Returns:
            AgentOutput with polished text and analysis
        """
        try:
            content = input_data.get("content")
            genre = input_data.get("genre", "玄幻")
            style_notes = input_data.get("style_notes", "")

            if not content:
                return AgentOutput(
                    success=False, error="Missing required field: content"
                )

            model_config = input_data.get("modelConfig")
            if model_config:
                self.set_model_config(model_config)

            llm = self._create_llm()
            result = await self._polish_text(llm, content, genre, style_notes)

            polish_analysis = result["polish_analysis"]
            overall_score = polish_analysis["overall_score"]

            return AgentOutput(
                success=True,
                data={
                    "polished_text": result["polished_text"],
                    "polish_analysis": polish_analysis,
                    "modifications": result["modifications"],
                    "polish_score": overall_score,
                },
                quality_score=overall_score,
                token_usage=result.get("token_usage", 0),
                metadata={
                    "model": self.model,
                    "genre": genre,
                    "original_length": len(content),
                    "polished_length": len(result["polished_text"]),
                },
            )

        except Exception as e:
            return AgentOutput(success=False, error=f"Failed to polish text: {str(e)}")

    def validate(self, output: AgentOutput) -> bool:
        """
        Validate the polish output.

        Checks:
        - Success status
        - Polished text present
        - Polish score within valid range
        """
        if not output.success:
            return False

        data = output.data
        if not data:
            return False

        if "polished_text" not in data or "polish_score" not in data:
            return False

        polish_score = data["polish_score"]
        if not (0 <= polish_score <= 100):
            return False

        return True

    def get_fallback_strategy(self) -> str:
        """Return fallback strategy for text polishing"""
        return "skip"
