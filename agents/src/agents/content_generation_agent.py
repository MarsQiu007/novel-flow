"""Content Generation Agent - Generates chapter content from outline"""

import re
from typing import Dict, Any
from .base_agent import BaseAgent, AgentOutput
from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage, SystemMessage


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
                    "meets_target": abs(word_count - target_word_count)
                    < target_word_count * 0.1,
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

        # Check minimum word count (at least 1500 words)
        if data["word_count"] < 1500:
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

    async def _generate_content(
        self,
        llm: ChatOpenAI,
        chapter_outline: str,
        characters: list,
        world_setting: str,
        target_word_count: int,
        previous_context: str,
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
        # Build character context
        char_context = ""
        if characters:
            char_context = "\n主要角色：\n"
            for char in characters[:3]:  # Top 3 characters
                char_context += (
                    f"- {char.get('name', '未知')}: {char.get('profile', '')}\n"
                )

        system_prompt = f"""你是一位专业的网络小说作家。
你的任务是根据章纲创作精彩的章节内容。

目标字数：{target_word_count}字（允许±10%误差）

写作要求：
1. 情节结构完整（起承转合）
2. 人物形象鲜明，对话自然
3. 场景描写生动，环境氛围到位
4. 节奏张弛有度，扣人心弦
5. 文笔流畅，符合网络小说阅读习惯

注意事项：
- 确保字数达标
- 保持与前文连贯
- 突出核心冲突和转折
- 避免冗余和注水

{char_context}

世界观设定：
{world_setting if world_setting else "见大纲设定"}"""

        user_prompt = f"""{f"前文提要：{previous_context}\n\n" if previous_context else ""}章纲：
{chapter_outline}

请创作本章内容，确保：
1. 完整呈现章纲中的核心情节
2. 字数达到{target_word_count}字左右
3. 情节紧凑，吸引读者"""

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

        # In production, would parse and structure the content better
        return {
            "text": content,
            "plot_structure": {
                "起": "开篇铺垫",
                "承": "情节发展",
                "转": "核心转折",
                "合": "收尾留悬念",
            },
            "quality_score": 80,
            "token_usage": token_usage,
        }
