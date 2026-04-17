"""Tests for DepthEvaluationAgent"""

import pytest
from agents.depth_evaluation_agent import DepthEvaluationAgent


def test_depth_evaluation_agent_initialization():
    """Test DepthEvaluationAgent initialization"""
    agent = DepthEvaluationAgent()

    assert agent.name == "DepthEvaluationAgent"
    assert agent.role == "深度评估师"
    assert agent.goal == "评估作品的主题深度、情感层次、思想内涵等深层质量"
    assert agent.model == "qwen-long"


@pytest.mark.asyncio
async def test_execute_high_depth_content():
    """Test with content that has high thematic depth, emotional layers, and ideological content"""
    agent = DepthEvaluationAgent()

    content = """
他站在山顶，俯瞰着脚下的城市。这座城，曾经是他的一切，如今却只剩回忆。

"人活着，究竟是为了什么？"他问自己。是为了权力？为了财富？还是为了心中那份执念？

他想起了父亲临终前的话："善恶终有报，天道好轮回。"那时他不以为然，如今却深以为然。

泪水模糊了双眼。他既恨这个世界的残酷，又爱它偶尔展现的温柔。悲喜交加之间，他终于明白：人性本无善恶，善恶皆由心生。

"也许，"他喃喃自语，"真正的自由，不是摆脱束缚，而是学会在束缚中找到自己的路。"

远处传来钟声，悠长而深沉，仿佛在诉说着千年的沧桑与传承。
"""

    output = await agent.execute(
        {
            "content": content,
            "genre": "玄幻",
        }
    )

    assert output.success is True
    assert output.data is not None
    assert "depth_score" in output.data
    assert "depth_dimensions" in output.data
    assert 0 <= output.data["depth_score"] <= 100
    # High depth content should score well
    assert output.data["depth_score"] >= 50


@pytest.mark.asyncio
async def test_execute_shallow_content():
    """Test with shallow content lacking depth"""
    agent = DepthEvaluationAgent()

    content = """
他走进房间，坐下。桌上有一杯水。他喝了水，然后睡觉。
第二天早上，他起床，吃饭，出门。
"""

    output = await agent.execute(
        {
            "content": content,
            "genre": "现实",
        }
    )

    assert output.success is True
    assert output.data is not None
    # Shallow content should have lower score
    assert output.data["depth_score"] < 65


@pytest.mark.asyncio
async def test_execute_emotional_content():
    """Test with emotionally rich content"""
    agent = DepthEvaluationAgent()

    content = """
她哭了，泪水如决堤的洪水般涌出。
愤怒在她心中燃烧，她恨透了这一切。
但渐渐地，愤怒化作了悲伤，悲伤又化作了无奈。
她想起了母亲温暖的笑容，心中涌起一丝思念。
又惊又喜的是，门突然开了，那个她以为再也见不到的人站在门口。
百感交集，她不知道该笑还是该哭。
"""

    output = await agent.execute(
        {
            "content": content,
            "genre": "言情",
        }
    )

    assert output.success is True
    assert output.data is not None
    emotion_analysis = output.data["emotion_analysis"]
    # Should detect multiple emotion types
    assert emotion_analysis["emotion_type_count"] >= 4
    # Should detect mixed emotion signals
    assert len(emotion_analysis["mixed_emotion_signals"]) >= 1


@pytest.mark.asyncio
async def test_execute_philosophical_content():
    """Test with philosophically deep content"""
    agent = DepthEvaluationAgent()

    content = """
存在与虚无，究竟哪个才是世界的本质？
他思考着生与死的意义，追问着自由与宿命的边界。
人性是善还是恶？或许两者皆是，或许两者皆非。
道德的底线在哪里？正义是否只是强者的借口？
他质疑一切，反思一切，在荒诞中寻找真理。
"""

    output = await agent.execute(
        {
            "content": content,
            "genre": "哲学",
        }
    )

    assert output.success is True
    assert output.data is not None
    theme_analysis = output.data["theme_analysis"]
    # Should detect philosophical terms
    assert len(theme_analysis["philosophical_terms_found"]) >= 5
    assert theme_analysis["exploration_depth"] in ["深入", "哲学"]


