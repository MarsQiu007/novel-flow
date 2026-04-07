"""Plot Optimization Agent - Optimizes plot coherence and pacing"""

import re
from typing import Any, Dict

from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage, SystemMessage

from .base_agent import BaseAgent, AgentOutput


class PlotOptimizationAgent(BaseAgent):
    """
    Agent responsible for plot optimization.

    Responsibilities:
    - Analyze plot coherence
    - Improve pacing and rhythm
    - Ensure logical flow
    - Enhance dramatic tension

    Output:
    - Optimization suggestions
    - Improved plot structure
    - Quality metrics
    """

    def __init__(self, model: str = "qwen-long"):
        super().__init__(
            name="PlotOptimizationAgent",
            role="情节优化师",
            goal="优化情节连贯性、节奏感和戏剧张力",
            model=model,
        )

    def _create_llm(self) -> ChatOpenAI:
        config = self.get_model_config()
        if not config.get("api_key"):
            raise ValueError(
                "API key not configured. Please configure the model in Settings UI before starting workflow."
            )
        if not config.get("base_url"):
            raise ValueError(
                "API endpoint not configured. Please configure the model in Settings UI before starting workflow."
            )
        if not config.get("model"):
            raise ValueError(
                "Model name not configured. Please configure the model in Settings UI before starting workflow."
            )
        return ChatOpenAI(
            model=self.model,
            temperature=0.7,
            openai_api_key=config["api_key"],
            openai_api_base=config["base_url"],
        )

    async def _optimize_plot(
        self, llm: ChatOpenAI, outline: str, genre: str, optimization_focus: str
    ) -> Dict[str, Any]:
        system_prompt = f"""你是一位专业的情节优化师，擅长诊断并优化{genre}小说的大纲结构。

你的任务：
1. 分析大纲中的情节连贯性、节奏安排、戏剧张力问题
2. 根据优化重点（coherence、pacing、tension、all）给出针对性诊断
3. 提供具体、可执行的修改建议，避免空泛套话
4. 给出连贯性、节奏、张力、总分四项评分，范围必须为0-100
5. 输出一版优化后的大纲

输出格式必须严格遵循：
【优化大纲】
...

【建议】
1. ...
2. ...

【评分】
连贯性:X 节奏:X 张力:X 总分:X

请使用中文输出，分析要专业、明确、可直接用于改稿。"""

        focus_map = {
            "coherence": "重点检查情节因果链、人物行为动机、转折铺垫是否合理。",
            "pacing": "重点检查开篇吸引力、中段推进效率、高潮前蓄势与释放节奏。",
            "tension": "重点检查冲突强度、悬念设置、高潮爆发力与情绪拉扯。",
            "all": "请综合检查情节连贯性、节奏感与戏剧张力，并给出统筹优化方案。",
        }

        user_prompt = f"""小说类型：{genre}
优化重点：{optimization_focus}
优化要求：{focus_map.get(optimization_focus, focus_map["all"])}

待优化大纲：
{outline}

请严格按照指定格式输出优化结果。"""

        messages = [
            SystemMessage(content=system_prompt),
            HumanMessage(content=user_prompt),
        ]

        response = await llm.ainvoke(messages)
        token_usage = response.response_metadata.get("token_usage", {}).get(
            "total_tokens", 0
        )
        content = (
            response.content
            if isinstance(response.content, str)
            else str(response.content)
        )

        optimized_match = re.search(
            r"【优化大纲】\s*(.*?)(?=【建议】|【评分】|$)", content, re.S
        )
        suggestions_match = re.search(r"【建议】\s*(.*?)(?=【评分】|$)", content, re.S)
        scores_match = re.search(r"【评分】\s*(.*)$", content, re.S)

        optimized_outline = (
            optimized_match.group(1).strip() if optimized_match else content.strip()
        )

        suggestions: list[str] = []
        if suggestions_match:
            suggestion_block = suggestions_match.group(1).strip()
            for line in suggestion_block.splitlines():
                cleaned = re.sub(r"^\s*(?:\d+[\.、)]|[-•])\s*", "", line).strip()
                if cleaned:
                    suggestions.append(cleaned)
        if not suggestions:
            fallback_suggestion = content.strip()
            if fallback_suggestion:
                suggestions = [fallback_suggestion]

        default_scores = {
            "coherence_score": 75,
            "pacing_score": 75,
            "tension_score": 75,
            "overall_score": 75,
        }

        improvements = default_scores.copy()
        score_text = scores_match.group(1) if scores_match else content
        score_patterns = {
            "coherence_score": r"连贯性\s*[:：]\s*(\d{1,3})",
            "pacing_score": r"节奏\s*[:：]\s*(\d{1,3})",
            "tension_score": r"张力\s*[:：]\s*(\d{1,3})",
            "overall_score": r"总分\s*[:：]\s*(\d{1,3})",
        }

        for key, pattern in score_patterns.items():
            match = re.search(pattern, score_text)
            if match:
                try:
                    score = int(match.group(1))
                    improvements[key] = max(0, min(100, score))
                except ValueError:
                    improvements[key] = default_scores[key]

        return {
            "optimized_outline": optimized_outline,
            "suggestions": suggestions,
            "improvements": improvements,
            "token_usage": token_usage,
        }

    async def execute(self, input_data: Dict[str, Any]) -> AgentOutput:
        """
        Optimize plot structure and pacing.

        Args:
            input_data: {
                "outline": str,  # Novel outline or chapter outline
                "genre": str,  # Novel genre
                "optimization_focus": str  # "coherence", "pacing", "tension"
            }

        Returns:
            AgentOutput with optimization suggestions
        """
        try:
            outline = input_data.get("outline")
            genre = input_data.get("genre", "玄幻")
            optimization_focus = input_data.get("optimization_focus", "all")

            if not outline:
                return AgentOutput(
                    success=False, error="Missing required field: outline"
                )

            model_config = input_data.get("modelConfig")
            if model_config:
                self.set_model_config(model_config)

            llm = self._create_llm()
            result = await self._optimize_plot(llm, outline, genre, optimization_focus)

            return AgentOutput(
                success=True,
                data={
                    "optimized_outline": result["optimized_outline"],
                    "suggestions": result["suggestions"],
                    "improvements": result["improvements"],
                    "focus": optimization_focus,
                },
                quality_score=result["improvements"].get("overall_score", 75),
                token_usage=result.get("token_usage", 0),
                metadata={
                    "model": self.model,
                    "genre": genre,
                    "optimization_focus": optimization_focus,
                },
            )

        except Exception as e:
            return AgentOutput(
                success=False, error=f"Failed to optimize plot: {str(e)}"
            )

    def validate(self, output: AgentOutput) -> bool:
        """
        Validate the plot optimization output.

        Checks:
        - Success status
        - Optimization data present
        - Quality scores within valid range
        """
        if not output.success:
            return False

        data = output.data
        if not data:
            return False

        if "suggestions" not in data or "improvements" not in data:
            return False

        improvements = data["improvements"]
        for score in improvements.values():
            if not (0 <= score <= 100):
                return False

        return True

    def get_fallback_strategy(self) -> str:
        """Return fallback strategy for plot optimization"""
        return "skip"  # Skip optimization step if it fails
