"""Tests for OriginalityDetectionAgent"""

import pytest
from agents.originality_detection_agent import OriginalityDetectionAgent


def test_originality_agent_initialization():
    """Test OriginalityDetectionAgent initialization"""
    agent = OriginalityDetectionAgent()

    assert agent.name == "OriginalityDetectionAgent"
    assert agent.role == "原创性检测师"
    assert agent.goal == "检测文本的原创性，识别AI生成套路、模板化表达和情节模式重复"
    assert agent.model == "qwen-long"


@pytest.mark.asyncio
async def test_originality_agent_execute_high_originality():
    """Test with highly original content (no cliches, no templates, no tropes)"""
    agent = OriginalityDetectionAgent()

    # Clean, original content without common AI patterns
    content = """
张三推开木门，院子里的老槐树落了一地黄叶。
他走到井边，打了半桶水，洗脸时看见水面倒映着自己的脸。
隔壁传来李婶喊孩子吃饭的声音，悠长而熟悉。
他擦干脸，走进厨房，灶台上还温着一碗粥。
"""

    output = await agent.execute(
        {
            "content": content,
            "genre": "现实题材",
        }
    )

    assert output.success is True
    assert output.data is not None
    assert "originality_score" in output.data
    assert "detected_patterns" in output.data
    assert 0 <= output.data["originality_score"] <= 100
    # High originality content should score well
    assert output.data["originality_score"] >= 70


@pytest.mark.asyncio
async def test_originality_agent_execute_ai_cliche_content():
    """Test content with AI cliche patterns"""
    agent = OriginalityDetectionAgent()

    # Content full of AI cliches
    content = """
命运的齿轮开始转动，他心中涌起一股莫名的感动。
仿佛看到了星辰大海，宛如一幅画般美丽。
然而他不知道的是，这一切才刚刚开始。
岁月如梭，时光荏苒，他不禁感慨万千。
犹如划破夜空的流星，像是被施了魔法。
内心深处被深深触动，不由得心中一紧。
"""

    output = await agent.execute(
        {
            "content": content,
            "genre": "玄幻",
        }
    )

    assert output.success is True
    assert output.data is not None
    assert output.data["originality_score"] < 80  # Should fail threshold
    assert len(output.data["detected_patterns"]["ai_cliches"]) > 0


@pytest.mark.asyncio
async def test_originality_agent_execute_template_content():
    """Test content with template expressions"""
    agent = OriginalityDetectionAgent()

    # Content with repetitive template structures
    content = """
当太阳升起的时候，他开始了新的一天。
在漫长的旅途中，他遇到了许多人。
有的人在哭泣，有的人在欢笑，有的人在沉思。
时而狂风大作，时而暴雨倾盆，时而阳光明媚。
不仅风景优美，而且人文气息浓厚。
虽然路途遥远，但是他从未放弃。
当夜幕降临的时候，他终于到达了目的地。
在黑暗中，他摸索着前进。
"""

    output = await agent.execute(
        {
            "content": content,
            "genre": "冒险",
        }
    )

    assert output.success is True
    assert output.data is not None
    assert len(output.data["detected_patterns"]["template_expressions"]) > 0


@pytest.mark.asyncio
async def test_originality_agent_execute_plot_trope_content():
    """Test content with common plot tropes"""
    agent = OriginalityDetectionAgent()

    # Content with multiple web novel tropes
    content = """
他曾经是个天才，如今却沦为笑柄，成了人人嘲笑的废物。
退婚那天，他撕毁婚书，发誓要逆袭。
叮的一声，系统面板出现在眼前。
"恭喜宿主完成任务，奖励神器一把。"
他隐藏实力，深藏不露，准备扮猪吃虎。
突破！晋级！他终于踏入了新的境界。
所有人都目瞪口呆，难以置信地看着他。
"""

    output = await agent.execute(
        {
            "content": content,
            "genre": "玄幻",
        }
    )

    assert output.success is True
    assert output.data is not None
    tropes = output.data["detected_patterns"]["plot_tropes"]
    assert len(tropes) >= 3  # Should detect multiple tropes
    trope_names = [t["trope"] for t in tropes]
    assert "废柴逆袭" in trope_names
    assert "退婚流" in trope_names
    assert "系统流" in trope_names


@pytest.mark.asyncio
async def test_originality_agent_execute_missing_content():
    """Test with missing content"""
    agent = OriginalityDetectionAgent()

    output = await agent.execute({"genre": "玄幻"})

    assert output.success is False
    assert output.error is not None
    assert "content" in output.error


@pytest.mark.asyncio
async def test_originality_agent_execute_empty_content():
    """Test with empty content - treated as missing"""
    agent = OriginalityDetectionAgent()

    output = await agent.execute({"content": "", "genre": "玄幻"})

    # Empty content is treated as missing required field
    assert output.success is False
    assert output.error is not None


@pytest.mark.asyncio
async def test_originality_agent_execute_with_model_config(monkeypatch):
    """Test execute with model config (without actual LLM call)"""
    agent = OriginalityDetectionAgent()

    content = "这是一段测试内容，没有任何套路。"

    output = await agent.execute(
        {
            "content": content,
            "genre": "测试",
            "modelConfig": {
                "apiKey": "test-key",
                "apiEndpoint": "https://test.endpoint",
                "modelName": "test-model",
            },
        }
    )

    assert output.success is True
    assert output.data is not None


