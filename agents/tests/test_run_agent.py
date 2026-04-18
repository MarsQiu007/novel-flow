"""Tests for run_agent module"""

import pytest

from agents.base_agent import AgentOutput
from agents.run_agent import execute_agent, sanitize_unicode_string


def test_sanitize_unicode_string_lone_surrogate():
    """孤立代理字符应被替换为 Unicode 替换字符"""
    # 低代理字符 \udcaf
    result = sanitize_unicode_string("test\udcaf")
    assert result == "test\ufffd"

    # 高代理字符 \ud800
    result = sanitize_unicode_string("\ud800test")
    assert result == "\ufffdtest"


def test_sanitize_unicode_string_chinese():
    """中文字符应保持不变"""
    result = sanitize_unicode_string("你好世界")
    assert result == "你好世界"

    result = sanitize_unicode_string("这是一段测试文本")
    assert result == "这是一段测试文本"


def test_sanitize_unicode_string_emoji():
    """emoji 应保持不变"""
    result = sanitize_unicode_string("😀🎉")
    assert result == "😀🎉"

    result = sanitize_unicode_string("测试emoji 🎉😊")
    assert result == "测试emoji 🎉😊"


def test_sanitize_unicode_string_nested_dict():
    """嵌套字典中的代理字符应被清理"""
    data = {"text": "test\udcaf", "nested": {"value": "\ud800"}}
    result = sanitize_unicode_string(data)
    assert result["text"] == "test\ufffd"
    assert result["nested"]["value"] == "\ufffd"


def test_sanitize_unicode_string_nested_list():
    """嵌套列表中的代理字符应被清理"""
    data = ["test\udcaf", "normal", "\udbff"]
    result = sanitize_unicode_string(data)
    assert result[0] == "test\ufffd"
    assert result[1] == "normal"
    assert result[2] == "\ufffd"


def test_sanitize_unicode_string_mixed():
    """混合内容（中文+emoji+代理字符）应正确处理"""
    data = {
        "chinese": "你好",
        "emoji": "🎉",
        "surrogate": "test\udcaf",
        "nested": {"text": "\ud800中文\udfff"},
    }
    result = sanitize_unicode_string(data)
    assert result["chinese"] == "你好"
    assert result["emoji"] == "🎉"
    assert result["surrogate"] == "test\ufffd"
    assert result["nested"]["text"] == "\ufffd中文\ufffd"


def test_sanitize_unicode_string_non_string():
    """非字符串类型应保持不变"""
    assert sanitize_unicode_string(123) == 123
    assert sanitize_unicode_string(None) is None
    assert sanitize_unicode_string(True) is True
    assert sanitize_unicode_string(3.14) == 3.14


@pytest.mark.asyncio
async def test_execute_agent_outputs_token_usage_from_agent_result(monkeypatch):
    """Test execute_agent forwards token usage into backend JSON output"""

    class FakeAgent:
        def set_model_config(self, config):
            self.model_config = config

        def set_stream_callback(self, callback):
            self.stream_callback = callback

        def set_runtime_context(self, **kwargs):
            self.runtime_context = kwargs

        def build_execution_metadata(self):
            return {}

        async def execute(self, input_data):
            return AgentOutput(
                success=True,
                data={"chapter_text": "内容"},
                quality_score=90,
                token_usage=456,
            )

    monkeypatch.setattr("agents.run_agent.get_agent", lambda agent_type: FakeAgent())

    result = await execute_agent({"agentType": "ContentGenerationAgent"})

    assert result["success"] is True
    assert result["tokenUsage"] == 456
