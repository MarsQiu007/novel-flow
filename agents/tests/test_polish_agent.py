# -*- coding: utf-8 -*-
"""Tests for PolishAgent"""

import pytest
from conftest import make_fake_llm
from agents.polish_agent import PolishAgent


def test_polish_agent_initialization():
    """Test PolishAgent initialization"""
    agent = PolishAgent()

    assert agent.name == "PolishAgent"
    assert agent.role == "\u8bed\u8a00\u6da6\u8272\u5e08"
    assert (
        agent.goal
        == "\u5bf9\u5c0f\u8bf4\u6587\u672c\u8fdb\u884c\u8bed\u8a00\u6da6\u8272\u3001\u8868\u8fbe\u4f18\u5316\u548c\u8282\u594f\u8c03\u6574\uff0c\u63d0\u5347\u6587\u5b66\u54c1\u8d28"
    )
    assert agent.model == "qwen-plus"


@pytest.mark.asyncio
async def test_polish_agent_execute(monkeypatch):
    """Test PolishAgent execute method"""
    agent = PolishAgent()
    fake_llm = make_fake_llm(
        "\u3010\u6da6\u8272\u540e\u6587\u672c\u3011\n"
        "\u4ed6\u7f13\u7f13\u62d4\u51fa\u957f\u5251\uff0c\u5251\u8eab\u6620\u51fa\u51b7\u51bd\u7684\u5bd2\u5149\u3002"
        "\u591c\u98ce\u62c2\u8fc7\uff0c\u8863\u8882\u7ffb\u98de\uff0c\u5b9b\u5982\u5b64\u72fc\u7acb\u4e8e\u8352\u91ce\u3002\n\n"
        "\u3010\u6da6\u8272\u5206\u6790\u3011\n"
        "language_polish:88\n"
        "rhythm_adjustment:85\n"
        "style_enhancement:87\n"
        "overall_score:86\n\n"
        "\u3010\u4fee\u6539\u8bf4\u660e\u3011\n"
        "1. \u4f18\u5316\u4e86\u6218\u6597\u573a\u666f\u7684\u52a8\u4f5c\u63cf\u5199\uff0c\u589e\u5f3a\u753b\u9762\u611f\u3002\n"
        "2. \u8c03\u6574\u4e86\u6bb5\u843d\u8282\u594f\uff0c\u4f7f\u7d27\u5f20\u611f\u5c42\u5c42\u9012\u8fdb\u3002\n"
        "3. \u589e\u5f3a\u4e86\u73af\u5883\u63cf\u5199\u4e0e\u4eba\u7269\u5fc3\u5883\u7684\u547c\u5e94\u3002"
    )
    monkeypatch.setattr(agent, "_create_llm", lambda: fake_llm)

    input_data = {
        "content": "\u4ed6\u62d4\u51fa\u5251\uff0c\u5251\u5f88\u4eae\u3002\u98ce\u5439\u8fc7\u6765\uff0c\u8863\u670d\u98d8\u8d77\u6765\u3002",
        "genre": "\u7384\u5e7b",
        "style_notes": "\u4fdd\u6301\u8083\u6740\u57fa\u8c03",
    }

    output = await agent.execute(input_data)

    assert output.success is True
    assert output.data is not None
    assert "polished_text" in output.data
    assert "polish_analysis" in output.data
    assert "polish_score" in output.data
    assert output.quality_score == 86
    assert "modifications" in output.data
    assert len(output.data["modifications"]) == 3


@pytest.mark.asyncio
async def test_polish_agent_execute_missing_content():
    """Test PolishAgent execute with missing content"""
    agent = PolishAgent()

    input_data = {"genre": "\u7384\u5e7b"}

    output = await agent.execute(input_data)

    assert output.success is False
    assert output.error is not None