@pytest.mark.asyncio
async def test_execute_cultural_content():
    """Test with culturally rich content"""
    agent = DepthEvaluationAgent()

    content = """
爷爷常说，做人要讲诚信，这是祖辈传下来的家训。
每逢春节，全家团聚，祭祖、拜年、守岁，这些习俗代代相传。
他想起古人云："己所不欲，勿施于人。"这句谚语蕴含着深刻的道理。
琴棋书画，诗词歌赋，这些都是中华文化的瑰宝，应当传承下去。
"""

    output = await agent.execute(
        {
            "content": content,
            "genre": "文化",
        }
    )

    assert output.success is True
    assert output.data is not None
    ideology_analysis = output.data["ideology_analysis"]
    # Should detect cultural terms
    assert len(ideology_analysis["cultural_terms_found"]) >= 3


@pytest.mark.asyncio
async def test_execute_missing_content():
    """Test with missing content"""
    agent = DepthEvaluationAgent()

    output = await agent.execute({"genre": "玄幻"})

    assert output.success is False
    assert output.error is not None
    assert "content" in output.error


@pytest.mark.asyncio
async def test_execute_empty_content():
    """Test with empty content - treated as missing"""
    agent = DepthEvaluationAgent()

    output = await agent.execute({"content": "", "genre": "玄幻"})

    assert output.success is False
    assert output.error is not None


@pytest.mark.asyncio
async def test_execute_with_model_config():
    """Test execute with model config"""
    agent = DepthEvaluationAgent()

    content = "这是一段测试内容，包含一些情感和思想。他思考着人生的意义。"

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


def test_validate():
    """Test validate method"""
    agent = DepthEvaluationAgent()

    from agents.base_agent import AgentOutput

    # Valid output
    valid_output = AgentOutput(
        success=True,
        data={
            "depth_score": 75,
            "depth_dimensions": {
                "theme_depth": 70,
                "emotional_layers": 80,
                "ideological_depth": 75,
            },
        },
    )
    assert agent.validate(valid_output) is True

    # Missing depth_score
    invalid_output = AgentOutput(
        success=True,
        data={"depth_dimensions": {}},
    )
    assert agent.validate(invalid_output) is False

    # Missing depth_dimensions
    invalid_output2 = AgentOutput(
        success=True,
        data={"depth_score": 75},
    )
    assert agent.validate(invalid_output2) is False

    # Score out of range
    invalid_output3 = AgentOutput(
        success=True,
        data={
            "depth_score": 150,
            "depth_dimensions": {
                "theme_depth": 70,
                "emotional_layers": 80,
                "ideological_depth": 75,
            },
        },
    )
    assert agent.validate(invalid_output3) is False

    # Missing dimension keys
    invalid_output4 = AgentOutput(
        success=True,
        data={
            "depth_score": 75,
            "depth_dimensions": {"theme_depth": 70},
        },
    )
    assert agent.validate(invalid_output4) is False

    # Dimension score out of range
    invalid_output5 = AgentOutput(
        success=True,
        data={
            "depth_score": 75,
            "depth_dimensions": {
                "theme_depth": 70,
                "emotional_layers": 150,
                "ideological_depth": 75,
            },
        },
    )
    assert agent.validate(invalid_output5) is False

    # Failed output
    failed_output = AgentOutput(success=False, error="test error")
    assert agent.validate(failed_output) is False


def test_fallback_strategy():
    """Test fallback strategy"""
    agent = DepthEvaluationAgent()

    strategy = agent.get_fallback_strategy()

    assert strategy == "skip"


def test_evaluate_theme_depth_direct():
    """Test _evaluate_theme_depth method directly"""
    agent = DepthEvaluationAgent()

    # Content with philosophical depth
    content = "他思考着存在的意义，追问生死与自由的本质。善恶终有报，天道好轮回。"
    result = agent._evaluate_theme_depth(content)

    assert 0 <= result["score"] <= 100
    assert len(result["philosophical_terms_found"]) >= 3
    assert result["exploration_depth"] in ["中等", "深入", "哲学"]

    # Shallow content
    shallow_content = "他吃饭睡觉。"
    shallow_result = agent._evaluate_theme_depth(shallow_content)

    assert shallow_result["score"] <= 30
    assert shallow_result["exploration_depth"] == "表面"


