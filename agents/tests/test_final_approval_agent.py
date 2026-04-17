"""Tests for FinalApprovalAgent"""

import pytest
from conftest import make_fake_llm
from agents.final_approval_agent import FinalApprovalAgent
from agents.base_agent import AgentOutput


@pytest.mark.asyncio
async def test_final_approval_initialization():
    """Test FinalApprovalAgent initialization"""
    agent = FinalApprovalAgent()

    assert agent.name == "FinalApprovalAgent"
    assert agent.role == "最终审批官"
    assert agent.model == "qwen-plus"


@pytest.mark.asyncio
async def test_final_approval_missing_content():
    """Test FinalApprovalAgent with missing content"""
    agent = FinalApprovalAgent()

    result = await agent.execute({})

    assert result.success is False
    assert result.error is not None
    assert "Missing required field" in result.error


@pytest.mark.asyncio
async def test_final_approval_validation():
    """Test FinalApprovalAgent output validation"""
    agent = FinalApprovalAgent()

    # Valid approved output
    valid_approved = AgentOutput(
        success=True,
        data={
            "decision": "approved",
            "overall_score": 90,
            "comprehensive_evaluation": {"overall_score": 90},
            "publishing_standards": {"all_passed": True, "checks": {}},
            "approval_rationale": "作品达到出版标准",
        },
        quality_score=90,
    )
    assert agent.validate(valid_approved) is True

    # Valid rejected output
    valid_rejected = AgentOutput(
        success=True,
        data={
            "decision": "rejected",
            "overall_score": 70,
            "comprehensive_evaluation": {"overall_score": 70},
            "publishing_standards": {"all_passed": False, "checks": {}},
            "approval_rationale": "作品未达标",
            "rejection_reasons": ["质量评分不足"],
        },
        quality_score=70,
    )
    assert agent.validate(valid_rejected) is True

    # Invalid - missing decision
    invalid_no_decision = AgentOutput(
        success=True,
        data={
            "overall_score": 85,
            "publishing_standards": {"all_passed": True},
        },
    )
    assert agent.validate(invalid_no_decision) is False

    # Invalid - bad decision value
    invalid_decision = AgentOutput(
        success=True,
        data={
            "decision": "pending",
            "overall_score": 85,
            "publishing_standards": {"all_passed": True},
        },
    )
    assert agent.validate(invalid_decision) is False

    # Invalid - score out of range
    invalid_score = AgentOutput(
        success=True,
        data={
            "decision": "approved",
            "overall_score": 150,
            "publishing_standards": {"all_passed": True},
        },
    )
    assert agent.validate(invalid_score) is False


@pytest.mark.asyncio
async def test_final_approval_fallback():
    """Test FinalApprovalAgent fallback strategy"""
    agent = FinalApprovalAgent()

    assert agent.get_fallback_strategy() == "manual_review"


@pytest.mark.asyncio
async def test_final_approval_approved_decision(monkeypatch):
    """Test approval when all standards are met"""
    agent = FinalApprovalAgent()

    # Mock LLM for detailed evaluation
    fake_llm = make_fake_llm(
        """【评分】90
【优点】
1. 情节紧凑，引人入胜
2. 人物刻画立体
【不足】
1. 部分细节可进一步打磨"""
    )
    monkeypatch.setattr(agent, "_create_llm", lambda: fake_llm)

    result = await agent.execute(
        {
            "content": "这是一段高质量的小说内容，情节紧凑，人物刻画生动...",
            "quality_scores": {
                "completeness": 18,
                "logic": 17,
                "language": 18,
                "genre_fit": 17,
                "goal_achievement": 18,
            },
            "originality_score": 85,
            "homogenization_score": 30,
            "genre": "玄幻",
            "target_audience": "青年读者",
        }
    )

    assert result.success is True
    assert result.data is not None
    assert result.data["decision"] == "approved"
    assert result.data["overall_score"] >= 85
    assert result.data["publishing_standards"]["all_passed"] is True


@pytest.mark.asyncio
async def test_final_approval_rejected_low_quality(monkeypatch):
    """Test rejection when quality score is below threshold"""
    agent = FinalApprovalAgent()

    fake_llm = make_fake_llm(
        """【评分】65
【优点】
1. 基本结构完整
【不足】
1. 文笔粗糙
2. 情节平淡"""
    )
    monkeypatch.setattr(agent, "_create_llm", lambda: fake_llm)

    result = await agent.execute(
        {
            "content": "这是一段质量较低的小说内容...",
            "quality_scores": {
                "completeness": 12,
                "logic": 11,
                "language": 10,
                "genre_fit": 12,
                "goal_achievement": 11,
            },
            "originality_score": 85,
            "homogenization_score": 30,
            "genre": "玄幻",
        }
    )

    assert result.success is True
    assert result.data is not None
    assert result.data["decision"] == "rejected"
    assert len(result.data["rejection_reasons"]) > 0