def test_originality_agent_validate():
    """Test validate method"""
    agent = OriginalityDetectionAgent()

    from agents.base_agent import AgentOutput

    # Valid output
    valid_output = AgentOutput(
        success=True,
        data={
            "originality_score": 85,
            "detected_patterns": {
                "ai_cliches": [],
                "template_expressions": [],
                "plot_tropes": [],
            },
        },
    )
    assert agent.validate(valid_output) is True

    # Missing originality_score
    invalid_output = AgentOutput(
        success=True,
        data={"detected_patterns": {}},
    )
    assert agent.validate(invalid_output) is False

    # Missing detected_patterns
    invalid_output2 = AgentOutput(
        success=True,
        data={"originality_score": 85},
    )
    assert agent.validate(invalid_output2) is False

    # Score out of range
    invalid_output3 = AgentOutput(
        success=True,
        data={
            "originality_score": 150,
            "detected_patterns": {
                "ai_cliches": [],
                "template_expressions": [],
                "plot_tropes": [],
            },
        },
    )
    assert agent.validate(invalid_output3) is False

    # Missing pattern keys
    invalid_output4 = AgentOutput(
        success=True,
        data={
            "originality_score": 85,
            "detected_patterns": {"ai_cliches": []},
        },
    )
    assert agent.validate(invalid_output4) is False

    # Failed output
    failed_output = AgentOutput(success=False, error="test error")
    assert agent.validate(failed_output) is False


def test_originality_agent_fallback_strategy():
    """Test fallback strategy"""
    agent = OriginalityDetectionAgent()

    strategy = agent.get_fallback_strategy()

    assert strategy == "skip"


def test_detect_ai_cliches_direct():
    """Test _detect_ai_cliches method directly"""
    agent = OriginalityDetectionAgent()

    # Content with known AI cliches
    content = "命运的齿轮开始转动，他心中涌起一股感动。仿佛看到了星辰大海。"
    result = agent._detect_ai_cliches(content)

    assert result["count"] > 0
    assert 0 <= result["score"] <= 100
    assert result["density"] > 0

    # Clean content
    clean_content = "他推开门，走进房间，坐下。"
    clean_result = agent._detect_ai_cliches(clean_content)

    assert clean_result["count"] == 0
    assert clean_result["score"] == 100


def test_detect_template_expressions_direct():
    """Test _detect_template_expressions method directly"""
    agent = OriginalityDetectionAgent()

    # Content with template patterns
    content = """
有的人在哭，有的人在笑，有的人在沉默。
时而风起，时而雨落，时而云散。
"""
    result = agent._detect_template_expressions(content)

    assert result["count"] > 0
    assert 0 <= result["score"] <= 100

    # Clean content with varied sentence lengths
    clean_content = "他走了。天黑了。灯亮了。风起了。"
    clean_result = agent._detect_template_expressions(clean_content)

    assert clean_result["count"] == 0


def test_detect_plot_patterns_direct():
    """Test _detect_plot_patterns method directly"""
    agent = OriginalityDetectionAgent()

    # Content with known tropes
    content = """
他是个废物，但系统叮的一声出现了。
他突破境界，所有人都震惊了。
"""
    result = agent._detect_plot_patterns(content, "玄幻")

    assert result["trope_count"] > 0
    assert 0 <= result["score"] <= 100

    # Clean content
    clean_content = "他今天去市场买了菜，回家做了饭。"
    clean_result = agent._detect_plot_patterns(clean_content, "现实")

    assert clean_result["trope_count"] == 0
    assert clean_result["score"] == 100


def test_calculate_originality_score():
    """Test _calculate_originality_score method"""
    agent = OriginalityDetectionAgent()

    # All perfect scores
    score = agent._calculate_originality_score(
        {"score": 100},
        {"score": 100},
        {"score": 100},
    )
    assert score == 100

    # All zero scores
    score = agent._calculate_originality_score(
        {"score": 0},
        {"score": 0},
        {"score": 0},
    )
    assert score == 0

    # Mixed scores
    score = agent._calculate_originality_score(
        {"score": 80},
        {"score": 70},
        {"score": 90},
    )
    # 80*0.4 + 70*0.35 + 90*0.25 = 32 + 24.5 + 22.5 = 79
    assert score == 79


def test_threshold_check():
    """Test that threshold check works correctly"""
    agent = OriginalityDetectionAgent()

    # Content that should pass threshold
    good_content = "他推开门，看见桌上放着一封信。信是父亲写的，字迹潦草。"
    import asyncio

    output = asyncio.get_event_loop().run_until_complete(
        agent.execute({"content": good_content, "genre": "现实"})
    )

    assert output.data["passes_threshold"] is True
    assert output.data["threshold"] == 80


def test_detected_patterns_structure():
    """Test that detected_patterns has correct structure"""
    agent = OriginalityDetectionAgent()

    import asyncio

    output = asyncio.get_event_loop().run_until_complete(
        agent.execute({"content": "测试内容", "genre": "测试"})
    )

    patterns = output.data["detected_patterns"]
    assert "ai_cliches" in patterns
    assert "template_expressions" in patterns
    assert "plot_tropes" in patterns
    assert isinstance(patterns["ai_cliches"], list)
    assert isinstance(patterns["template_expressions"], list)
    assert isinstance(patterns["plot_tropes"], list)
