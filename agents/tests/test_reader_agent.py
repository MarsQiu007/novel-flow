"""Tests for ReaderAgent"""

import pytest
from conftest import make_fake_llm
from agents.reader_agent import ReaderAgent


def test_reader_agent_initialization():
    """Test ReaderAgent initialization"""
    agent = ReaderAgent()

    assert agent.name == "ReaderAgent"
    assert agent.role == "读者视角评估师"
    assert agent.goal == "从读者角度评估小说的可读性、吸引力和情感共鸣"
    assert agent.model == "qwen-long"


@pytest.mark.asyncio
async def test_reader_agent_execute(monkeypatch):
    """Test ReaderAgent execute method"""
    agent = ReaderAgent()
    fake_llm = make_fake_llm(
        """【评分】
吸引力:82
可读性:79
情感共鸣:81
节奏感:78
类型满足度:80
整体评分:80

【优点】
1. 开篇冲突明确，能迅速抓住成年读者注意力。
2. 角色目标清晰，阅读推进感较强。

【不足】
1. 个别说明性段落略长，影响阅读流畅度。
2. 情绪高潮前的蓄势还可以更集中。

【建议】
1. 压缩设定说明，将信息拆入动作与对话。
2. 在高潮前增加更具体的情绪触发细节。"""
    )
    monkeypatch.setattr(agent, "_create_llm", lambda: fake_llm)

    input_data = {
        "content": "小说内容",
        "genre": "玄幻",
        "target_audience": "成年读者",
        "evaluation_aspects": ["engagement", "readability"],
    }

    output = await agent.execute(input_data)

    assert output.success is True
    assert output.data is not None
    assert "evaluation" in output.data
    assert "strengths" in output.data
    assert "weaknesses" in output.data
    assert "overall_score" in output.data
    assert output.quality_score == 80


@pytest.mark.asyncio
async def test_reader_agent_execute_missing_content():
    """Test ReaderAgent execute with missing content"""
    agent = ReaderAgent()

    input_data = {"genre": "玄幻"}

    output = await agent.execute(input_data)

    assert output.success is False
    assert output.error is not None


def test_reader_agent_validate():
    """Test ReaderAgent validate method"""
    agent = ReaderAgent()

    from agents.base_agent import AgentOutput

    test_output = AgentOutput(
        success=True, data={"evaluation": {"engagement": 80}, "overall_score": 80}
    )

    assert agent.validate(test_output) is True

    # Invalid output
    invalid_output = AgentOutput(success=True, data=None)
    assert agent.validate(invalid_output) is False


def test_reader_agent_fallback_strategy():
    """Test ReaderAgent fallback strategy"""
    agent = ReaderAgent()

    strategy = agent.get_fallback_strategy()

    assert strategy == "skip"
