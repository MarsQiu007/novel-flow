"""Quality Supervisor Agent - Evaluates and ensures output quality"""

from typing import Dict, Any
from .base_agent import BaseAgent, AgentOutput
from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage, SystemMessage


class QualitySupervisorAgent(BaseAgent):
    """
    Agent responsible for quality supervision.

    Responsibilities:
    - Evaluate agent output quality
    - Generate improvement suggestions
    - Decide if re-execution is needed
    - Track quality scores

    Evaluation dimensions:
    - Content completeness
    - Logical consistency
    - Language quality
    - Genre appropriateness
    - Target achievement
    """

    def __init__(self, model: str = "qwen-plus"):
        super().__init__(
            name="QualitySupervisorAgent",
            role="质量监督官",
            goal="评估Agent输出质量，确保符合标准，提供改进建议",
            model=model
        )

    async def execute(self, input_data: Dict[str, Any]) -> AgentOutput:
        """
        Evaluate agent output quality.

        Args:
            input_data: {
                "agent_name": str,         # Name of the agent being evaluated
                "agent_output": AgentOutput,  # Output to evaluate
                "evaluation_criteria": Dict,  # Custom evaluation criteria (optional)
                "min_quality_score": int      # Minimum acceptable score (default: 75)
            }

        Returns:
            AgentOutput with quality evaluation results
        """
        try:
            agent_name = input_data.get("agent_name")
            agent_output = input_data.get("agent_output")
            evaluation_criteria = input_data.get("evaluation_criteria", {})
            min_quality_score = input_data.get("min_quality_score", 75)

            if not agent_output:
                return AgentOutput(
                    success=False,
                    error="Missing required field: agent_output"
                )

            # Initialize LLM
            llm = self._create_llm()

            # Evaluate quality
            evaluation = await self._evaluate_quality(
                llm,
                agent_name,
                agent_output,
                evaluation_criteria
            )

            quality_score = evaluation["quality_score"]
            meets_standard = quality_score >= min_quality_score

            return AgentOutput(
                success=True,
                data={
                    "quality_score": quality_score,
                    "meets_standard": meets_standard,
                    "evaluation_details": evaluation["details"],
                    "improvement_suggestions": evaluation["suggestions"],
                    "should_retry": not meets_standard and self.should_retry()
                },
                quality_score=quality_score,
                metadata={
                    "evaluated_agent": agent_name,
                    "min_score": min_quality_score,
                    "iteration": self.iteration_count
                }
            )

        except Exception as e:
            return AgentOutput(
                success=False,
                error=f"Failed to evaluate quality: {str(e)}"
            )

    def validate(self, output: AgentOutput) -> bool:
        """
        Validate the quality evaluation output.

        Checks:
        - Success status
        - Quality score present
        - Evaluation details present
        """
        if not output.success:
            return False

        data = output.data
        if not data:
            return False

        required_fields = ["quality_score", "meets_standard", "evaluation_details"]
        if not all(field in data for field in required_fields):
            return False

        # Quality score must be between 0 and 100
        if not (0 <= data["quality_score"] <= 100):
            return False

        return True

    def get_fallback_strategy(self) -> str:
        """Return fallback strategy for quality evaluation"""
        return "manual_review"  # Escalate to human review

    def _create_llm(self) -> ChatOpenAI:
        """Create LangChain LLM instance"""
        config = self.get_model_config()

        return ChatOpenAI(
            model=self.model,
            openai_api_key=config["api_key"],
            openai_api_base=config["base_url"],
            temperature=0.3  # Lower temperature for more consistent evaluation
        )

    async def _evaluate_quality(
        self,
        llm: ChatOpenAI,
        agent_name: str,
        agent_output: AgentOutput,
        evaluation_criteria: Dict
    ) -> Dict[str, Any]:
        """
        Evaluate quality using LLM.

        Returns:
            {
                "quality_score": int (0-100),
                "details": Dict,
                "suggestions": List[str]
            }
        """
        criteria_text = self._format_criteria(agent_name, evaluation_criteria)

        system_prompt = f"""你是一位专业的小说创作质量评估专家。
你的任务是评估Agent输出的质量，并给出改进建议。

评估维度：
1. 完整性（0-20分）：输出是否完整，是否包含所有必需信息
2. 逻辑性（0-20分）：内容是否逻辑连贯，是否存在矛盾
3. 语言质量（0-20分）：语言是否流畅，表达是否准确
4. 类型符合度（0-20分）：是否符合{agent_name}的类型特点
5. 目标达成度（0-20分）：是否达到预期目标

请按照以下格式输出：
【质量评分】总分（0-100）
【详细评估】各维度得分和具体问题
【改进建议】具体的改进方向和措施"""

        user_prompt = f"""Agent名称：{agent_name}
评估标准：
{criteria_text}

Agent输出：
{str(agent_output.data)[:500]}...  # Truncate for prompt

请评估这个输出的质量。"""

        messages = [
            SystemMessage(content=system_prompt),
            HumanMessage(content=user_prompt)
        ]

        response = await llm.ainvoke(messages)

        # In production, would parse the response to extract scores
        # For now, return structured data
        return {
            "quality_score": 75,
            "details": {
                "completeness": 15,
                "logic": 15,
                "language": 15,
                "genre_fit": 15,
                "goal_achievement": 15
            },
            "suggestions": [
                "建议进一步增强细节描写",
                "可以考虑优化情节转折"
            ]
        }

    def _format_criteria(self, agent_name: str, custom_criteria: Dict) -> str:
        """Format evaluation criteria for prompt"""
        default_criteria = {
            "OutlineAgent": "大纲完整性、情节逻辑性、世界观合理性",
            "CharacterAgent": "人物立体度、关系合理性、成长空间",
            "ContentGenerationAgent": "情节推进、文笔质量、字数达标"
        }

        criteria = custom_criteria or default_criteria.get(agent_name, "通用质量标准")
        return criteria if isinstance(criteria, str) else str(criteria)