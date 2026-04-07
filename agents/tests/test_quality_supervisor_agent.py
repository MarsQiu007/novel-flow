"""Tests for QualitySupervisorAgent"""

import pytest
from conftest import make_fake_llm
from agents.quality_supervisor_agent import QualitySupervisorAgent
from agents.base_agent import AgentOutput


@pytest.mark.asyncio
async def test_quality_supervisor_initialization():
    """Test QualitySupervisorAgent initialization"""
    agent = QualitySupervisorAgent()

    assert agent.name == "QualitySupervisorAgent"
    assert agent.role == "质量监督官"
    assert agent.model == "qwen-plus"


@pytest.mark.asyncio
async def test_quality_supervisor_missing_output():
    """Test QualitySupervisorAgent with missing output"""
    agent = QualitySupervisorAgent()

    result = await agent.execute({})

    assert result.success is False
    assert result.error is not None
    assert "Missing required field" in result.error


@pytest.mark.asyncio
async def test_quality_supervisor_validation():
    """Test QualitySupervisorAgent output validation"""
    agent = QualitySupervisorAgent()

    # Valid evaluation
    valid_output = AgentOutput(
        success=True,
        data={
            "quality_score": 85,
            "meets_standard": True,
            "evaluation_details": {"completeness": 17},
            "improvement_suggestions": ["优化细节"],
            "should_retry": False,
        },
        quality_score=85,
    )
    assert agent.validate(valid_output) is True

    # Invalid - score out of range
    invalid_output = AgentOutput(
        success=True,
        data={
            "quality_score": 150,  # Invalid
            "meets_standard": True,
            "evaluation_details": {},
        },
    )
    assert agent.validate(invalid_output) is False


@pytest.mark.asyncio
async def test_quality_supervisor_fallback():
    """Test QualitySupervisorAgent fallback strategy"""
    agent = QualitySupervisorAgent()

    assert agent.get_fallback_strategy() == "manual_review"


@pytest.mark.asyncio
async def test_quality_supervisor_evaluation(monkeypatch):
    """Test QualitySupervisorAgent evaluation"""
    agent = QualitySupervisorAgent()
    fake_llm = make_fake_llm(
        """【质量评分】75
【详细评估】完整性15，逻辑性15，语言质量15，类型符合度15，目标达成度15
【改进建议】补充细节并优化情节衔接"""
    )
    monkeypatch.setattr(agent, "_create_llm", lambda: fake_llm)

    # Create a sample agent output to evaluate
    sample_output = AgentOutput(
        success=True,
        data={"outline": "主角成长故事...", "world_setting": "修仙世界"},
        quality_score=80,
    )

    result = await agent.execute(
        {
            "agent_name": "OutlineAgent",
            "agent_output": sample_output,
            "min_quality_score": 75,
        }
    )

    assert result.success is True
    assert result.data is not None
    assert "quality_score" in result.data
    assert "meets_standard" in result.data
