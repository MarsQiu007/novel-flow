"""Tests for StyleConsistencyAgent"""

import pytest
from conftest import make_fake_llm
from agents.style_consistency_agent import StyleConsistencyAgent


def test_style_consistency_agent_initialization():
    """Test StyleConsistencyAgent initialization"""
    agent = StyleConsistencyAgent()

    assert agent.name == "StyleConsistencyAgent"
    assert agent.role == "文风统一师"
    assert "确保全文写作风格一致" in agent.goal
    assert "多样性" in agent.goal
    assert agent.model == "qwen-long"


@pytest.mark.asyncio
async def test_style_consistency_agent_execute(monkeypatch):
    """Test StyleConsistencyAgent execute method"""
    agent = StyleConsistencyAgent()
    fake_llm = make_fake_llm(
        """【文风分析】
基调一致性:84
叙述声音:82
语言统一:83
类型适配:86
总分:83
【多样性分析】
语言多样性:78
叙述手法:75
节奏变化:80
多样性总分:77
【建议】
1. 统一战斗场景的语句节奏，保持凌厉感。
2. 强化关键抒情段落与整体肃杀基调的呼应。
【多样性问题】
1. 句式变化不足，陈述句占比过高
2. 叙述视角单一，缺乏多视角切换"""
    )
    monkeypatch.setattr(agent, "_create_llm", lambda: fake_llm)

    input_data = {"content": "小说内容", "genre": "玄幻", "style_guide": "文风指南"}

    output = await agent.execute(input_data)

    assert output.success is True
    assert output.data is not None
    assert "style_analysis" in output.data
    assert "diversity_analysis" in output.data
    assert "recommendations" in output.data
    assert "diversity_issues" in output.data
    assert "consistency_score" in output.data
    assert "diversity_score" in output.data
    assert output.quality_score == 83
    assert output.data["diversity_score"] == 77

    # Verify diversity analysis details
    diversity = output.data["diversity_analysis"]
    assert diversity["language_diversity"] == 78
    assert diversity["narrative_diversity"] == 75
    assert diversity["rhythm_diversity"] == 80
    assert diversity["overall_diversity"] == 77

    # Verify diversity issues
    assert len(output.data["diversity_issues"]) > 0


@pytest.mark.asyncio
async def test_style_consistency_agent_execute_missing_content():
    """Test StyleConsistencyAgent execute with missing content"""
    agent = StyleConsistencyAgent()

    input_data = {"genre": "玄幻"}

    output = await agent.execute(input_data)

    assert output.success is False
    assert output.error is not None


def test_style_consistency_agent_validate():
    """Test StyleConsistencyAgent validate method"""
    agent = StyleConsistencyAgent()

    from agents.base_agent import AgentOutput

    # Valid output with both consistency and diversity
    test_output = AgentOutput(
        success=True,
        data={
            "style_analysis": {"tone_consistency": 82},
            "diversity_analysis": {"language_diversity": 75},
            "consistency_score": 83,
            "diversity_score": 77,
        },
    )

    assert agent.validate(test_output) is True

    # Invalid output - missing diversity
    invalid_output_no_diversity = AgentOutput(
        success=True,
        data={"style_analysis": {"tone_consistency": 82}, "consistency_score": 83},
    )
    assert agent.validate(invalid_output_no_diversity) is False

    # Invalid output - data is None
    invalid_output_none = AgentOutput(success=True, data=None)
    assert agent.validate(invalid_output_none) is False

    # Invalid output - consistency score out of range
    invalid_score = AgentOutput(
        success=True,
        data={
            "style_analysis": {"tone_consistency": 82},
            "diversity_analysis": {"language_diversity": 75},
            "consistency_score": 150,
            "diversity_score": 77,
        },
    )
    assert agent.validate(invalid_score) is False

    # Invalid output - diversity score out of range
    invalid_diversity_score = AgentOutput(
        success=True,
        data={
            "style_analysis": {"tone_consistency": 82},
            "diversity_analysis": {"language_diversity": 75},
            "consistency_score": 83,
            "diversity_score": -10,
        },
    )
    assert agent.validate(invalid_diversity_score) is False


def test_style_consistency_agent_fallback_strategy():
    """Test StyleConsistencyAgent fallback strategy"""
    agent = StyleConsistencyAgent()

    strategy = agent.get_fallback_strategy()

    assert strategy == "skip"


def test_style_consistency_agent_parse_diversity_issues():
    """Test StyleConsistencyAgent _parse_diversity_issues method"""
    agent = StyleConsistencyAgent()

    # Test with full response containing diversity issues section
    content_with_issues = (
        "[Style Analysis]\n"
        "tone:84\n"
        "[Diversity Issues Section]\n"
        "1. Sentence variation insufficient\n"
        "2. Single narrative perspective\n"
    )

    issues = agent._parse_diversity_issues(content_with_issues)
    # Should extract the issues after parsing
    assert len(issues) >= 1

    # Test with missing diversity issues section - should return default issue
    content_without_issues = (
        "[Style Analysis]\ntone:84\n[Recommendations]\n1. Recommendation one\n"
    )

    issues = agent._parse_diversity_issues(content_without_issues)
    assert len(issues) > 0
    # Default fallback message when no issues section found
    assert len(issues[0]) > 0