@pytest.mark.asyncio
async def test_final_approval_rejected_low_originality(monkeypatch):
    """Test rejection when originality is below threshold"""
    agent = FinalApprovalAgent()

    fake_llm = make_fake_llm(
        """【评分】88
【优点】
1. 结构完整
2. 文笔流畅
【不足】
1. 创新性不足"""
    )
    monkeypatch.setattr(agent, "_create_llm", lambda: fake_llm)

    result = await agent.execute(
        {
            "content": "这是一段小说内容...",
            "quality_scores": {
                "completeness": 17,
                "logic": 17,
                "language": 17,
                "genre_fit": 17,
                "goal_achievement": 17,
            },
            "originality_score": 70,  # Below 80 threshold
            "homogenization_score": 30,
            "genre": "都市",
        }
    )

    assert result.success is True
    assert result.data is not None
    assert result.data["decision"] == "rejected"
    # Should have originality rejection reason
    assert any("原创性" in reason for reason in result.data["rejection_reasons"])


@pytest.mark.asyncio
async def test_final_approval_rejected_high_homogenization(monkeypatch):
    """Test rejection when homogenization is above threshold"""
    agent = FinalApprovalAgent()

    fake_llm = make_fake_llm(
        """【评分】88
【优点】
1. 结构完整
【不足】
1. 同质化严重"""
    )
    monkeypatch.setattr(agent, "_create_llm", lambda: fake_llm)

    result = await agent.execute(
        {
            "content": "这是一段小说内容...",
            "quality_scores": {
                "completeness": 17,
                "logic": 17,
                "language": 17,
                "genre_fit": 17,
                "goal_achievement": 17,
            },
            "originality_score": 85,
            "homogenization_score": 55,  # Above 40 threshold
            "genre": "仙侠",
        }
    )

    assert result.success is True
    assert result.data is not None
    assert result.data["decision"] == "rejected"
    # Should have homogenization rejection reason
    assert any("同质化" in reason for reason in result.data["rejection_reasons"])


@pytest.mark.asyncio
async def test_final_approval_custom_standards(monkeypatch):
    """Test approval with custom publishing standards"""
    agent = FinalApprovalAgent()

    fake_llm = make_fake_llm(
        """【评分】80
【优点】
1. 内容完整
【不足】
1. 可进一步优化"""
    )
    monkeypatch.setattr(agent, "_create_llm", lambda: fake_llm)

    # Custom standards with lower thresholds
    result = await agent.execute(
        {
            "content": "这是一段小说内容...",
            "quality_scores": {
                "completeness": 15,
                "logic": 15,
                "language": 15,
                "genre_fit": 15,
                "goal_achievement": 15,
            },
            "originality_score": 75,
            "homogenization_score": 35,
            "genre": "科幻",
            "custom_standards": {
                "min_quality_score": 75,
                "min_originality": 70,
                "max_homogenization": 40,
            },
        }
    )

    assert result.success is True
    assert result.data is not None
    assert result.data["decision"] == "approved"


@pytest.mark.asyncio
async def test_final_approval_dimension_score_normalization():
    """Test that dimension scores are normalized correctly"""
    agent = FinalApprovalAgent()

    # Test 0-20 scale normalization
    scores_20_scale = {
        "completeness": 18,  # Should become 90
        "logic": 15,  # Should become 75
    }
    normalized = agent._normalize_dimension_scores(scores_20_scale)
    assert normalized["completeness"] == 90
    assert normalized["logic"] == 75

    # Test 0-100 scale (should remain unchanged)
    scores_100_scale = {
        "content_completeness": 85,
        "logical_consistency": 72,
    }
    normalized = agent._normalize_dimension_scores(scores_100_scale)
    assert normalized["completeness"] == 85
    assert normalized["logic"] == 72


@pytest.mark.asyncio
async def test_final_approval_publishing_standards_verification():
    """Test publishing standards verification logic"""
    agent = FinalApprovalAgent()

    # All passed
    result = agent._verify_publishing_standards(
        quality_score=90,
        originality_score=85,
        homogenization_score=30,
        min_quality=85,
        min_originality=80,
        max_homogenization=40,
    )
    assert result["all_passed"] is True
    assert result["passed_count"] == 3

    # Quality failed
    result = agent._verify_publishing_standards(
        quality_score=70,
        originality_score=85,
        homogenization_score=30,
        min_quality=85,
        min_originality=80,
        max_homogenization=40,
    )
    assert result["all_passed"] is False
    assert result["checks"]["quality_score"]["passed"] is False

    # Homogenization failed
    result = agent._verify_publishing_standards(
        quality_score=90,
        originality_score=85,
        homogenization_score=50,
        min_quality=85,
        min_originality=80,
        max_homogenization=40,
    )
    assert result["all_passed"] is False
    assert result["checks"]["homogenization"]["passed"] is False


@pytest.mark.asyncio
async def test_final_approval_metadata():
    """Test that metadata is correctly populated"""
    agent = FinalApprovalAgent()

    fake_llm = make_fake_llm(
        """【评分】88
【优点】
1. 内容优秀
【不足】
1. 无明显不足"""
    )
    agent._create_llm = lambda: fake_llm

    result = await agent.execute(
        {
            "content": "测试内容...",
            "quality_scores": {"completeness": 17, "logic": 17, "language": 17},
            "originality_score": 85,
            "homogenization_score": 30,
            "genre": "奇幻",
            "target_audience": "全年龄段",
        }
    )

    assert result.metadata is not None
    assert result.metadata["genre"] == "奇幻"
    assert result.metadata["target_audience"] == "全年龄段"
    assert result.metadata["originality_score"] == 85
    assert result.metadata["homogenization_score"] == 30
