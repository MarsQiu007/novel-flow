"""Tests for OutlineAgent"""

import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from agents.outline_agent import OutlineAgent
from agents.base_agent import AgentOutput


@pytest.mark.asyncio
async def test_outline_agent_initialization():
    """Test OutlineAgent initialization"""
    agent = OutlineAgent()

    assert agent.name == "OutlineAgent"
    assert agent.role == "小说大纲设计师"
    assert agent.model == "qwen-long"


@pytest.mark.asyncio
async def test_outline_agent_missing_input():
    """Test OutlineAgent with missing input"""
    agent = OutlineAgent()

    result = await agent.execute({})

    assert result.success is False
    assert "Missing required field" in result.error


@pytest.mark.asyncio
async def test_outline_agent_validation():
    """Test OutlineAgent output validation"""
    agent = OutlineAgent()

    # Valid output
    valid_output = AgentOutput(
        success=True,
        data={
            "outline": "主角从凡人成长为至强者..." * 10,
            "world_setting": "修仙世界...",
            "timeline": "开篇：少年觉醒...",
        },
        quality_score=85,
    )
    assert agent.validate(valid_output) is True

    # Invalid output - missing field
    invalid_output = AgentOutput(
        success=True, data={"outline": "test"}, quality_score=85
    )
    assert agent.validate(invalid_output) is False

    # Invalid output - low quality
    low_quality = AgentOutput(
        success=True,
        data={"outline": "test", "world_setting": "test", "timeline": "test"},
        quality_score=50,
    )
    assert agent.validate(low_quality) is False


@pytest.mark.asyncio
async def test_outline_agent_fallback():
    """Test OutlineAgent fallback strategy"""
    agent = OutlineAgent()

    assert agent.get_fallback_strategy() == "simplify"


class TestParseOutlineContent:
    """Tests for _parse_outline_content method"""

    def test_parse_markdown_sections(self):
        """Test parsing standard Markdown format"""
        agent = OutlineAgent()
        content = """## 主线框架

1. **核心冲突**
   - 冲突一
   - 冲突二

## 世界观设定

力量体系描述

## 时间轴

开篇阶段描述"""

        result = agent._parse_outline_content(content)

        assert "主线框架" in result["main_plot"] or "核心冲突" in result["main_plot"]
        assert (
            "世界观设定" in result["world_setting"]
            or "力量体系" in result["world_setting"]
        )
        assert "时间轴" in result["timeline"] or "开篇" in result["timeline"]

    def test_parse_chinese_markers(self):
        """Test parsing Chinese bracket markers"""
        agent = OutlineAgent()
        content = """【主线框架】
核心冲突描述

【世界观设定】
世界观内容

【时间轴】
时间线内容"""

        result = agent._parse_outline_content(content)

        assert result["main_plot"] != ""
        assert result["world_setting"] != ""
        assert result["timeline"] != ""

    def test_parse_empty_content(self):
        """Test handling empty content"""
        agent = OutlineAgent()

        result = agent._parse_outline_content("")

        assert result["main_plot"] == ""
        assert result["world_setting"] == ""
        assert result["timeline"] == ""

    def test_parse_missing_sections(self):
        """Test handling content with missing sections"""
        agent = OutlineAgent()
        content = """## 主线框架

只有主线框架内容，缺少其他部分"""

        result = agent._parse_outline_content(content)

        assert result["main_plot"] != ""
        assert (
            "详见主线框架" in result["world_setting"] or result["world_setting"] == ""
        )
