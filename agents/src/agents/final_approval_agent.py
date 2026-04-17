"""Final Approval Agent - Comprehensive evaluation and publishing standard verification"""

import re
from typing import Dict, Any, List
from .base_agent import BaseAgent, AgentOutput
from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage, SystemMessage


class FinalApprovalAgent(BaseAgent):
    """
    Agent responsible for final approval of novel content.

    Responsibilities:
    - Comprehensive evaluation: aggregate quality scores across all dimensions
    - Publishing standard verification: check if content meets commercial publishing standards
    - Final approval decision: return approved/rejected with detailed rationale

    Publishing standards:
    - Quality score >= 85
    - Originality >= 80%
    - Homogenization <= 40%
    """

    # Publishing standard thresholds
    MIN_QUALITY_SCORE = 85
    MIN_ORIGINALITY = 80
    MAX_HOMOGENIZATION = 40

    def __init__(self, model: str = "qwen-plus"):
        super().__init__(
            name="FinalApprovalAgent",
            role="最终审批官",
            goal="综合评估作品质量，验证是否达到商业出版标准，做出最终审批决策",
            model=model,
        )

    async def execute(self, input_data: Dict[str, Any]) -> AgentOutput:
        """
        Execute final approval evaluation.

        Args:
            input_data: {
                "content": str,                    # Content to approve
                "quality_scores": Dict,            # Quality scores from previous evaluations
                "originality_score": float,        # Originality percentage (0-100)
                "homogenization_score": float,     # Homogenization percentage (0-100)
                "genre": str,                      # Novel genre
                "target_audience": str,            # Target audience
                "custom_standards": Dict           # Custom publishing standards (optional)
            }

        Returns:
            AgentOutput with approval decision and detailed evaluation
        """
        try:
            content = input_data.get("content", "")
            quality_scores = input_data.get("quality_scores", {})
            originality_score = input_data.get("originality_score", 0)
            homogenization_score = input_data.get("homogenization_score", 100)
            genre = input_data.get("genre", "通用")
            target_audience = input_data.get("target_audience", "大众读者")
            custom_standards = input_data.get("custom_standards", {})

            if not content:
                return AgentOutput(
                    success=False, error="Missing required field: content"
                )

            # Apply custom standards if provided
            min_quality = custom_standards.get(
                "min_quality_score", self.MIN_QUALITY_SCORE
            )
            min_originality = custom_standards.get(
                "min_originality", self.MIN_ORIGINALITY
            )
            max_homogenization = custom_standards.get(
                "max_homogenization", self.MAX_HOMOGENIZATION
            )

            # Step 1: Comprehensive evaluation
            comprehensive_eval = await self._comprehensive_evaluate(
                content, quality_scores, genre
            )

            # Step 2: Publishing standard verification
            publishing_check = self._verify_publishing_standards(
                comprehensive_eval["overall_score"],
                originality_score,
                homogenization_score,
                min_quality,
                min_originality,
                max_homogenization,
            )

            # Step 3: Final approval decision
            decision = self._make_approval_decision(
                comprehensive_eval, publishing_check
            )

            overall_score = comprehensive_eval["overall_score"]

            return AgentOutput(
                success=True,
                data={
                    "decision": decision["status"],  # "approved" or "rejected"
                    "overall_score": overall_score,
                    "comprehensive_evaluation": comprehensive_eval,
                    "publishing_standards": publishing_check,
                    "approval_rationale": decision["rationale"],
                    "rejection_reasons": decision.get("rejection_reasons", []),
                },
                quality_score=overall_score,
                metadata={
                    "genre": genre,
                    "target_audience": target_audience,
                    "originality_score": originality_score,
                    "homogenization_score": homogenization_score,
                    "iteration": self.iteration_count,
                },
            )

        except Exception as e:
            return AgentOutput(success=False, error=f"Final approval failed: {str(e)}")

    def validate(self, output: AgentOutput) -> bool:
        """
        Validate the final approval output.

        Checks:
        - Success status
        - Decision present (approved/rejected)
        - Overall score present and valid
        - Publishing standards check present
        """
        if not output.success:
            return False

        data = output.data
        if not data:
            return False

        required_fields = ["decision", "overall_score", "publishing_standards"]
        if not all(field in data for field in required_fields):
            return False

        # Decision must be approved or rejected
        if data["decision"] not in ("approved", "rejected"):
            return False

        # Overall score must be between 0 and 100
        if not (0 <= data["overall_score"] <= 100):
            return False

        return True

    def get_fallback_strategy(self) -> str:
        """Return fallback strategy for final approval"""
        return "manual_review"  # Escalate to human review

    def _create_llm(self) -> ChatOpenAI:
        """Create LangChain LLM instance"""
        return self.create_llm(
            temperature=0.2  # Very low temperature for consistent evaluation
        )

    async def _comprehensive_evaluate(
        self, content: str, quality_scores: Dict[str, Any], genre: str
    ) -> Dict[str, Any]:
        """
        Comprehensive evaluation aggregating all dimension scores.

        Returns:
            {
                "overall_score": int (0-100),
                "dimension_scores": Dict,
                "strengths": List[str],
                "weaknesses": List[str],
                "llm_evaluation": Dict
            }
        """
        # Use provided quality scores if available
        dimension_scores = self._normalize_dimension_scores(quality_scores)

        # If we have enough dimension scores, calculate overall from them
        if len(dimension_scores) >= 3:
            calculated_score = sum(dimension_scores.values()) / len(dimension_scores)
        else:
            # Fall back to LLM evaluation
            calculated_score = await self._llm_evaluate(content, genre)

        # LLM evaluation for strengths and weaknesses
        llm_eval = await self._llm_evaluate_detailed(content, genre)

        # Blend calculated score with LLM score if both available
        if len(dimension_scores) >= 3 and llm_eval.get("score"):
            overall_score = int(calculated_score * 0.6 + llm_eval["score"] * 0.4)
        elif llm_eval.get("score"):
            overall_score = llm_eval["score"]
        else:
            overall_score = int(calculated_score)

        # Clamp to 0-100
        overall_score = max(0, min(100, overall_score))

        return {
            "overall_score": overall_score,
            "dimension_scores": dimension_scores,
            "strengths": llm_eval.get("strengths", []),
            "weaknesses": llm_eval.get("weaknesses", []),
            "llm_evaluation": llm_eval,
        }

    def _normalize_dimension_scores(
        self, quality_scores: Dict[str, Any]
    ) -> Dict[str, float]:
        """
        Normalize dimension scores to 0-100 scale.

        Handles various input formats and ensures consistent scoring.
        """
        normalized = {}

        # Common dimension mappings
        dimension_mappings = {
            "completeness": ["completeness", "完整性", "content_completeness"],
            "logic": ["logic", "逻辑性", "logical_consistency", "plot_logic"],
            "language": ["language", "语言质量", "language_quality", "writing_quality"],
            "genre_fit": ["genre_fit", "类型符合度", "genre_appropriateness"],
            "goal_achievement": [
                "goal_achievement",
                "目标达成度",
                "target_achievement",
            ],
            "originality": ["originality", "原创性", "creativity"],
            "character_depth": ["character_depth", "人物深度", "character_development"],
            "plot_progression": ["plot_progression", "情节推进", "pacing"],
        }

        for standard_name, aliases in dimension_mappings.items():
            for alias in aliases:
                if alias in quality_scores:
                    value = quality_scores[alias]
                    # Normalize to 0-100 if needed
                    if isinstance(value, (int, float)):
                        # If score is on 0-20 scale (like QualitySupervisorAgent)
                        if value <= 20:
                            normalized[standard_name] = value * 5
                        else:
                            normalized[standard_name] = max(0, min(100, value))
                    break

        return normalized

    async def _llm_evaluate(self, content: str, genre: str) -> float:
        """
        Evaluate content quality using LLM.

        Returns:
            Score from 0-100
        """
        llm = self._create_llm()

        system_prompt = f"""你是一位资深的小说出版编辑，拥有20年商业出版经验。
你的任务是对小说内容进行综合质量评估，给出0-100的评分。

评估标准：
- 90-100：出版级优秀品质，可直接出版
- 80-89：良好品质，小幅修改后可出版
- 70-79：中等品质，需要较多修改
- 60-69：及格线，需要大量修改
- 0-59：未达标，需要重写

请仅输出一个数字评分（0-100）。"""

        # Truncate content for evaluation (first 3000 chars)
        content_preview = content[:3000] + ("..." if len(content) > 3000 else "")

        user_prompt = f"""作品类型：{genre}

内容预览：
{content_preview}

请给出综合质量评分（仅输出数字）："""

        messages = [
            SystemMessage(content=system_prompt),
            HumanMessage(content=user_prompt),
        ]

        response = await llm.ainvoke(messages)
        content_text = self.extract_text_content(response)

        # Extract number from response
        match = re.search(r"(\d{1,3})", content_text)
        if match:
            return max(0, min(100, int(match.group(1))))

        return 75  # Default fallback

    async def _llm_evaluate_detailed(self, content: str, genre: str) -> Dict[str, Any]:
        """
        Detailed LLM evaluation for strengths and weaknesses.

        Returns:
            {
                "score": int,
                "strengths": List[str],
                "weaknesses": List[str]
            }
        """
        llm = self._create_llm()

        system_prompt = f"""你是一位资深的小说出版编辑。请对以下内容进行详细评估。

输出格式：
【评分】数字（0-100）
【优点】
1. 优点1
2. 优点2
【不足】
1. 不足1
2. 不足2"""

        content_preview = content[:2000] + ("..." if len(content) > 2000 else "")

        user_prompt = f"""作品类型：{genre}

内容：
{content_preview}

请评估："""

        messages = [
            SystemMessage(content=system_prompt),
            HumanMessage(content=user_prompt),
        ]

        response = await llm.ainvoke(messages)
        response_text = self.extract_text_content(response)

        # Parse score
        score_match = re.search(r"【评分】\s*(\d{1,3})", response_text)
        score = int(score_match.group(1)) if score_match else 75
        score = max(0, min(100, score))

        # Parse strengths
        strengths = self._parse_list_section(response_text, "优点")

        # Parse weaknesses
        weaknesses = self._parse_list_section(response_text, "不足")

        return {
            "score": score,
            "strengths": strengths,
            "weaknesses": weaknesses,
        }

    def _parse_list_section(self, text: str, section_name: str) -> List[str]:
        """Parse a numbered list section from LLM response."""
        items = []
        in_section = False

        for line in text.splitlines():
            line_stripped = line.strip()
            if not line_stripped:
                continue

            # Check for section header
            if section_name in line_stripped and (
                "【" in line_stripped or "[" in line_stripped
            ):
                in_section = True
                continue

            # Check for next section header
            if ("【" in line_stripped or "[" in line_stripped) and in_section:
                break

            if in_section:
                # Clean list markers
                cleaned = re.sub(
                    r"^\s*(?:[-*•]|\d+[.、)]|[（(]?\d+[）)])\s*", "", line_stripped
                )
                cleaned = cleaned.strip()
                if cleaned and len(cleaned) > 3:
                    items.append(cleaned)

        return items if items else ["无明显" + section_name]

    def _verify_publishing_standards(
        self,
        quality_score: int,
        originality_score: float,
        homogenization_score: float,
        min_quality: int,
        min_originality: float,
        max_homogenization: float,
    ) -> Dict[str, Any]:
        """
        Verify if content meets commercial publishing standards.

        Standards:
        - Quality score >= 85
        - Originality >= 80%
        - Homogenization <= 40%
        """
        checks = {
            "quality_score": {
                "value": quality_score,
                "threshold": min_quality,
                "passed": quality_score >= min_quality,
                "label": "质量评分",
            },
            "originality": {
                "value": originality_score,
                "threshold": min_originality,
                "passed": originality_score >= min_originality,
                "label": "原创性",
            },
            "homogenization": {
                "value": homogenization_score,
                "threshold": max_homogenization,
                "passed": homogenization_score <= max_homogenization,
                "label": "同质化程度",
            },
        }

        all_passed = all(check["passed"] for check in checks.values())

        return {
            "all_passed": all_passed,
            "checks": checks,
            "passed_count": sum(1 for c in checks.values() if c["passed"]),
            "total_checks": len(checks),
        }

    def _make_approval_decision(
        self,
        comprehensive_eval: Dict[str, Any],
        publishing_check: Dict[str, Any],
    ) -> Dict[str, Any]:
        """
        Make final approval decision based on comprehensive evaluation and publishing standards.

        Returns:
            {
                "status": "approved" or "rejected",
                "rationale": str,
                "rejection_reasons": List[str] (if rejected)
            }
        """
        overall_score = comprehensive_eval["overall_score"]
        all_standards_met = publishing_check["all_passed"]

        rejection_reasons = []

        # Check each publishing standard
        for key, check in publishing_check["checks"].items():
            if not check["passed"]:
                label = check["label"]
                value = check["value"]
                threshold = check["threshold"]
                if key == "homogenization":
                    rejection_reasons.append(
                        f"{label}过高：{value}%（标准：≤{threshold}%）"
                    )
                else:
                    rejection_reasons.append(
                        f"{label}不足：{value}（标准：≥{threshold}）"
                    )

        # Decision logic: approve if all publishing standards are met
        if all_standards_met:
            return {
                "status": "approved",
                "rationale": f"作品综合评分{overall_score}分，达到商业出版标准。"
                f"质量评分、原创性、同质化程度均符合要求。",
                "rejection_reasons": [],
            }
        else:
            reasons_text = (
                "；".join(rejection_reasons)
                if rejection_reasons
                else "未达到综合审批标准"
            )
            return {
                "status": "rejected",
                "rationale": f"作品综合评分{overall_score}分，未达到商业出版标准。"
                f"具体问题：{reasons_text}",
                "rejection_reasons": rejection_reasons,
            }