def test_evaluate_emotional_layers_direct():
    """Test _evaluate_emotional_layers method directly"""
    agent = DepthEvaluationAgent()

    # Emotionally rich content
    content = """
她哭了，愤怒在心中燃烧。但渐渐地，悲伤化作了思念。
又惊又喜，百感交集。
"""
    result = agent._evaluate_emotional_layers(content)

    assert 0 <= result["score"] <= 100
    assert result["emotion_type_count"] >= 3
    assert len(result["mixed_emotion_signals"]) >= 1

    # Emotionally flat content
    flat_content = "他走进房间，坐下，看书。"
    flat_result = agent._evaluate_emotional_layers(flat_content)

    assert flat_result["emotion_type_count"] <= 1
    assert flat_result["complexity_level"] == "单一"


def test_evaluate_ideological_depth_direct():
    """Test _evaluate_ideological_depth method directly"""
    agent = DepthEvaluationAgent()

    # Ideologically rich content
    content = """
做人应该坚持原则，这是祖辈传下来的家训。
他反思着人性的弱点，质疑社会的偏见。
己所不欲，勿施于人，这句谚语值得深思。
"""
    result = agent._evaluate_ideological_depth(content)

    assert 0 <= result["score"] <= 100
    assert len(result["value_terms_found"]) >= 1
    assert len(result["cultural_terms_found"]) >= 2
    assert result["ideological_level"] in ["正确表达", "独立思考", "深刻启发"]

    # Ideologically shallow content
    shallow_content = "他今天去市场买菜。"
    shallow_result = agent._evaluate_ideological_depth(shallow_content)

    assert shallow_result["ideological_level"] == "模糊浅显"


def test_calculate_depth_score():
    """Test _calculate_depth_score method"""
    agent = DepthEvaluationAgent()

    # All perfect scores
    score = agent._calculate_depth_score(
        {"score": 100},
        {"score": 100},
        {"score": 100},
    )
    assert score == 100

    # All zero scores
    score = agent._calculate_depth_score(
        {"score": 0},
        {"score": 0},
        {"score": 0},
    )
    assert score == 0

    # Mixed scores
    score = agent._calculate_depth_score(
        {"score": 80},
        {"score": 70},
        {"score": 90},
    )
    # 80*0.4 + 70*0.35 + 90*0.25 = 32 + 24.5 + 22.5 = 79
    assert score == 79


def test_get_quality_level():
    """Test _get_quality_level method"""
    agent = DepthEvaluationAgent()

    assert agent._get_quality_level(90) == "优秀"
    assert agent._get_quality_level(80) == "优秀"
    assert agent._get_quality_level(75) == "良好"
    assert agent._get_quality_level(65) == "良好"
    assert agent._get_quality_level(60) == "合格"
    assert agent._get_quality_level(50) == "合格"
    assert agent._get_quality_level(40) == "不合格"
    assert agent._get_quality_level(0) == "不合格"


def test_threshold_check():
    """Test that threshold check works correctly"""
    agent = DepthEvaluationAgent()

    # Content that should pass excellent threshold
    excellent_content = """
他站在人生的十字路口，思考着存在的意义。
善恶、美丑、对错，这些永恒的命题让他陷入深深的反思。
悲喜交加之间，他终于明白：人性本无善恶，善恶皆由心生。
祖辈的家训在耳边回响：己所不欲，勿施于人。
"""
    import asyncio

    output = asyncio.get_event_loop().run_until_complete(
        agent.execute({"content": excellent_content, "genre": "哲学"})
    )

    assert output.data["depth_score"] >= 45
    assert output.data["threshold"] == 80


def test_depth_dimensions_structure():
    """Test that depth_dimensions has correct structure"""
    agent = DepthEvaluationAgent()

    import asyncio

    output = asyncio.get_event_loop().run_until_complete(
        agent.execute({"content": "测试内容，包含一些情感和思考。", "genre": "测试"})
    )

    dimensions = output.data["depth_dimensions"]
    assert "theme_depth" in dimensions
    assert "emotional_layers" in dimensions
    assert "ideological_depth" in dimensions
    assert isinstance(dimensions["theme_depth"], (int, float))
    assert isinstance(dimensions["emotional_layers"], (int, float))
    assert isinstance(dimensions["ideological_depth"], (int, float))


def test_quality_level_in_output():
    """Test that quality_level is included in output"""
    agent = DepthEvaluationAgent()

    import asyncio

    output = asyncio.get_event_loop().run_until_complete(
        agent.execute({"content": "测试内容", "genre": "测试"})
    )

    assert "quality_level" in output.data
    assert output.data["quality_level"] in ["优秀", "良好", "合格", "不合格"]
