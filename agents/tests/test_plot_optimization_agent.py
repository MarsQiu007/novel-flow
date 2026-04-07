"""Tests for PlotOptimizationAgent"""

import pytest
from conftest import make_fake_llm
from agents.plot_optimization_agent import PlotOptimizationAgent


def test_plot_optimization_agent_initialization():
    """Test PlotOptimizationAgent initialization"""
    agent = PlotOptimizationAgent()

    assert agent.name == "PlotOptimizationAgent"
    assert agent.role == "情节优化师"
    assert agent.goal == "优化情节连贯性、节奏感和戏剧张力"
    assert agent.model == "qwen-long"


@pytest.mark.asyncio
async def test_plot_optimization_agent_execute(monkeypatch):
    """Test PlotOptimizationAgent execute method"""
    agent = PlotOptimizationAgent()
    fake_llm = make_fake_llm(
        """【优化大纲】
主角在前期更早发现宗门阴谋，中段通过连续冲突推动成长，结尾以更强的悬念引出下一阶段剧情。

【建议】
1. 强化主角每次重大决定前的动机铺垫。
2. 压缩中段重复试炼情节，提升推进效率。
3. 在高潮前增加反派视角，提升对决张力。

【评分】
连贯性:78 节奏:76 张力:77 总分:77"""
    )
    monkeypatch.setattr(agent, "_create_llm", lambda: fake_llm)

    input_data = {
        "outline": "小说大纲内容",
        "genre": "玄幻",
        "optimization_focus": "all",
    }

    output = await agent.execute(input_data)

    assert output.success is True
    assert output.data is not None
    assert "suggestions" in output.data
    assert "improvements" in output.data
    assert output.quality_score == 77


@pytest.mark.asyncio
async def test_plot_optimization_agent_execute_missing_outline():
    """Test PlotOptimizationAgent execute with missing outline"""
    agent = PlotOptimizationAgent()

    input_data = {"genre": "玄幻"}

    output = await agent.execute(input_data)

    assert output.success is False
    assert output.error is not None


def test_plot_optimization_agent_validate():
    """Test PlotOptimizationAgent validate method"""
    agent = PlotOptimizationAgent()

    from agents.base_agent import AgentOutput

    test_output = AgentOutput(
        success=True,
        data={"suggestions": ["优化建议"], "improvements": {"coherence_score": 80}},
    )

    assert agent.validate(test_output) is True

    # Invalid output
    invalid_output = AgentOutput(success=True, data=None)
    assert agent.validate(invalid_output) is False


def test_plot_optimization_agent_fallback_strategy():
    """Test PlotOptimizationAgent fallback strategy"""
    agent = PlotOptimizationAgent()

    strategy = agent.get_fallback_strategy()

    assert strategy == "skip"
