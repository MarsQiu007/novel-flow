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


@pytest.mark.asyncio
async def test_quality_score_parsing_with_high_score(monkeypatch):
    """Test quality score parsing with high score (not hardcoded 75)"""
    agent = QualitySupervisorAgent()
    fake_llm = make_fake_llm(
        """【质量评分】92
【详细评估】
完整性：18
逻辑性：19
语言质量：18
类型符合度：18
目标达成度：19
【改进建议】
1. 进一步优化情节转折
2. 增强人物心理描写"""
    )
    monkeypatch.setattr(agent, "_create_llm", lambda: fake_llm)

    sample_output = AgentOutput(
        success=True,
        data={"outline": "主角成长故事..."},
        quality_score=85,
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
    # Verify score is NOT hardcoded 75
    assert result.data["quality_score"] != 75
    assert result.data["quality_score"] == 92
    assert result.data["meets_standard"] is True


@pytest.mark.asyncio
async def test_quality_score_parsing_with_low_score(monkeypatch):
    """Test quality score parsing with low score"""
    agent = QualitySupervisorAgent()
    fake_llm = make_fake_llm(
        """质量评分：58
完整性：10
逻辑性：12
语言质量：12
类型符合度：12
目标达成度：12
改进建议：
- 需要补充更多细节
- 逻辑需要更加连贯"""
    )
    monkeypatch.setattr(agent, "_create_llm", lambda: fake_llm)

    sample_output = AgentOutput(
        success=True,
        data={"content": "测试内容..."},
        quality_score=60,
    )

    result = await agent.execute(
        {
            "agent_name": "ContentGenerationAgent",
            "agent_output": sample_output,
            "min_quality_score": 75,
        }
    )

    assert result.success is True
    assert result.data is not None
    # Verify score is parsed correctly and NOT 75
    assert result.data["quality_score"] != 75
    assert result.data["quality_score"] == 58
    assert result.data["meets_standard"] is False
    assert result.data["should_retry"] is True


@pytest.mark.asyncio
async def test_quality_score_parsing_with_english_labels(monkeypatch):
    """Test quality score parsing with English labels"""
    agent = QualitySupervisorAgent()
    fake_llm = make_fake_llm(
        """Quality Score: 88
Completeness: 17
Logic: 18
Language: 17
Genre Fit: 18
Goal Achievement: 18
Suggestions:
1. Improve character development
2. Enhance plot coherence"""
    )
    monkeypatch.setattr(agent, "_create_llm", lambda: fake_llm)

    sample_output = AgentOutput(
        success=True,
        data={"story": "test content..."},
        quality_score=80,
    )

    result = await agent.execute(
        {
            "agent_name": "ContentGenerationAgent",
            "agent_output": sample_output,
            "min_quality_score": 75,
        }
    )

    assert result.success is True
    assert result.data is not None
    assert result.data["quality_score"] == 88
    assert result.data["quality_score"] != 75


@pytest.mark.asyncio
async def test_quality_score_fallback_to_calculated(monkeypatch):
    """Test that quality score is calculated from dimensions when total not provided"""
    agent = QualitySupervisorAgent()
    # Response without explicit total score - should sum dimensions
    fake_llm = make_fake_llm(
        """【详细评估】
完整性：16
逻辑性：14
语言质量：15
类型符合度：17
目标达成度：16
【改进建议】继续优化"""
    )
    monkeypatch.setattr(agent, "_create_llm", lambda: fake_llm)

    sample_output = AgentOutput(
        success=True,
        data={"outline": "test..."},
        quality_score=70,
    )

    result = await agent.execute(
        {
            "agent_name": "OutlineAgent",
            "agent_output": sample_output,
            "min_quality_score": 75,
        }
    )

    assert result.success is True
    # 16+14+15+17+16 = 78
    assert result.data["quality_score"] == 78
    assert result.data["quality_score"] != 75
    assert result.data["meets_standard"] is True


@pytest.mark.asyncio
async def test_quality_score_parsing_mixed_format(monkeypatch):
    """Test quality score parsing with mixed format"""
    agent = QualitySupervisorAgent()
    fake_llm = make_fake_llm(
        """综合评分：83
完整性:17
逻辑性 16
语言质量：15
类型符合度：18
目标达成度：17
建议：加强情感描写"""
    )
    monkeypatch.setattr(agent, "_create_llm", lambda: fake_llm)

    sample_output = AgentOutput(
        success=True,
        data={"content": "mixed format test"},
        quality_score=75,
    )

    result = await agent.execute(
        {
            "agent_name": "ReaderAgent",
            "agent_output": sample_output,
            "min_quality_score": 75,
        }
    )

    assert result.success is True
    assert result.data["quality_score"] == 83
    assert result.data["quality_score"] != 75
