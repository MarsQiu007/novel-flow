"""Tests for StyleConsistencyAgent"""

import pytest
from conftest import make_fake_llm
from agents.style_consistency_agent import StyleConsistencyAgent


def test_style_consistency_agent_initialization():
    """Test StyleConsistencyAgent initialization"""
    agent = StyleConsistencyAgent()

    assert agent.name == "StyleConsistencyAgent"
    assert agent.role == "文风统一师"
    assert agent.goal == "确保全文写作风格一致，保持基调统一"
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
【建议】
1. 统一战斗场景的语句节奏，保持凌厉感。
2. 强化关键抒情段落与整体肃杀基调的呼应。"""
    )
    monkeypatch.setattr(agent, "_create_llm", lambda: fake_llm)

    input_data = {"content": "小说内容", "genre": "玄幻", "style_guide": "文风指南"}

    output = await agent.execute(input_data)

    assert output.success is True
    assert output.data is not None
    assert "style_analysis" in output.data
    assert "recommendations" in output.data
    assert "consistency_score" in output.data
    assert output.quality_score == 83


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

    test_output = AgentOutput(
        success=True,
        data={"style_analysis": {"tone_consistency": 82}, "consistency_score": 83},
    )

    assert agent.validate(test_output) is True

    # Invalid output
    invalid_output = AgentOutput(success=True, data=None)
    assert agent.validate(invalid_output) is False


def test_style_consistency_agent_fallback_strategy():
    """Test StyleConsistencyAgent fallback strategy"""
    agent = StyleConsistencyAgent()

    strategy = agent.get_fallback_strategy()

    assert strategy == "skip"