@pytest.mark.asyncio
async def test_polish_agent_execute_defaults(monkeypatch):
    """Test PolishAgent execute with default genre and style_notes"""
    agent = PolishAgent()
    fake_llm = make_fake_llm(
        "\u3010\u6da6\u8272\u540e\u6587\u672c\u3011\n"
        "\u6da6\u8272\u540e\u7684\u5185\u5bb9\u3002\n\n"
        "\u3010\u6da6\u8272\u5206\u6790\u3011\n"
        "language_polish:80\n"
        "rhythm_adjustment:78\n"
        "style_enhancement:82\n"
        "overall_score:80\n\n"
        "\u3010\u4fee\u6539\u8bf4\u660e\u3011\n"
        "1. \u4f18\u5316\u4e86\u5197\u4f59\u8868\u8fbe\u3002"
    )
    monkeypatch.setattr(agent, "_create_llm", lambda: fake_llm)

    input_data = {"content": "\u539f\u59cb\u5185\u5bb9"}

    output = await agent.execute(input_data)

    assert output.success is True
    assert output.data is not None
    assert output.data["polish_score"] == 80


def test_polish_agent_validate():
    """Test PolishAgent validate method"""
    agent = PolishAgent()

    from agents.base_agent import AgentOutput

    test_output = AgentOutput(
        success=True,
        data={
            "polished_text": "\u6da6\u8272\u540e\u7684\u6587\u672c",
            "polish_analysis": {"language_polish": 85},
            "polish_score": 85,
        },
    )

    assert agent.validate(test_output) is True

    # Invalid: missing polished_text
    invalid_output = AgentOutput(
        success=True,
        data={"polish_analysis": {}, "polish_score": 80},
    )
    assert agent.validate(invalid_output) is False

    # Invalid: missing polish_score
    invalid_output2 = AgentOutput(
        success=True,
        data={"polished_text": "\u6587\u672c"},
    )
    assert agent.validate(invalid_output2) is False

    # Invalid: score out of range
    invalid_output3 = AgentOutput(
        success=True,
        data={"polished_text": "\u6587\u672c", "polish_score": 150},
    )
    assert agent.validate(invalid_output3) is False


def test_polish_agent_fallback_strategy():
    """Test PolishAgent fallback strategy"""
    agent = PolishAgent()

    strategy = agent.get_fallback_strategy()

    assert strategy == "skip"


@pytest.mark.asyncio
async def test_polish_agent_parse_polished_text(monkeypatch):
    """Test that polished text is correctly extracted from LLM response"""
    agent = PolishAgent()
    fake_llm = make_fake_llm(
        "\u3010\u6da6\u8272\u540e\u6587\u672c\u3011\n"
        "\u8fd9\u662f\u6da6\u8272\u540e\u7684\u5b8c\u6574\u6587\u672c\u5185\u5bb9\u3002\n"
        "\u5305\u542b\u591a\u884c\u6587\u5b57\u3002\n\n"
        "\u3010\u6da6\u8272\u5206\u6790\u3011\n"
        "language_polish:90\n"
        "rhythm_adjustment:88\n"
        "style_enhancement:92\n"
        "overall_score:90\n\n"
        "\u3010\u4fee\u6539\u8bf4\u660e\u3011\n"
        "1. \u4f18\u5316\u4e86\u8868\u8fbe\u3002"
    )
    monkeypatch.setattr(agent, "_create_llm", lambda: fake_llm)

    input_data = {"content": "\u539f\u59cb\u6587\u672c"}
    output = await agent.execute(input_data)

    assert output.success is True
    assert (
        "\u8fd9\u662f\u6da6\u8272\u540e\u7684\u5b8c\u6574\u6587\u672c\u5185\u5bb9"
        in output.data["polished_text"]
    )
    assert "\u5305\u542b\u591a\u884c\u6587\u5b57" in output.data["polished_text"]
    # Should not include analysis sections
    assert "\u3010\u6da6\u8272\u5206\u6790\u3011" not in output.data["polished_text"]
